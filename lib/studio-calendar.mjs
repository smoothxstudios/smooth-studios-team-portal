import { categorizeAppointment } from './appointment-categories.mjs';
import { studioDayWindow } from './studio-hours.mjs';
import { addLocalDays, localInstant, overlaps, studioLocal } from './team-schedule.mjs';

export function studioRoom(title = '', location = '') {
  const source = [title, location].join(' ');
  const a = /\bstudio\s+a\b/i.test(source);
  const b = /\bstudio\s+b\b/i.test(source);
  if ((a && b) || /\bstudios?\s+a\s*(?:&|and|\/|\+)\s*b\b/i.test(source)) return 'both';
  if (a) return 'A';
  if (b) return 'B';
  if (/\b(?:cozy christmas|christmas sets?)\b/i.test(title)) return 'B';
  if (categorizeAppointment(title).id === 'outside' || /\b(?:off[- ]?site|on[- ]location)\b/i.test(source)) return 'offsite';
  return 'unknown';
}

// Include bookings outside opening hours, but offer gaps only within operating hours.
export function studioCalendarDay(entries, day) {
  const dayPeriod = { start: localInstant(day + 'T00:00'), end: localInstant(addLocalDays(day + 'T00:00', 1)) };
  const bookings = entries.filter(item => overlaps(item, dayPeriod)).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const hours = studioDayWindow(day);
  const rooms = ['A', 'B'].map(room => {
    const occupied = bookings.filter(item => [room, 'both', 'unknown'].includes(item.room));
    let cursor = Date.parse(hours.start);
    const close = Date.parse(hours.end), gaps = [];
    for (const item of occupied) {
      const start = Math.max(cursor, Date.parse(item.start)), end = Math.min(close, Date.parse(item.end));
      if (end <= cursor || start >= close) continue;
      if (cursor < start) gaps.push({ start: new Date(cursor).toISOString(), end: new Date(start).toISOString() });
      cursor = Math.max(cursor, end);
    }
    if (cursor < close) gaps.push({ start: new Date(cursor).toISOString(), end: hours.end });
    return { room, gaps };
  });
  return { bookings, rooms };
}

// Count a rental once on its studio start date, even across midnight.
export function requestDays(entries, now) {
  const counts = new Map();
  for (const item of entries) {
    if (!item.id || item.request !== 'open' || !(Date.parse(item.start) > now)) continue;
    const day = studioLocal(item.start).slice(0, 10);
    counts.set(day, (counts.get(day) || 0) + 1);
  }
  return Array.from(counts, ([day, count]) => ({ day, count })).sort((a, b) => a.day.localeCompare(b.day));
}
