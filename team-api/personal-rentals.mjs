import { TEAM, addLocalDays, overlaps, studioLocal } from '../lib/team-schedule.mjs';
import { studioRoom } from '../lib/studio-calendar.mjs';
import { personalRentalQuote, personalRentalStarts } from '../lib/personal-rentals.mjs';
import { rentalDeductionDateEligible } from '../lib/team-rental-policy.mjs';
import { readTeamRoster } from './team-roster.mjs';

const guard = 'EXISTS (SELECT 1 FROM team_state WHERE id = 1 AND mutation = ?)';
const columns = 'id, employee_id AS employeeId, start, end, price_cents AS priceCents, status, appointment_id AS appointmentId';
async function addresses(db) {
  const config = await db.prepare('SELECT data FROM calendar_sync_config WHERE id = 1').first();
  return new Map(JSON.parse(config?.data ?? '{}').employees?.map(e => [e.id, e.email]) ?? []);
}

// Only the importer needs past approved quotes. No personal email addresses
// or free-form appointment details travel with these records.
export async function approvedRentals(db) {
  return (await db.prepare("SELECT " + columns + " FROM personal_rentals WHERE status = 'approved'").all()).results;
}

export async function personalRentalView(db, snapshot, user) {
  const owner = user === 'owner';
  const rows = (await db.prepare("SELECT " + columns + " FROM personal_rentals WHERE end > ? AND (employee_id = ? OR ? = 'owner') AND status != 'withdrawn' ORDER BY start")
    .bind(new Date().toISOString(), user, user).all()).results;
  const emails = await addresses(db);
  const members = await readTeamRoster(db);
  const canRent = id => members.some(member => member.id === id && member.active) && emails.has(id);
  const requests = rows.flatMap(row => {
    const status = row.appointmentId ? (snapshot.appointments.some(a => a.id === row.appointmentId &&
      a.personalRentalId === row.id && !a.cancelled) ? 'booked' : 'changed') : row.status;
    if (owner && (status === 'booked' || status === 'declined')) return [];
    return [{ ...row, status, ...(owner ? { email: emails.get(row.employeeId), active: canRent(row.employeeId) } : {}) }];
  });
  return { canRent: !owner && canRent(user), requests };
}

export async function personalRentalRoute({ db, snapshot, user, input, commit, fail, expectedRevision }) {
  expectedRevision(input, snapshot.state);
  const { action } = input;
  const owner = user === 'owner';
  if (!(owner ? ['approve','decline'] : ['request','withdraw']).includes(action)) fail(403, 'This rental action is unavailable.');
  const create = action === 'request';
  const now = Date.now();
  const when = new Date(now).toISOString();
  const open = (await db.prepare("SELECT " + columns + " FROM personal_rentals WHERE end > ? AND status IN ('pending','approved')").bind(when).all()).results;
  const saved = create ? null : open.find(row => row.id === input.id);
  if (!create && (!saved || saved.appointmentId || (!owner && saved.employeeId !== user) ||
      (action !== 'decline' && saved.status !== 'pending'))) fail(409, 'This request is no longer available. Check Schedule.');
  const employeeId = create ? user : saved.employeeId;
  const start = create ? input.start : saved.start;
  const minutes = create ? input.minutes : (Date.parse(saved.end) - Date.parse(start)) / 60000;
  const quote = personalRentalQuote(minutes);
  if (typeof start !== 'string' || !Number.isFinite(Date.parse(start)) || !quote ||
      (create && (input.employeeId !== undefined || input.room !== undefined || input.priceCents !== undefined))) {
    fail(400, 'Choose a listed Studio A rental and start time.');
  }
  const end = new Date(Date.parse(start) + minutes * 60000).toISOString();
  if (create || action === 'approve') {
    const member = (await readTeamRoster(db)).find(row => row.id === employeeId);
    if (!member?.active || !(await addresses(db)).has(employeeId) ||
        !rentalDeductionDateEligible(start, member.rentalDeductionStart)) fail(403, 'An active team account with a booking email is required.');
    const state = snapshot.state;
    if (state.studio_busy == null || !(now - Date.parse(state.synced_at) <= 7200000)) fail(409, 'Wait for a fresh studio calendar sync.');
    const day = studioLocal(start).slice(0,10);
    const bookings = snapshot.appointments.filter(a => !a.cancelled).map(a => ({ ...a, room: a.studioRoom ?? studioRoom(a.title) }));
    bookings.push(...JSON.parse(state.studio_busy));
    if (day > addLocalDays(studioLocal(now),365).slice(0,10) ||
        !personalRentalStarts(bookings, day, minutes, now).includes(start)) fail(409, 'Choose an open Studio A time.');
    if (open.some(row => !row.appointmentId && row.id !== saved?.id && (row.status === 'approved' || row.employeeId === employeeId) &&
        overlaps(row, {start,end}))) fail(409, 'A personal rental is already requested for this time.');
    if (create ? input.deductionCents !== quote.deductionCents : saved.priceCents !== quote.priceCents) {
      fail(409, 'The rental price changed. Refresh and review the deduction.');
    }
  }
  const name = TEAM.find(p => p.id === employeeId).name;
  const label = new Date(start).toLocaleString('en-US', { timeZone:'America/New_York', month:'short', day:'numeric', hour:'numeric', minute:'2-digit' });
  const status = { request:'pending', approve:'approved', withdraw:'withdrawn', decline:'declined' }[action];
  const title = { request:'Personal rental requested', approve:'Approved · awaiting Acuity', withdraw:'Rental request withdrawn', decline:'Personal rental declined' }[action];
  const notification = { request:'Request sent. Wait for Acuity confirmation before coming in.', approve:'Approved. Finish booking in Acuity to reserve the time.',
    withdraw:'Request withdrawn.', decline:'Request declined. No Acuity booking was changed.' }[action];
  await commit(db, snapshot.state, mutation => [create
    ? db.prepare('INSERT INTO personal_rentals (id,employee_id,start,end,price_cents,status) SELECT ?,?,?,?,?,? WHERE ' + guard)
      .bind(crypto.randomUUID(),employeeId,start,end,quote.priceCents,status,mutation)
    : db.prepare('UPDATE personal_rentals SET status = ? WHERE id = ? AND ' + guard).bind(status,saved.id,mutation)
  ], [{ userId: owner ? employeeId : 'owner', personId: employeeId, kind:'notice', target:'scheduling', targetId:null,
    title, body: (owner ? '' : name + ' · ') + 'Studio A · ' + label + ' ET · ' + minutes + ' min.' }]);
  return { saved:true, notification };
}

// Couple the first exact Acuity match to the schedule commit. A canceled
// appointment cannot release its quote for a different booking.
export async function linkPersonalRentals(db, appointments, fail) {
  const matches = appointments.filter(a => a.personalRentalId);
  if (!matches.length) return [];
  const quotes = new Map((await approvedRentals(db)).map(q => [q.id, q]));
  const links = [];
  for (const a of matches) {
    const q = quotes.get(a.personalRentalId);
    if (!q || q.employeeId !== a.teamRenterId || q.start !== a.start || q.end !== a.end ||
        q.priceCents !== a.priceCents || a.studioRoom !== 'A' || (q.appointmentId && q.appointmentId !== a.id)) {
      fail(409, 'A personal rental changed. Refresh the calendar before importing.');
    }
    quotes.delete(q.id);
    if (!q.appointmentId) links.push({ id: q.id, appointmentId: a.id });
  }
  return links;
}
