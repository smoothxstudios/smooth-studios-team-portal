import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDashboardModule } from './helpers/load-dashboard-module.mjs';

const { AppointmentDetail } = loadDashboardModule('components/appointment-detail.tsx');
const appointment = { id: 'synthetic-rental', title: 'Studio A Rental', customer: 'Example Client',
  start: '2026-10-29T23:00:00Z', end: '2026-10-30T00:00:00Z', priceCents: 5000,
  rentalDetails: 'What color backdrop do you need set up?:\nWhite', acceptedEmployeeIds: ['rayne'] };
function render(payment, isOwner = false) {
  return renderToStaticMarkup(createElement(AppointmentDetail, {
    item: { ...appointment, appointment: { ...appointment, ...payment }, assignments: [], confirmations: [], pendingIds: [] },
    userId: isOwner ? 'owner' : 'rayne', token: 'synthetic-token', isOwner, busy: false, feedback: null,
    onPayment: () => {}, renderAssignment: () => null, onAssign: () => {}, onRemovePerson: async () => true,
  }));
}

test('appointment details distinguish the outstanding amount from a confirmed payment status', () => {
  for (const isOwner of [false, true]) {
    for (const paidOnlineCents of [0, 5500]) {
      const paid = render({ priceCents: 5500, fullyPaid: true, paidOnlineCents }, isOwner);
      assert.match(paid, /White/);
      assert.match(paid, /Rental price<\/dt><dd>\$55\.00<\/dd>/);
      assert.match(paid, /Balance due<\/dt><dd>\$0\.00<\/dd>/);
      assert.match(paid, />Paid in full<\/p>/);
      assert.doesNotMatch(paid, /Confirm with Smooth|Review payment/);
    }
    const partial = render({ fullyPaid: false, paidOnlineCents: 2000 }, isOwner);
    assert.match(partial, /Balance due<\/dt><dd>\$30\.00<\/dd>/);
    assert.doesNotMatch(partial, /Paid in full/);
    assert.equal(partial.includes('Review payment'), isOwner);
    for (const paidOnlineCents of [null, 5000]) {
      const unconfirmed = render({ fullyPaid: false, paidOnlineCents }, isOwner);
      assert.match(unconfirmed, /Payment needs review/);
      assert.ok(unconfirmed.includes(isOwner ? 'Unconfirmed' : 'Confirm with Smooth'));
      assert.doesNotMatch(unconfirmed, /Paid in full|Balance due/);
    }
  }
});

const { AssignmentOffer } = loadDashboardModule('components/scheduling/assignment-offer.tsx');
test('only owners see removal in appointment details for live and completed rentals', () => {
  for (const source of ["calendar", "app", "owner"]) for (const isOwner of [false, true]) for (const ended of [false, true]) {
    const rental = { ...appointment, start: new Date(Date.now() - 3600000).toISOString(), end: new Date(Date.now() + (ended ? -1000 : 3600000)).toISOString() };
    const offer = { ...rental, id: 'synthetic-offer', employeeId: 'rayne', appointmentId: rental.id, status: 'accepted', ownerConfirmation: source === 'owner' ? { confirmedBy: 'owner' } : undefined };
    const schedule = { appointments: [rental], assignments: source === "calendar" ? [] : [offer], blocks: [] };
    const html = renderToStaticMarkup(createElement(AppointmentDetail, {
      item: { ...rental, appointment: rental, assignments: schedule.assignments, confirmations: [{ employeeId: 'rayne', calendarAccepted: true }], pendingIds: [] },
      userId: isOwner ? 'owner' : 'rayne', token: 'synthetic-token', isOwner, busy: false, feedback: null,
      renderAssignment: (item, compact, onRemove) => createElement(AssignmentOffer, { item, compact, onRemove, schedule, isOwner, isHome: false, home: false, busy: false, needsRefresh: false, confirm: null }),
      onAssign: () => {}, onRemovePerson: async () => true,
    }));
    assert.equal(/>Remove person<|aria-label="Remove rayne from rental"/.test(html), isOwner, `source=${source}, owner=${isOwner}, ended=${ended}`);
  }
});

test('confirmed photoshoot staff can open the booked-length timer beside the intake answers', () => {
  const shoot = { title: 'Quick Graduation Package', end: '2026-10-29T23:30:00Z', rentalDetails: 'School?:\nExample University' };
  const item = { ...appointment, ...shoot, appointment: { ...appointment, ...shoot }, confirmedIds: ['rayne'], assignments: [], confirmations: [], pendingIds: [] };
  const panel = (item, userId) => renderToStaticMarkup(createElement(AppointmentDetail, {
    item, userId, isOwner: false, token: 'synthetic-token', busy: false,
    renderAssignment: () => null, feedback: null,
  }));
  const html = panel(item, 'rayne');
  assert.match(html, /Photoshoot timer/);
  assert.match(html, /30:00/);
  assert.match(html, /Example University/);
  assert.doesNotMatch(panel(item, 'unassigned'), /Photoshoot timer/);
  assert.doesNotMatch(panel({ ...item, appointment: { ...item.appointment, cancelled: true } }, 'rayne'), /Photoshoot timer/);
  assert.doesNotMatch(render({}), /Photoshoot timer/);
});
