import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDashboardPayloads, normalizeCalendarEvent } from '../scripts/lib/dashboard-data.mjs';
import { loadDashboardModule } from './helpers/load-dashboard-module.mjs';
import { applyRentalAdvances } from '../lib/payroll-advances.mjs';
import { recognizedRevenue } from '../lib/owner-finances.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { appointmentAudit, filterAudit, allBookings } = loadDashboardModule('lib/appointment-audit.ts');
const { PaymentAmount } = loadDashboardModule('components/dashboard/rental-table.tsx');
const config = {
  timeZone: 'America/New_York', importStart: '2026-01-01T00:00:00Z', commissionRate: .25,
  owner: {name: 'Studio'}, employees: [{id:'one',name:'Staff',email:'crew@example.invalid'}],
};
const booking = {
  id: 'session', status:'confirmed', summary:'Guest: Studio A Rental',
  start:{dateTime:'2026-06-01T14:00:00Z'}, end:{dateTime:'2026-06-01T15:00:00Z'},
  description:'Calendar: Studio A\nName: Guest\nPrice: $80.00\nPaid Online: $80.00\nAcuityID=99900123',
  attendees:[{email:'crew@example.invalid',responseStatus:'accepted'}],
};
const charge = {
  id:'deposit', created:'2026-05-29T12:00:00Z', currency:'usd',
  receivedCents:3000, capturedCents:3000, feeCents:120, netCents:2880, refundedCents:0,
  disputed:false, searchText:'acuity appointment 99900123',
};
const build = (events=[booking], charges=[charge], extra={}) => buildDashboardPayloads({
  calendarEvents:events, config, ledger:{employees:{}}, overrides:{events:{}}, source:'google-calendar',
  stripeSnapshot:{charges,payouts:[]}, ...extra,
});
const single = (event, payment=charge, overrides={}) =>
  normalizeCalendarEvent(event, config, {employees:{}}, overrides, payment);

test('a later Acuity balance completes the booking once and preserves Stripe reporting',()=>{
  const partial={...booking,description:booking.description.replace('Paid Online: $80','Paid Online: $30')};
  assert.equal(build([partial]).owner.rentals[0].fullyPaid,false);
  const {owner,one}=build();
  const r=owner.rentals[0];
  assert.equal(r.paymentSource,'acuity');
  assert.equal(r.fullyPaid,true);
  assert.equal(r.paidOnlineCents,8000);
  assert.equal(r.stripePayment.receivedCents,3000);
  assert.equal(owner.stripeSummary.grossCents,3000);
  assert.equal(owner.stripeSummary.matchedPaymentCount,1);
  assert.equal(r.tipCents,0);
  assert.equal(recognizedRevenue(r),8000);
  assert.equal(r.employeePayouts.one.outstandingCents,2000);
  assert.equal(one.rentals[0].fullyPaid,true);
  assert.equal(one.rentals[0].stripePayment,undefined);
  assert.equal(one.rentals[0].calendarPaidOnlineCents,undefined);
  const markup=renderToStaticMarkup(createElement(PaymentAmount,{rental:r,showDetails:true}));
  assert.match(markup,/\$80.00 paid in Acuity/);
  assert.match(markup,/Stripe matched \$30.00/);
  assert.doesNotMatch(markup,/remaining|tip/);
  assert.deepEqual(build().owner.rentals,[r]);
});

test('portal assignments receive the credit, and earlier receipts stay covered',()=>{
  const event={...booking,attendees:[]};
  const portalAssignments=[{appointmentId:event.id,start:event.start.dateTime,end:event.end.dateTime,employeeId:'one'}];
  const {owner}=build([event],[charge],{portalAssignments});
  const now=Date.parse('2026-07-01T00:00:00Z');
  const filters={...allBookings,payment:'acuity'};
  const rows=appointmentAudit(owner.rentals,config.employees,undefined,now);
  assert.equal(filterAudit(rows,filters).totals.owed,2000);
  assert.equal(filterAudit(rows,{...allBookings,payment:'paid'}).totals.owed,2000);
  assert.equal(filterAudit(rows,{...allBookings,payment:'review'}).selected.length,0);
  const payroll={allocations:[],rentalPayments:[{employeeId:'one',rentalId:event.id,recordedPaidAmountCents:2000}],
    earnings:[{employeeId:'one',kind:'rental',sourceId:event.id,amountCents:2000,outstandingCents:0}]};
  const applied=applyRentalAdvances(owner.rentals,payroll);
  const {totals}=filterAudit(appointmentAudit(applied,config.employees,payroll,now),filters);
  assert.equal(totals.owed,0);
  assert.equal(totals.covered,2000);
  assert.equal(filterAudit(appointmentAudit([single(booking,{...charge,receivedCents:8000})],config.employees,undefined,now),filters).selected.length,0);
});

test('multiple sessions for the same guest stay separate when one still has a balance',()=>{
  const other={...booking,id:'other',description:booking.description.replace('99900123','99900234').replace('Paid Online: $80','Paid Online: $30')};
  const {owner}=build([booking,other],[charge,{...charge,id:'second',searchText:'acuity appointment 99900234'}]);
  assert.deepEqual(owner.rentals.map(r=>[r.id,r.fullyPaid,r.paidOnlineCents]),[['session',true,8000],['other',false,3000]]);
  assert.equal(owner.stripeSummary.grossCents,6000);
});

test('a later Stripe balance replaces the partial match and a genuine tip is preserved',()=>{
  const balance={...charge,id:'remainder',receivedCents:5000,capturedCents:5000};
  const r=build([booking],[charge,balance]).owner.rentals[0];
  assert.equal(r.paymentSource,'stripe');
  assert.equal(r.paidOnlineCents,8000);
  assert.equal(r.employeePayouts.one.amountCents,2000);
  const tipped=single(booking,{...charge,receivedCents:8200});
  assert.equal(tipped.tipCents,200);
  assert.equal(tipped.paymentSource,'stripe');
});

test('partial, duplicate, certificate, team and unverified entries cannot top up a deposit',()=>{
  for(const description of [
    booking.description.replace('Paid Online: $80','Paid Online: $75'),
    booking.description.replace('Paid Online: $80','Paid Online: $85'),
    booking.description.replace('AcuityID=99900123',''),
    booking.description+'\nCertificate Code: SAMPLE',
    booking.description+'\nPaid Online: $80.00',
    booking.description+'\nPrice: $80.00',
    booking.description+'\nAcuityID=99900234',
  ]) assert.equal(single({...booking,description}).fullyPaid,false);
  const team={...booking,description:booking.description.replace('Name: Guest','Name: Staff\nEmail: crew@example.invalid')};
  assert.equal(single(team).fullyPaid,false);
  assert.equal(single({...booking,status:'tentative'}).fullyPaid,false);
  assert.equal(single({...booking,status:'cancelled'}),null);
  const copy={...booking,id:'duplicate',description:booking.description.replace('Name: Guest','Name: Else')};
  const pair=build([booking,copy],[{...charge,customerName:'Guest',customerEmail:'guest@example.invalid'}]);
  assert.equal(pair.owner.rentals.some(r=>r.fullyPaid),false);
});

test('manual payment decisions, disputes and refunded deposits cannot be overridden by the calendar',()=>{
  for(const flag of [true,false]){
    const r=single(booking,charge,{session:flag});
    assert.equal(r.fullyPaid,flag);
    assert.equal(r.paymentSource,'manual');
    assert.equal(r.paidOnlineCents,3000);
  }
  assert.equal(single(booking,{...charge,disputed:true}).fullyPaid,false);
  assert.equal(single(booking,{...charge,refundedCents:250}).fullyPaid,false);
  const fullRefund={...charge,id:'refund',capturedCents:5000,receivedCents:0,refundedCents:5000};
  const reversed=build([booking],[fullRefund]).owner.rentals[0];
  assert.equal(reversed.fullyPaid,false);
  assert.equal(reversed.paymentNeedsReview,true);
  assert.equal(recognizedRevenue(reversed),0);
  const disputed=single(booking,{...charge,receivedCents:8000,disputed:true});
  assert.equal(disputed.fullyPaid,false);
  assert.equal(recognizedRevenue(disputed),0);
  const result=build([booking],[charge,fullRefund]).owner.rentals[0];
  assert.equal(result.fullyPaid,false);
  assert.equal(result.paidOnlineCents,3000);
});

test('owner review explains a full-price Acuity booking reduced by a Stripe refund',async()=>{
  const {balanceCheckSummary}=await import('../scripts/lib/dashboard-data.mjs');
  const {owner,one}=build([booking],[{...charge,capturedCents:8000,refundedCents:5000}]);
  const r=owner.rentals[0];
  assert.equal(r.fullyPaid,false);
  assert.equal(r.acuityReview,'refund');
  assert.equal(one.rentals[0].acuityReview,undefined);
  assert.equal(balanceCheckSummary([r]),'Stripe refunds explain the full difference');
  assert.equal(balanceCheckSummary([{...r,cancelled:true},{...r,assignedEmployeeIds:[]}]),'no automatic holds');
  const html=renderToStaticMarkup(createElement(PaymentAmount,{rental:r,showDetails:true}));
  assert.match(html,/Stripe refunded \$50.00/);
  assert.match(html,/\$30.00 net/);
  const partial=build([booking],[{...charge,capturedCents:4500,refundedCents:1500}]).owner.rentals[0];
  assert.equal(partial.acuityReview,'reversal');
  assert.equal(build([booking],[{...charge,disputed:true}]).owner.rentals[0].acuityReview,'dispute');
  assert.equal(build().owner.rentals[0].acuityReview,undefined);
  assert.equal(build([booking,{...booking,id:'second'}]).owner.rentals[0].acuityReview,'duplicate');
  assert.equal(balanceCheckSummary([{...r,acuityReview:'private raw data'}]),'no automatic holds');
});

test('a fully reversed second card payment explains a shortfall without counting the deposit twice',()=>{
  const returned={...charge,id:'returned',receivedCents:0,capturedCents:5000,refundedCents:5000};
  const {owner,one}=build([booking],[charge,returned]);
  const r=owner.rentals[0];
  assert.equal(r.acuityReview,'refund');
  assert.equal(r.acuityRefundCents,5000);
  assert.equal(r.paidOnlineCents,3000);
  assert.equal(r.fullyPaid,false);
  assert.equal(one.rentals[0].acuityRefundCents,undefined);
  assert.equal(owner.stripeSummary.refundedCents,5000);
});
