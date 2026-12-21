import test from "node:test";
import assert from "node:assert/strict";
import { loadDashboardModule } from "./helpers/load-dashboard-module.mjs";
import { buildDashboardPayloads } from "../scripts/lib/dashboard-data.mjs";

const { appointmentAudit, filterAudit, allBookings } = loadDashboardModule("lib/appointment-audit.ts");
const now = Date.parse("2026-11-25T12:00:00Z");
const team = [{id:"a", name:"Staff One", email:"one@example.invalid"}, {id:"b", name:"Staff Two", email:"two@example.invalid"}];
const base = {
  id:"portrait", title:"Portrait session", customer:"Guest",
  start:"2026-11-12T03:00:00Z", end:"2026-11-12T04:00:00Z", assignedEmployeeIds:["a"],
  priceCents:8000, paidOnlineCents:8000, fullyPaid:true,
  employeePayouts:{a:{amountCents:2000,compensationLabel:"25% of appointment price"}}
};
function report(rows, filters = {}, payroll) {
  return filterAudit(appointmentAudit(rows,team,payroll,now),{...allBookings,...filters});
}

test("shared appointments count once, and person, name and status filters only sum matching pay",()=>{
  const row={...base,assignedEmployeeIds:["a","b","a"],employeePayouts:{...base.employeePayouts,b:{amountCents:1600,paid:true}}};
  const {selected,totals}=report([row,row]);
  assert.equal(selected.length,1);
  assert.deepEqual(totals,{earned:3600,covered:1600,owed:2000,waiting:0,estimate:0,assignments:2,review:0});
  assert.equal(report([row],{person:"b"}).totals.owed,0);
  assert.equal(report([row],{query:"one"}).totals.earned,2000);
  assert.equal(report([row],{pay:"covered"}).totals.earned,1600);
  assert.equal(report([row],{query:"guest",pay:"owed"}).totals.assignments,1);
  assert.equal(report([row],{payment:"review"}).selected.length,0);
});

test("through uses the inclusive local end day and totals include more than a page of results",()=>{
  const many=Array.from({length:52},(_,id)=>({...base,id:String(id)}));
  const night={...base,id:"night",end:"2026-11-12T05:00:00Z"};
  const all=[...many,night];
  assert.equal(report(all,{from:"2026-11-11",to:"2026-11-11"}).totals.owed,104000);
  assert.equal(report(all,{from:"2026-11-12"}).totals.owed,2000);
  assert.equal(report(all,{to:"2026-11-10"}).selected.length,0);
});

test("partial coverage, advance, deduction and receipts do not subtract the same money twice",()=>{
  const row={...base,employeePayouts:{a:{amountCents:2000,paidAmountCents:1750,advanceAppliedCents:500,rentalDeductionCents:250}}};
  const item={kind:"rental",sourceId:base.id,outstandingCents:1250,deductionCents:250};
  const payroll={earnings:[{...item,employeeId:"a",amountCents:2000,outstandingCents:250}],
    paymentReceipts:[{employeeId:"b",items:[item]}, {employeeId:"a",items:[item,{...item,kind:"creative"}]}]};
  const {totals,selected}=report([row],{pay:"partial"},payroll);
  assert.deepEqual([totals.earned,totals.covered,totals.owed],[2000,1750,250]);
  const line=selected[0].lines[0];
  assert.equal(line.parts.length,1);
  assert.equal(line.parts[0].withheld,250);
  assert.equal(line.advance,500);
  assert.equal(report([row],{pay:"check"},payroll).selected.length,1);
});

test("unpaid, disputed, future, missing and cancelled work cannot inflate the amount owed",()=>{
  const rows=[
    {...base,fullyPaid:false,paidOnlineCents:4000,calendarPaidOnlineCents:8000},
    {...base,id:"new",start:"2028-01-01T17:00:00Z",end:"2028-01-01T18:00:00Z"},
    {...base,id:"cancelled",cancelled:true},
    {...base,id:"missing",priceCents:null,employeePayouts:{},fullyPaid:false},
    {...base,id:"rate",employeePayouts:{a:{compensationConfigured:false}}},
    {...base,id:"dispute",stripePayment:{disputed:true}},
    {...base,id:"empty",assignedEmployeeIds:[]},
  ];
  const {totals,selected}=report(rows);
  assert.equal(selected.length,7);
  assert.equal(totals.owed,0);
  assert.equal(totals.waiting,2000);
  assert.equal(totals.estimate,2000);
  assert.equal(report(rows,{pay:"waiting"}).selected[0].splitPayment,true);
  assert.equal(report(rows,{person:"unassigned"}).selected.length,1);
  assert.equal(report(rows,{pay:"check"}).selected.length,4);
});

test("stale or conflicting payroll records are flagged instead of showing an amount to pay",()=>{
  for(const payroll of [{earnings:[]},{earnings:[{kind:"rental",sourceId:base.id,employeeId:"a",outstandingCents:800}]},
    {rentalPayments:[{employeeId:"a",rentalId:base.id,recordedPaidAmountCents:2100}]}]){
    const {totals}=report([base],{},payroll);
    assert.equal(totals.review,1);
    assert.equal(totals.owed,0);
  }
});

test("a possible double rental charge is visible only for the renter and never added to commission",()=>{
  const row={...base,teamRenterId:"a",assignedEmployeeIds:["a","b"],employeePayouts:{...base.employeePayouts,b:{amountCents:800}}};
  const charge={employeeId:"a",rentalId:base.id,priceCents:8000,appliedCents:8000,paidOnlineCents:3200};
  const payroll={rentalCharges:[charge]};
  const {totals,selected}=report([row],{person:"a",pay:"check"},payroll);
  assert.equal(totals.assignments,0);
  assert.equal(totals.owed,0);
  assert.equal(selected[0].personal.overlap,3200);
  assert.equal(report([row],{person:"b"},payroll).totals.owed,800);
  assert.equal(report([row],{person:"b"},payroll).totals.review,0);
  const adjusted={rentalCharges:[{...charge,discountCents:1500,appliedCents:3300}]};
  assert.equal(report([row],{},adjusted).totals.review,0);
});

test("real unpriced bookings reach owner review only, with no fabricated financial rows",()=>{
  const config={timeZone:"America/New_York",importStart:"2026-01-01T00:00:00Z",commissionRate:.25,owner:{name:"Studio"},employees:team};
  const event={id:"noprice",summary:"Guest: Studio A Rental",description:"Name: Guest\nCalendar: Studio A\nAcuityID=789",
    start:{dateTime:base.start},end:{dateTime:base.end},attendees:[{email:team[0].email,responseStatus:"accepted"}]};
  const data=buildDashboardPayloads({calendarEvents:[event,{...event,id:"personal",description:"Lunch"}],
    config,ledger:{employees:{}},overrides:{events:{}},source:"sample",portalAssignments:[{appointmentId:"noprice",employeeId:"b",start:base.start,end:base.end}]});
  assert.deepEqual(data.owner.rentals,[]);
  assert.equal(data.owner.unpricedAppointments.length,1);
  const row=data.owner.unpricedAppointments[0];
  assert.deepEqual(row.assignedEmployeeIds,["a","b"]);
  assert.equal(row.priceCents,null);
  assert.equal(report([row],{person:"b"}).totals.owed,0);
  assert.equal(data.a.unpricedAppointments,undefined);
  assert.equal(data.b.unpricedAppointments,undefined);
});

test("add-on and fee search surfaces the whole price without changing the rate",()=>{
  const rows=[base,{...base,id:"extra",title:"Session + Camera rental"},{...base,id:"fee",title:"Session with rescheduling fee"}];
  const filtered=report(rows,{pay:"extras"});
  assert.equal(filtered.selected.length,2);
  assert.equal(filtered.totals.owed,4000);
});
