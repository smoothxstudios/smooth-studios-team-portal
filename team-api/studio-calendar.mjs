import { captureOverlapApprovals, unapprovedAssignmentConflicts } from '../lib/assignment-conflict-review.mjs';
import { bookingType } from '../lib/booking-type.mjs';
import { withoutRemovedRentalStaff } from '../lib/rental-staff.mjs';
import { studioRoom } from '../lib/studio-calendar.mjs';
import { addLocalDays, localInstant, studioLocal, TEAM } from '../lib/team-schedule.mjs';
import { rentalAlertTargetId } from '../lib/alert-target.mjs';

const samePeriod = (record, booking) => record.start === booking.start && record.end === booking.end;
const fresh = state => Date.now() - Date.parse(state.synced_at) <= 2 * 3600_000;
const openOffer = offer => ['pending', 'accepted'].includes(offer.status);
const guard = 'EXISTS (SELECT 1 FROM team_state WHERE id = 1 AND mutation = ?)';

function openRental(booking, offers, now, requestedBy) {
  return !booking.cancelled && !booking.ownerAccepted && !booking.teamRenterId && Date.parse(booking.start) > now &&
    bookingType(booking).id === 'rental' && !booking.acceptedEmployeeIds?.length &&
    !booking.calendarInvitations?.some(guest => guest.employeeId === requestedBy ? guest.status === 'declined' : guest.status !== 'declined') && !offers.some(openOffer);
}
function currentStaff(snapshot, booking) {
  const offers = snapshot.assignments.filter(offer => offer.appointmentId === booking.id && samePeriod(offer, booking));
  return { booking: withoutRemovedRentalStaff(booking, offers, snapshot.state.synced_at), offers };
}
export function reviewableRental(snapshot, item, employeeId) {
  const { booking, offers } = currentStaff(snapshot, item);
  return openRental(booking, offers, Date.now(), employeeId);
}
export function validateStudioHolds(records, fail) {
  if (records === undefined) return null;
  if (!Array.isArray(records)) fail(400, 'Invalid studio calendar.');
  return JSON.stringify(records.map(({ start, end, room, kind }) => {
    if (!(Date.parse(end) > Date.parse(start)) || !['A','B','both','offsite','unknown'].includes(room) ||
        !['busy','photoshoot'].includes(kind)) fail(400, 'Invalid studio calendar entry.');
    return { start: new Date(start).toISOString(), end: new Date(end).toISOString(), room, kind };
  }));
}

export async function sharedStudioSchedule(db, snapshot, user) {
  const owner = user === 'owner', now = Date.now();
  const requests = (await db.prepare("SELECT appointment_id, employee_id, start, end, status FROM rental_work_requests WHERE end > ? AND (employee_id = ? OR ? = 'owner') AND (? != 'owner' OR status = 'pending')")
    .bind(new Date(now).toISOString(), user, user, user).all()).results;
  const today = studioLocal(now).slice(0, 10), lastDay = addLocalDays(today + 'T00:00', 365).slice(0, 10);
  const from = Date.parse(localInstant(today + 'T00:00')), until = Date.parse(localInstant(addLocalDays(lastDay + 'T00:00', 1)));
  const bookings = [], review = [];
  const activeMember = !owner && !(await db.prepare('SELECT 1 FROM team_roster WHERE user_id = ? AND active = 0').bind(user).first());
  for (const item of snapshot.appointments) {
    if (item.cancelled || Date.parse(item.end) <= from || Date.parse(item.start) >= until) continue;
    const { booking, offers } = currentStaff(snapshot, item);
    const open = openRental(booking, offers, now);
    const matching = requests.filter(row => row.appointment_id === item.id && samePeriod(row, item));
    if (owner) {
      for (const row of matching.filter(row => open || openRental(booking, offers, now, row.employee_id))) review.push({ appointmentId: item.id, employeeId: row.employee_id, start: item.start, end: item.end });
    } else {
      const previous = matching[0]?.status;
      const ownOffer = offers.find(offer => offer.employeeId === user && openOffer(offer));
      let request = null;
      if (open && activeMember) request = previous === 'pending' || previous === 'declined' ? previous : 'open';
      else if (previous === 'pending' && openRental(booking, offers, now, user)) request = 'pending';
      else if (previous) request = previous === 'declined' ? 'declined' : ownOffer?.status === 'accepted' ? 'assigned' : ownOffer ? 'offered' : 'closed';
      bookings.push({ id: item.id, start: item.start, end: item.end, room: item.studioRoom ?? studioRoom(item.title),
        kind: bookingType(item).id, request });
    }
  }
  if (owner) return { rentalWorkRequests: review.sort((a,b) => a.start.localeCompare(b.start)) };
  // A staff shift appears in the agenda but does not reserve either room.
  for (const shift of snapshot.assignments) {
    if (shift.workType === 'studio-task' && openOffer(shift) && Date.parse(shift.end) > from && Date.parse(shift.start) < until) {
      bookings.push({ start: shift.start, end: shift.end, room: 'team', kind: 'shift' });
    }
  }
  for (const hold of JSON.parse(snapshot.state.studio_busy ?? '[]')) bookings.push(hold);
  return { studioCalendar: { today, lastDay, syncedAt: snapshot.state.synced_at,
    complete: snapshot.state.studio_busy != null && fresh(snapshot.state), bookings } };
}

export async function checkRentalRequest(db, snapshot, input, employeeId, fail, action = 'request') {
  const item = snapshot.appointments.find(booking => booking.id === input.appointmentId);
  if (!item || !samePeriod(input, item)) fail(409, 'This booking changed. Reload the calendar to review it.');
  const { booking, offers } = currentStaff(snapshot, item);
  if (!openRental(booking, offers, Date.now(), action === 'request' ? undefined : employeeId)) fail(409, 'This rental is no longer open for requests.');
  if (action !== 'decline' && (!fresh(snapshot.state) || snapshot.state.studio_busy == null)) fail(409, 'The studio calendar needs a fresh sync before taking requests.');
  if (action !== 'decline' && await db.prepare('SELECT 1 FROM team_roster WHERE user_id = ? AND active = 0').bind(employeeId).first()) fail(403, 'Only active team members can request rentals.');
  return matchingRequest(db, item, employeeId);
}
export function matchingRequest(db, item, employeeId) {
  return db.prepare('SELECT status FROM rental_work_requests WHERE appointment_id = ? AND employee_id = ? AND start = ? AND end = ?')
    .bind(item.id, employeeId, item.start, item.end).first();
}
export async function rentalRequestRoute({ db, snapshot, user, input, decline, fail, commit, expectedRevision }) {
  if (decline !== (user === 'owner')) fail(403, 'This rental request action is unavailable to your account.');
  const employeeId = decline ? input.employeeId : user;
  const row = await checkRentalRequest(db, snapshot, input, employeeId, fail, decline ? 'decline' : 'request');
  const status = decline ? 'declined' : 'pending';
  const notification = decline ? 'Request declined.' : 'Request sent to Smooth.';
  if (row?.status === status) return { saved: true, notification };
  if ((decline && row?.status !== 'pending') || (!decline && row?.status === 'declined')) fail(409, 'This request is already closed.');
  expectedRevision(input, snapshot.state);
  const name = TEAM.find(person => person.id === employeeId)?.name ?? 'A team member';
  const when = new Date(input.start).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  await commit(db, snapshot.state, mutation => [db.prepare(
    'INSERT INTO rental_work_requests (appointment_id,employee_id,start,end,status) SELECT ?,?,?,?,? WHERE ' + guard +
    ' ON CONFLICT(appointment_id,employee_id) DO UPDATE SET start=excluded.start,end=excluded.end,status=excluded.status')
    .bind(input.appointmentId, employeeId, input.start, input.end, status, mutation)], [{
    userId: decline ? employeeId : 'owner', personId: employeeId, kind: 'notice', target: 'scheduling',
    targetId: decline ? null : rentalAlertTargetId(input.appointmentId), title: decline ? 'Rental request declined' : 'Rental work request',
    body: decline ? 'Smooth declined your rental request for ' + when + '.' : name + ' requested the rental on ' + when + '.'
  }]);
  return { saved: true, notification };
}
// Old approvals saved a pending offer. Match both parties' actions for the original
// time before repairing it. Leave changed, disputed or previously staffed rentals alone.
export async function previouslyApprovedRequests(db, snapshot, now) {
  const rows = (await db.prepare("SELECT * FROM rental_work_requests WHERE status = 'closed' AND start > ? AND employee_id NOT IN (SELECT user_id FROM team_roster WHERE active = 0)")
    .bind(new Date(now).toISOString()).all()).results;
  const confirmed = [];
  for (const row of rows) {
    const booking = snapshot.appointments.find(item => item.id === row.appointment_id);
    if (!booking || !samePeriod(row, booking) || booking.cancelled || booking.ownerAccepted || booking.teamRenterId || bookingType(booking).id !== 'rental') continue;
    const offers = snapshot.assignments.filter(item => item.appointmentId === booking.id);
    if (offers.length !== 1) continue;
    const [offer] = offers;
    if (offer.status !== 'pending' || offer.employeeId !== row.employee_id || !samePeriod(offer, booking) || offer.calendarChange || offer.removeCalendarGuest) continue;
    if (booking.acceptedEmployeeIds?.some(id => id !== offer.employeeId) ||
        booking.calendarInvitations?.some(guest => guest.employeeId === offer.employeeId ? guest.status === 'declined' : guest.status !== 'declined')) continue;
    if (unapprovedAssignmentConflicts(offer.employeeId, offer, snapshot.blocks, snapshot.assignments, snapshot.appointments, offer.id).length) continue;
    confirmed.push({ ...offer, status: 'accepted', approvedRequest: { start: row.start, end: row.end }, updatedAt: new Date(now).toISOString(),
      overlapApprovals: captureOverlapApprovals(offer, snapshot.assignments) });
  }
  return confirmed;
}

export function closeRentalRequests(db, appointmentId, mutation) {
  return db.prepare("UPDATE rental_work_requests SET status = 'closed' WHERE appointment_id = ? AND status = 'pending' AND " + guard).bind(appointmentId, mutation);
}
