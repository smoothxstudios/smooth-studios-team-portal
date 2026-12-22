import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/notification-fixture.mjs';
import { addLocalDays, localInstant, studioLocal } from '../lib/team-schedule.mjs';
import { personalRentalQuote, personalRentalStarts } from '../lib/personal-rentals.mjs';
import { rentalChargeTerms } from '../lib/team-rental-policy.mjs';
import { calendarRecord } from '../lib/sync-records.mjs';
import { matchPersonalRentals, normalizeCalendarEvent } from '../scripts/lib/dashboard-data.mjs';
import { approvedPersonalRentals } from '../scripts/lib/team-api.mjs';
import { paymentAccounts } from '../team-api/payroll-payments.mjs';
import { verifyRentalDeductions } from '../scripts/lib/verify-rental-deductions.mjs';

const day = addLocalDays(studioLocal(Date.now()), 3).slice(0,10);
const at = time => localInstant(day + 'T' + time);
const config = { importStart:'2026-01-01T00:00:00Z', employees:[
  { id:'rayne', name:'Rayne', email:'r@example.invalid' }, { id:'jordyn', name:'Jordyn', email:'j@example.invalid' }
] };
const slot = { action:'request', start:at('14:00'), minutes:60, deductionCents:3500 };
const quote = { id:'request', employeeId:'rayne', start:slot.start, end:at('15:00'), priceCents:5000 };
const event = (price = 'Price: $0.00', changes = {}) => ({
  id:'rental', status:'confirmed', summary:'Renter: Studio A Rental (Smooth Studios)',
  start:{dateTime:slot.start}, end:{dateTime:at('15:00')},
  description:['Calendar: Smooth Studios','Name: Renter','Email: r@example.invalid',price,'AcuityID=12345'].join('\n'),
  ...changes
});
function normalize(e, quotes = [quote], stripe = null) {
  return normalizeCalendarEvent(e, { ...config, personalRentalQuotes:matchPersonalRentals([e],config,quotes) },{}, {}, stripe);
}
async function setup(t) {
  const f = await fixture();
  t.after(() => f.close());
  delete f.env.VAPID_JWK;
  const read = async id => (await f.call(id,'/schedule')).data;
  const post = async (id,data) => f.call(id,'/personal-rentals',{ revision:(await read(id)).revision, ...data });
  const employees = [...config.employees, {id:'akiva',email:'a@example.invalid'}].map(e=>({ ...e,invitationEmails:[e.email] }));
  assert.equal((await f.call('sync','/sync/calendar/configuration',{ calendarId:'studio',employees })).status,200);
  f.DB.sqlite.prepare("UPDATE team_state SET synced_at=?,studio_busy='[]'").run(new Date(Date.now()-60000).toISOString());
  return { ...f, read, post };
}

test('verified request, owner approval, zero checkout, calendar sync, payroll and cancellation', async t => {
  const { read, post, call, DB } = await setup(t);
  assert.equal((await read('rayne')).personalRentals.canRent,true);
  assert.equal((await post('rayne',slot)).status,200);
  const request = (await read('owner')).personalRentals.requests[0];
  assert.equal(request.email,'r@example.invalid');
  assert.equal(request.priceCents,5000);
  assert.equal((await read('rayne')).personalRentals.requests[0].email,undefined);
  assert.deepEqual((await read('jordyn')).personalRentals.requests,[]);
  const fetchQuotes = async () => (await call('sync','/sync/personal-rentals')).data.quotes;
  assert.deepEqual(await fetchQuotes(),[]);
  const id = request.id;
  assert.equal((await post('rayne',{action:'approve',id})).status,403);
  assert.equal((await post('jordyn',{action:'withdraw',id})).status,409);
  assert.equal((await post('owner',{action:'approve',id})).status,200);
  assert.equal((await post('rayne',{action:'withdraw',id})).status,409);
  const after = Date.parse(quote.end) + 100;
  const accounts = now => paymentAccounts(DB,'rayne',now);
  assert.deepEqual((await accounts(after)).rentalCharges,[]);
  const rental = normalize(event('Price: $0\nPaid Online: $0'), await fetchQuotes());
  assert.equal(rental.personalRentalId,id);
  assert.equal(rental.priceCents,5000);
  assert.equal(rental.fullyPaid,false);
  const sync = async appointments => {
    const generation = crypto.randomUUID();
    if (appointments.length) assert.equal((await call('sync','/sync/import',{generation,appointments})).status,200);
    const result = await call('sync','/sync/commit',{ generation, count:appointments.length, studioBusy:[] });
    assert.equal(result.status,200,JSON.stringify(result.data));
  };
  const record = calendarRecord({ ...rental, acceptedEmployeeIds:[] });
  await sync([record]);
  assert.equal((await read('rayne')).personalRentals.requests[0].status,'booked');
  assert.deepEqual((await read('owner')).personalRentals.requests,[]);
  assert.equal((await fetchQuotes())[0].appointmentId,rental.id);
  assert.equal((await post('owner',{action:'decline',id})).status,409);
  assert.equal((await accounts(after-101)).rentalCharges.length,0);
  const result = await accounts(after);
  assert.equal(result.rentalCharges.length,1);
  assert.equal(result.rentalCharges[0].amountCents,3500);
  verifyRentalDeductions(result,[rental],new Date(after).toISOString());
  await sync([record]);
  assert.deepEqual((await accounts(after)).rentalCharges,result.rentalCharges);
  await sync([]);
  assert.equal((await read('rayne')).personalRentals.requests[0].status,'changed');
  assert.equal((await accounts(after)).rentalCharges.length,0);
  assert.equal(normalize(event(undefined,{id:'replacement'}),await fetchQuotes()).priceCents,0);
  assert.equal((await post('rayne',slot)).status,200);
});

test('only signed-in active staff may request their own slot at the displayed deduction', async t => {
  const { read, post, call, DB } = await setup(t);
  assert.equal((await call('rayne','/sync/personal-rentals')).status,403);
  assert.equal((await call('owner','/sync/personal-rentals')).status,403);
  assert.equal((await post('owner',slot)).status,403);
  assert.equal((await post('akiva',slot)).status,403);
  assert.equal((await post('rayne',{...slot,employeeId:'jordyn'})).status,400);
  assert.equal((await post('rayne',{...slot,priceCents:1})).status,400);
  assert.equal((await post('rayne',{...slot,room:'B'})).status,400);
  assert.equal((await post('rayne',{...slot,minutes:45})).status,400);
  assert.equal((await post('rayne',{...slot,deductionCents:5})).status,409);
  assert.equal((await post('rayne',{...slot,start:at('21:30')})).status,409);
  assert.equal((await post('rayne',{...slot,start:at('14:05')})).status,409);
  assert.equal((await post('rayne',{...slot,revision:100})).status,409);
  assert.equal((await post('rayne',slot)).status,200);
  assert.equal((await post('rayne',slot)).status,409);
  const id = (await read('rayne')).personalRentals.requests[0].id;
  DB.sqlite.prepare('UPDATE team_state SET studio_busy=?').run(JSON.stringify([{room:'A', start:at('14:30'),end:at('15:30')}]));
  assert.equal((await post('owner',{action:'approve',id})).status,409);
  assert.equal((await post('rayne',{action:'withdraw',id})).status,200);
  assert.equal((await read('owner')).personalRentals.requests.length,0);
  assert.equal((await post('rayne',slot)).status,409);
  DB.sqlite.prepare("UPDATE team_state SET studio_busy='[]',synced_at=NULL").run();
  assert.equal((await post('rayne',slot)).status,409);
});

test('one approval per slot, with declined requests excluded from import', async t => {
  const { read, post, call } = await setup(t);
  assert.equal((await post('rayne',slot)).status,200);
  assert.equal((await post('jordyn',slot)).status,200);
  const [a,b] = (await read('owner')).personalRentals.requests;
  assert.equal((await post('owner',{action:'approve',id:a.id})).status,200);
  assert.equal((await post('owner',{action:'approve',id:b.id})).status,409);
  assert.equal((await post('owner',{action:'decline',id:b.id})).status,200);
  assert.equal((await read(b.employeeId)).personalRentals.requests[0].status,'declined');
  assert.equal((await call('sync','/sync/personal-rentals')).data.quotes.length,1);
  await assert.rejects(approvedPersonalRentals('synthetic',async()=>new Response('{}')),/could not load/);
});

test('rates and Add Time apply the discount once, credit real payments and protect unrelated bookings', () => {
  for (const [minutes,priceCents] of [[30,3500],[60,5000],[90,7500],[120,10000],[150,12500],[180,15000]]) {
    const end = new Date(Date.parse(slot.start)+minutes*60000).toISOString();
    assert.deepEqual(personalRentalQuote(minutes),{priceCents,discountCents:1500,deductionCents:priceCents-1500});
    const summary = 'Renter: ' + (minutes===30?'Quick Studio Rental (Studio A)':minutes===60?'Studio A Rental':'Studio A Rental + Add Time') + ' (Smooth Studios)';
    const source = event('',{summary,end:{dateTime:end}});
    const row=normalize(source,[{...quote,end,priceCents}]);
    assert.equal(rentalChargeTerms(row).amountCents,priceCents-1500);
  }
  assert.equal(rentalChargeTerms(normalize(event(),[quote],{receivedCents:2500})).amountCents,1000);
  assert.equal(rentalChargeTerms(normalize(event('Price: $50\nPaid Online: $50'))).amountCents,0);
  assert.equal(rentalChargeTerms(normalize(event('Price: $60'))).amountCents,4500);
  assert.equal(normalize(event(),[]).priceCents,0);
  assert.equal(normalize(event('',{status:'cancelled'})),null);
  assert.equal(normalize(event('Price: $0\nCertificate Code: Gift')).priceCents,0);
  assert.equal(normalize(event(undefined,{summary:'Renter: Studio B Rental'})).priceCents,0);
  for (const title of ['Headshots','Podcast Room Rental (Studio A)','Christmas Set Rental (Studio A)','Studio A Equipment Rental','Studio A Rental + Photoshoot']) {
    const other = normalize(event('Price: $50',{summary:'Renter: ' + title}));
    assert.equal(other.teamRenterId,undefined);
    assert.equal(other.personalRentalId,undefined);
    assert.equal(other.priceCents,5000);
  }
  assert.equal(normalize(event(undefined,{end:{dateTime:at('15:30')}})).priceCents,0);
  assert.equal(normalize(event(undefined,{description:event().description.replace('r@example','j@example')})).priceCents,0);
  assert.equal(normalize(event(undefined,{description:event().description.replace('Renter','Rayne').replace('r@example','other@example')})).priceCents,0);
  assert.equal(matchPersonalRentals([event(),event(undefined,{id:'other'})],config,[quote]).size,0);
  const oldCoupon=normalize(event('Certificate Code: RAYNE\nPrice: $35'),[]);
  assert.equal(oldCoupon.priceCents,5000);
  assert.equal(rentalChargeTerms(oldCoupon).amountCents,3500);
  assert.doesNotMatch(JSON.stringify(oldCoupon),/Certificate Code|RAYNE/);
  assert.equal(normalize(event('Certificate Code: Gift\nPrice: $35'),[]).priceCents,3500);
  assert.equal(normalize(event('Price: $35'),[]).priceCents,3500);
  assert.equal(personalRentalStarts([{room:'unknown',start:at('12:00'),end:at('21:30')}],day,60,Date.now()).length,0);
});
