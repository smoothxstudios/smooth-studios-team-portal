import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/notification-fixture.mjs';
import { addLocalDays, localInstant, studioLocal } from '../lib/team-schedule.mjs';
import { studioCalendarDay, studioRoom } from '../lib/studio-calendar.mjs';
import { studioCalendarHolds } from '../scripts/lib/studio-calendar.mjs';

const day = addLocalDays(studioLocal(Date.now()), 2).slice(0,10);
const at = time => localInstant(day + 'T' + time);
const tomorrow = addLocalDays(day + 'T00:00', 1).slice(0,10);
const booking = (id, title, start, end, extra = {}) => ({
  id, title, start: at(start), end: at(end), priceCents: 5500, customer: 'Private Client', rentalDetails: 'Private contact details',
  acceptedEmployeeIds: [], ...extra,
});

test('gaps respect studio hours, overlaps, uncertain rooms, and separate rooms', () => {
  const items = [
    ['A','11:30','13:00'],['A','12:30','13:45'],['A','13:45','14:00'],['B','14:00','15:00'],
    ['unknown','15:00','16:00'],['both','21:00','23:00'],['offsite','17:00','18:00'],
  ].map(([room,start,end]) => ({ room, start: at(start), end: at(end) }));
  const { rooms, bookings } = studioCalendarDay(items, day);
  assert.equal(bookings.length, 7);
  const gaps = (...pairs) => pairs.map(([start,end]) => ({start:at(start),end:at(end)}));
  assert.deepEqual(rooms[0].gaps, gaps(['14:00','15:00'],['16:00','21:00']));
  assert.deepEqual(rooms[1].gaps, gaps(['12:00','14:00'],['16:00','21:00']));
  assert.equal(studioRoom('Cozy Christmas set rental'), 'B');
  assert.equal(studioRoom('Portrait', 'Studio A & B'), 'both');
  assert.equal(studioRoom('Portrait', 'Studio A'), 'A');
});

test('the shared calendar includes time-only shoots and all-day holds without private event content', () => {
  const shoot = { id:'extra',summary:'Private Client photoshoot',location:'Studio B',start:{dateTime:at('16:00')},end:{dateTime:at('17:00')} };
  const records = studioCalendarHolds([shoot,{...shoot,id:'all-day',visibility:'private',start:{date:day},end:{date:tomorrow}},
    {...shoot,id:'removed',status:'cancelled'},{...shoot,id:'free',transparency:'transparent'},{...shoot,id:'known'}],[{id:'known'}],new Date().toISOString());
  assert.equal(records.length,2);
  assert.deepEqual(records[0], {start:at('16:00'),end:at('17:00'),kind:'photoshoot',room:'B'});
  assert.equal(records[1].kind,'busy'); assert.equal(records[1].start,at('00:00'));
  assert.doesNotMatch(JSON.stringify(records),/Private Client/);
});

test('employees request open rentals, owner reviews, normal offer closes requests, and retries are safe', async () => {
  const f = await fixture();
  try {
    const read = async user => (await f.call(user,'/schedule')).data;
    const post = async (user,path,data) => f.call(user,path,{revision:(await read(user)).revision,...data});
    const a = booking('available','Studio A Rental','13:00','14:00');
    const shoot = booking('shoot','Christmas Photoshoot (Studio B)','15:00','16:00');
    const staffed = booking('busy','Studio A Rental','16:00','17:00',{calendarInvitations:[{employeeId:'jordyn',status:'needsAction'}]});
    const other = booking('self','Studio A Rental','19:00','20:00',{teamRenterId:'jordyn'});
    const generation='studio-calendar-test';
    assert.equal((await f.call('sync','/sync/import',{generation,appointments:[a,shoot,staffed,other]})).status,200);
    assert.equal((await f.call('sync','/sync/commit',{generation,count:4,studioBusy:[]})).status,200);
    const overview=await read('rayne');
    assert.deepEqual(overview.appointments,[]);
    assert.equal(overview.studioCalendar.complete,true);
    assert.doesNotMatch(JSON.stringify(overview.studioCalendar),/Private Client|Private contact|5500|jordyn/);
    assert.equal(overview.studioCalendar.bookings.find(x=>x.id===shoot.id).kind,'photoshoot');
    const apply = (user,b) => post(user,'/rental-work-requests',{appointmentId:b.id,start:b.start,end:b.end});
    for(const invalid of [shoot,staffed,other]) assert.equal((await apply('rayne',invalid)).status,409);
    assert.equal((await apply('owner',a)).status,403);
    assert.equal((await apply('rayne',{...a,end:at('14:30')})).status,409);
    assert.equal((await apply('rayne',a)).status,200);
    assert.equal((await apply('rayne',a)).status,200);
    assert.equal((await read('rayne')).studioCalendar.bookings.find(x=>x.id===a.id).request,'pending');
    assert.equal((await read('amia')).studioCalendar.bookings.find(x=>x.id===a.id).request,'open');
    assert.equal((await apply('amia',a)).status,200);
    const owner=await read('owner');
    assert.equal(owner.assignments.length,0);
    assert.deepEqual(owner.rentalWorkRequests.map(x=>x.employeeId).sort(),['amia','rayne']);
    const amia=owner.rentalWorkRequests.find(x=>x.employeeId==='amia');
    assert.equal((await post('rayne','/rental-work-requests/decline',amia)).status,403);
    assert.equal((await post('owner','/rental-work-requests/decline',amia)).status,200);
    assert.equal((await read('amia')).studioCalendar.bookings.find(x=>x.id===a.id).request,'declined');
    assert.equal((await apply('amia',a)).status,409);
    const offer={appointmentId:a.id,employeeId:'rayne',instructions:'',rentalRequest:{start:a.start,end:a.end}};
    assert.equal((await post('owner','/assignments',{...offer,employeeId:'amia'})).status,409);
    assert.equal((await post('owner','/assignments',offer)).status,200);
    assert.deepEqual((await read('owner')).rentalWorkRequests,[]);
    const assigned=await read('rayne');
    assert.equal(assigned.assignments[0].status,'pending');
    assert.equal(assigned.appointments[0].customer,'Private Client');
    assert.equal((await apply('dacari',a)).status,409);
    await Promise.all(f.pending);
    const alerts=(await f.call('owner','/alerts')).data.alerts;
    assert.equal(alerts.filter(x=>x.title==='Rental work request').length,2);
  } finally { await Promise.allSettled(f.pending); f.close(); }
});
