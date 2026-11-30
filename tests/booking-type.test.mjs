import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { bookingType } from '../lib/booking-type.mjs';
import { loadDashboardModule } from './helpers/load-dashboard-module.mjs';

const { BookingTypeBadge } = loadDashboardModule('components/booking-type-badge.tsx');
const { EmployeeHome } = loadDashboardModule('components/employee-home.tsx');
const { AssignmentOffer } = loadDashboardModule('components/scheduling/assignment-offer.tsx');
const { EmployeeScheduleWeek } = loadDashboardModule('components/scheduling/employee-schedule.tsx');
const { AppointmentDetail } = loadDashboardModule('components/appointment-detail.tsx');
const noop = () => {};
const start = new Date(Date.now() + 86400000).toISOString();
const end = new Date(Date.parse(start) + 3600000).toISOString();
const booking = { id: 'synthetic-booking', title: 'Christmas Photoshoot Package', customer: 'Synthetic Client', start, end, priceCents: 5000, acceptedEmployeeIds: ['rayne'] };
const schedule = { appointments: [booking], assignments: [], blocks: [], revision: 1, syncedAt: start };
const render = (Component, props) => renderToStaticMarkup(createElement(Component, props));

test('booking labels distinguish room rentals and Christmas rentals from photography packages', () => {
  for (const title of ['Studio A Rental', 'Studio B Rental', 'Rental — Studio B', 'Quick Studio Rental', 'Christmas Set Rental', 'Christmas Studio Rental + 30 Minutes']) {
    assert.equal(bookingType({ title, rentalDetails: 'What type of photoshoot? Christmas photoshoot', customer: 'Photo Package', priceCents: 10000 }).id, 'rental', title);
  }
  for (const title of ['Christmas Photoshoot Package', 'Christmas Photo Session', 'Christmas Photography', 'Gold Graduation Package', 'Silver Portrait Package', 'Campaign Photoshoot', 'Group Photoshoot', 'Professional Digitals', 'Modeling Package']) assert.equal(bookingType({ title }).id, 'photoshoot', title);
  for (const title of ['Custom Consultation', 'Graduation Hype Video', 'Campaign Promo Video', 'Composite Editing Package', 'Podcast Recording', 'Event Recap Package', '']) assert.equal(bookingType({ title }).id, 'other', title);
  assert.equal(bookingType({ title: 'Custom Consultation', customer: 'Studio Rental', rentalDetails: 'Photography package', priceCents: 5000 }).id, 'other');
});

test('booking type icons have readable labels even in compact calendar marks', () => {
  for (const iconOnly of [false, true]) for (const title of ['Studio A Rental', 'Christmas Photoshoot Package']) {
    const html = render(BookingTypeBadge, { booking: { title }, iconOnly });
    assert.ok(html.includes(bookingType({ title }).label));
    assert.match(html, /aria-hidden="true"/);
    if (iconOnly) assert.match(html, /class="sr-only"/);
  }
});

test('photoshoot type and matching actions appear on employee Home, weekly schedule, offers and details', () => {
  const home = render(EmployeeHome, { userId: 'rayne', schedule, loading: false, options: { rentals: [], owed: 0, onSchedule: noop, onEarnings: noop, onGuide: noop }, onBlockTime: noop, renderOffer: noop, onOpenRental: noop });
  assert.match(home, /Photoshoot Package/);
  assert.match(home, /Your next booking/);
  assert.match(home, /View booking details/);
  assert.doesNotMatch(home, /Your next rental|View rental details/);
  const offer = { ...booking, id: 'synthetic-offer', employeeId: 'rayne', appointmentId: booking.id, status: 'pending', instructions: '' };
  const html = render(AssignmentOffer, { item: offer, schedule, isOwner: false, isHome: true, home: true, busy: false, needsRefresh: false, confirm: null });
  assert.match(html, /booking-type-photoshoot/);
  assert.match(html, /Accept package/);
  assert.doesNotMatch(html, /Accept rental/);
  const week = render(EmployeeScheduleWeek, { userId: 'rayne', schedule, week: start.slice(0, 10), onWeek: noop, onOpen: noop });
  assert.match(week, /booking-type-photoshoot/);
  const detail = render(AppointmentDetail, { item: { ...booking, appointment: booking, assignments: [], confirmations: [], pendingIds: [] }, userId: 'rayne', token: '', isOwner: false, busy: false, renderAssignment: noop, onAssign: noop, onRemovePerson: noop });
  assert.match(detail, /booking-type-photoshoot/);
  assert.match(detail, /Booking details/);
  assert.match(detail, /Booking price/);
});

test('standalone studio shifts do not acquire booking badges or package acceptance', () => {
  const item = { ...booking, id: 'synthetic-shift', title: 'Prepare Photoshoot Package Set', workType: 'studio-task', employeeId: 'rayne', appointmentId: null, status: 'pending', instructions: '' };
  const html = render(AssignmentOffer, { item, schedule: { ...schedule, appointments: [] }, isOwner: false, isHome: true, home: true, busy: false, needsRefresh: false, confirm: null });
  assert.doesNotMatch(html, /booking-type-badge|Accept package/);
  assert.match(html, /Accept Shift/);
});
