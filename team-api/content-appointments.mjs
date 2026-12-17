import { appointmentCancelled } from "../lib/appointment-lifecycle.mjs";
import { withoutRemovedRentalStaff } from "../lib/rental-staff.mjs";
import { addLocalDays, localInstant } from "../lib/team-schedule.mjs";

// Uploads are shared. The signed-in user's schedule, pay and assignment
// permissions remain separate. Only project booking labels for one studio day.
export function contentAppointments(snapshot, day, now = Date.now()) {
  const midnight = day + "T00:00";
  const from = Date.parse(localInstant(midnight));
  const until = Date.parse(localInstant(addLocalDays(midnight, 1)));
  const entries = [];
  for (const item of snapshot.appointments) {
    const start = Date.parse(item.start), end = Date.parse(item.end);
    const overnight = from <= now && now < until && start < from && now < end;
    if (!item.id || start > now || !(start < end) || (!overnight && (start < from || start >= until))) continue;
    const booking = withoutRemovedRentalStaff(item, snapshot.assignments, snapshot.state.synced_at);
    if (appointmentCancelled(booking, snapshot.assignments, now)) continue;
    const { id, title, customer, studioRoom } = booking;
    entries.push({ id, title, customer, studioRoom, start: item.start, end: item.end });
  }
  return entries.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}
