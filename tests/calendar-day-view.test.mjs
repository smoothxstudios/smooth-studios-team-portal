import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDashboardModule } from './helpers/load-dashboard-module.mjs';
import { localInstant } from '../lib/team-schedule.mjs';
import { calendarDays } from '../lib/schedule-calendar.mjs';

const { OwnerScheduleCalendar } = loadDashboardModule('components/owner-schedule-calendar.tsx');
const noop = () => {};
const booking = (id, day, title) => ({ id, kind: 'work', title, customer: `Client ${id}`,
  start: localInstant(`${day}T17:00`), end: localInstant(`${day}T18:00`), status: 'pending',
  employeeIds: ['rayne'], confirmations: [], assignments: [], appointment: { id, title } });
const entries = [booking('previous', '2026-11-30', 'Studio Rental'), booking('current', '2026-12-01', 'Photoshoot Package'), booking('next', '2026-12-02', 'Studio Rental')];
const render = view => renderToStaticMarkup(createElement(OwnerScheduleCalendar, { selectedDay: '2026-12-01', today: '2026-12-01', now: Date.parse('2026-12-01T12:00Z'),
  days: calendarDays('2026-12-01', view), view, entries: [entries[1]], monthEntries: entries,
  bookingFilter: 'all', onBookingFilter: noop, onDay: noop, onNavigate: noop, onEvent: noop }));

test('Day uses readable cards, date controls and hidden adjacent-day previews across a month boundary', () => {
  const html = render('day');
  assert.match(html, /calendar-day-cards/); assert.doesNotMatch(html, /calendar-time-scroll/);
  assert.match(html, /Swipe left or right to change days/);
  assert.match(html, /aria-label="Previous day"/); assert.match(html, /aria-label="Next day"/);
  assert.match(html, /data-day="2026-11-30"/); assert.match(html, /data-day="2026-12-02"/);
  assert.equal((html.match(/aria-hidden="true" inert=""/g) ?? []).length, 2, 'previews are not keyboard or screen-reader targets');
  for (const id of ['previous', 'current', 'next']) assert.ok(html.includes(`Client ${id}`));
  assert.match(html, /Photoshoot Package/); assert.match(html, /5:00 PM–6:00 PM/);
});

test('Week retains its hourly timeline and Month retains its calendar grid', () => {
  assert.match(render('week'), /calendar-time-scroll/);
  assert.doesNotMatch(render('week'), /calendar-day-viewport/);
  assert.match(render('month'), /calendar-month-days/);
});
