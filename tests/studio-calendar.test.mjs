import test from 'node:test';
import assert from 'node:assert/strict';
import { buildScheduleAgenda } from '../lib/schedule-agenda.mjs';
import { fixture } from './helpers/notification-fixture.mjs';
import { addLocalDays, localInstant, studioLocal } from '../lib/team-schedule.mjs';
import { requestDays, studioCalendarDay, studioRoom } from '../lib/studio-calendar.mjs';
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

test('an employee’s request stays pending until owner approval confirms the rental on both schedules', async () => {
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
    assert.equal(assigned.assignments[0].status,'accepted');
    assert.equal(assigned.studioCalendar.bookings.find(x=>x.id===a.id).request,'assigned');
    const range = {from:at('12:00'),to:at('18:00')};
    for (const view of [assigned, await read('owner')]) {
      const entry = buildScheduleAgenda(view,range).find(x=>x.appointment?.id===a.id);
      assert.equal(entry.status,'confirmed');
      assert.deepEqual(entry.pendingIds,[]);
    }
    assert.equal((await f.call('owner','/assignments',{...offer,revision:0})).status,200);
    assert.equal((await read('owner')).assignments.length,1);
    assert.equal((await post('owner','/assignments',{appointmentId:shoot.id,employeeId:'amia'})).status,200);
    assert.equal((await read('amia')).assignments.find(x=>x.appointmentId===shoot.id).status,'pending');
    assert.equal(assigned.appointments[0].customer,'Private Client');
    assert.equal((await apply('dacari',a)).status,409);
    await Promise.all(f.pending);
    const alerts=(await f.call('owner','/alerts')).data.alerts;
    assert.equal(alerts.filter(x=>x.title==='Rental work request').length,2);
    const employeeAlerts=(await f.call('rayne','/alerts')).data.alerts;
    assert.equal(employeeAlerts.filter(x=>x.title==='Rental confirmed').length,1);
    assert.ok(!employeeAlerts.some(x=>x.title==='New rental assignment'));
  } finally { await Promise.allSettled(f.pending); f.close(); }
});


for (const invite of ['needsAction','declined']) test('owner can confirm a requested rental from the assignment form with Google status ' + invite, async () => {
  const f = await fixture();
  try {
    const item = booking('regular-form','Studio B Rental','13:00','14:00');
    const post = async (user,path,data) => f.call(user,path,{revision:(await f.call(user,'/schedule')).data.revision,...data});
    const sync = async (generation,appointment) => {
      assert.equal((await f.call('sync','/sync/import',{generation,appointments:[appointment]})).status,200);
      assert.equal((await f.call('sync','/sync/commit',{generation,count:1,studioBusy:[]})).status,200);
    };
    await sync('before-invite',item);
    const request = {appointmentId:item.id,start:item.start,end:item.end};
    assert.equal((await post('jordyn','/rental-work-requests',request)).status,200);
    await sync('with-invite',{...item,calendarInvitations:[{employeeId:'jordyn',status:invite}]});
    const owner=(await f.call('owner','/schedule')).data;
    assert.equal(owner.rentalWorkRequests[0].employeeId,'jordyn');
    assert.equal((await f.call('jordyn','/schedule')).data.studioCalendar.bookings[0].request,'pending');
    assert.equal((await post('owner','/assignments',{employeeId:'jordyn',appointmentId:item.id})).status,200);
    const accepted=(await f.call('owner','/schedule')).data;
    assert.equal(accepted.assignments[0].status,'accepted');
    assert.deepEqual(accepted.rentalWorkRequests,[]);
  } finally { await Promise.allSettled(f.pending); f.close(); }
});

test('calendar sync recovers only a matching previously approved rental, once', async () => {
  const f=await fixture();
  try {
    const fixtures = [
      ['approved','closed','Studio A Rental','jordyn'], ['offer-only',null,'Studio A Rental','amia'],
      ['request-only','pending','Studio A Rental',null], ['declined','declined','Studio B Rental','rayne'],
      ['wrong-person','closed','Studio A Rental','terrill'], ['new-time','closed','Studio A Rental','dacari'],
      ['shoot','closed','Photoshoot Package (Studio B)','sorayia']
    ];
    const appointments = fixtures.map(([id,,title])=>booking(id,title,'13:00','14:00'));
    const sql=f.DB.sqlite;
    for (const [i,[id,status,,employeeId]] of fixtures.entries()) {
      const item=appointments[i];
      if (status) sql.prepare('INSERT INTO rental_work_requests VALUES(?,?,?,?,?)').run(id,id==='wrong-person'?'rayne':employeeId??'amia',id==='new-time'?at('12:30'):item.start,item.end,status);
      if (employeeId) {
        const assignment={id:'offer-'+id,appointmentId:id,employeeId,title:item.title,start:item.start,end:item.end,status:'pending',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
        sql.prepare('INSERT INTO team_assignments(id,employee_id,data) VALUES (?,?,?)').run(assignment.id,employeeId,JSON.stringify(assignment));
      }
    }
    for(const generation of ['first-repair','next-import']) {
      assert.equal((await f.call('sync','/sync/import',{generation,appointments})).status,200);
      const commit=await f.call('sync','/sync/commit',{generation,count:appointments.length,studioBusy:[]});
      assert.equal(commit.status,200);
      assert.equal(commit.data.syncStats?.approvedRentalRequestsRecovered,generation==='first-repair'?1:undefined);
    }
    const schedule=(await f.call('owner','/schedule')).data;
    assert.deepEqual(schedule.assignments.filter(a=>a.status==='accepted').map(a=>a.appointmentId),['approved']);
    assert.deepEqual(schedule.rentalWorkRequests.map(r=>r.appointmentId),['request-only']);
    await Promise.all(f.pending);
    assert.equal((await f.call('jordyn','/alerts')).data.alerts.filter(a=>a.title==='Rental confirmed').length,1);
  } finally { await Promise.allSettled(f.pending); f.close(); }
});

test("Request Work shows only future openings and counts them by studio day", () => {
  const a = {...booking("r1","Rental","19:00","21:00"),request:"open"};
  assert.deepEqual(requestDays([
    {...a,id:"later",start:localInstant(tomorrow+"T10:00")},a,{...a,id:"other"},
    {...a,id:"pending",request:"pending"},{...a,id:"started",start:at("17:00")},{...a,id:undefined}
  ],Date.parse(at("17:00"))),[{day,count:2},{day:tomorrow,count:1}]);
});

test("upload directory includes other hosts and past appointments without expanding the schedule", async t => {
  const f=await fixture(); t.after(f.close);
  const generation="team-uploads-directory";
  const liveStart=new Date(Date.now()-60000).toISOString(),liveEnd=new Date(Date.now()+3600000).toISOString();
  const liveDay=studioLocal(liveStart).slice(0,10);
  const hosted=booking("theirs","Studio A Rental","15:00","16:00",{start:liveStart,end:liveEnd,acceptedEmployeeIds:["jordyn"]});
  const pending=booking("pending","Photoshoot","16:00","17:00",{calendarInvitations:[{employeeId:"amia",status:"needsAction"}]});
  const older={...hosted,id:"past",start:"2026-01-02T01:00:00Z",end:"2026-01-02T02:00:00Z"};
  const appointments=[hosted,pending,older,{...older,id:"expired-offer",acceptedEmployeeIds:[]},
    {...older,id:"actual-cancellation",title:"Canceled: Studio A Rental"}];
  assert.equal((await f.call("sync","/sync/import",{generation,appointments})).status,200);
  assert.equal((await f.call("sync","/sync/commit",{generation,count:appointments.length,studioBusy:[]})).status,200);
  const endpoint="/content-appointments?day=";
  assert.equal((await f.call("sync",endpoint+day)).status,403);
  assert.equal((await f.call("rayne",endpoint+"2026-02-30")).status,400);
  for(const who of ["owner","rayne","jordyn"]){
    assert.deepEqual((await f.call(who,endpoint+day)).data.appointments,[]);
    const res=await f.call(who,endpoint+liveDay);
    assert.equal(res.status,200);
    assert.deepEqual(res.data.appointments.map(a=>a.id),["theirs"]);
    assert.doesNotMatch(JSON.stringify(res.data),/5500|Private contact|amia|jordyn|calendarInvitations|priceCents/);
    assert.equal(res.data.appointments[0].customer,"Private Client");
    const past=await f.call(who,endpoint+"2026-01-01");
    assert.deepEqual(past.data.appointments.map(a=>a.id).sort(),["expired-offer","past"]);
  }
  assert.deepEqual((await f.call("rayne","/schedule")).data.appointments,[]);
  // Calendar removes cancelled events in its next committed snapshot.
  const updated="upload-after-cancellation";
  assert.equal((await f.call("sync","/sync/import",{generation:updated,appointments:[pending]})).status,200);
  assert.equal((await f.call("sync","/sync/commit",{generation:updated,count:1,studioBusy:[]})).status,200);
  assert.deepEqual((await f.call("rayne",endpoint+liveDay)).data.appointments,[]);
  assert.equal((await f.call("owner","/team-roster",{id:"rayne",active:false,revision:0},"PUT")).status,200);
  assert.equal((await f.call("rayne",endpoint+day)).status,403);
});
