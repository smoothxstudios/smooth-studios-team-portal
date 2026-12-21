import { explicitlyCancelled } from '../../lib/appointment-lifecycle.mjs';
import { studioRoom } from '../../lib/studio-calendar.mjs';
import { bookingType } from '../../lib/booking-type.mjs';
import { studioLocal, localInstant, addLocalDays } from '../../lib/team-schedule.mjs';

// Free/busy only for studio Calendar entries outside the appointment importer.
export function studioCalendarHolds(events, bookings, asOf) {
  const ids = new Set(bookings.map(item => item.id));
  const day = studioLocal(Date.parse(asOf)).slice(0, 10) + 'T00:00';
  const from = Date.parse(localInstant(day)), until = Date.parse(localInstant(addLocalDays(day, 367)));
  const records = [];
  for (const event of events) {
    if (ids.has(event.id) || explicitlyCancelled(event) || event.transparency === 'transparent' || event.eventType === 'workingLocation') continue;
    const instant = field => field?.dateTime || (field?.date ? localInstant(field.date + 'T00:00') : null);
    const start = instant(event.start), end = instant(event.end);
    if (!(Date.parse(end) > Date.parse(start)) || Date.parse(end) <= from || Date.parse(start) >= until) continue;
    const title = event.visibility === 'private' ? '' : event.summary ?? '';
    const kind = bookingType({ title }).id;
    records.push({ start: new Date(start).toISOString(), end: new Date(end).toISOString(),
      room: studioRoom(title, event.location), kind: kind === 'photoshoot' ? kind : 'busy' });
  }
  return records;
}
