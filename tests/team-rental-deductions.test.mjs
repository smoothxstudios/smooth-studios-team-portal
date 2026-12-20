import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/notification-fixture.mjs';
import { paymentAccounts } from '../team-api/payroll-payments.mjs';
import { rentalDeductionDateEligible, validRentalDeductionStart } from '../lib/team-rental-policy.mjs';
import { scopedPayroll } from '../lib/payroll-advances.mjs';
import { buildDashboardPayloads } from '../scripts/lib/dashboard-data.mjs';
import { calendarRecord } from '../lib/sync-records.mjs';
import { verifyRentalDeductions } from '../scripts/lib/verify-rental-deductions.mjs';

const now = Date.parse('2026-11-10T18:00:00Z');
const booking = (id, start, overrides = {}) => ({
  id, start, end: new Date(Date.parse(start) + 3600000).toISOString(), title: 'Studio A Rental',
  customer: 'Rayne', teamRenterId: 'rayne', priceCents: 6000, paidOnlineCents: 3500,
  acceptedEmployeeIds: [], ...overrides,
});
function put(f, a) {
  f.DB.sqlite.prepare('INSERT OR REPLACE INTO team_appointments(generation,id,data) VALUES (?,?,?)').run('', a.id, JSON.stringify(a));
}

test('deployment verification accepts normalized Calendar timestamps and catches wrong amounts or missing deductions', async () => {
  const f = await fixture();
  const source = booking('offset', '2026-11-07T12:00:00-05:00');
  put(f, calendarRecord(source));
  const state = await paymentAccounts(f.DB, 'rayne', now);
  assert.notEqual(state.rentalCharges[0].startAt, source.start);
  assert.doesNotThrow(() => verifyRentalDeductions(state, [source], new Date(now).toISOString()));
  assert.throws(() => verifyRentalDeductions({ ...state, rentalCharges: [] }, [source], new Date(now).toISOString()), /missing its deduction/);
  assert.throws(() => verifyRentalDeductions({ ...state, rentalCharges: [{ ...state.rentalCharges[0], amountCents: 2500 }] }, [source], new Date(now).toISOString()), /full booking price/);
  assert.throws(() => verifyRentalDeductions({ ...state, rentalCharges: [...state.rentalCharges, ...state.rentalCharges] }, [source], new Date(now).toISOString()), /counted twice/);
  f.close();
});

test('cutoff is inclusive September 25 in studio time, using the start of overnight rentals', async () => {
  const f = await fixture();
  put(f, booking('earlier-evening', '2026-09-25T03:59:00Z'));
  put(f, booking('cutoff', '2026-09-25T04:00:00Z'));
  put(f, booking('summer', '2026-06-26T17:00:00Z'));
  put(f, booking('dst', '2026-11-01T06:00:00Z'));
  put(f, booking('future', '2026-11-11T17:00:00Z'));
  put(f, booking('cancelled', '2026-11-07T17:00:00Z', { cancelled: true }));
  const state = await paymentAccounts(f.DB, 'rayne', now);
  assert.deepEqual(state.rentalCharges.map(c => c.rentalId), ['cutoff', 'dst']);
  assert.equal(state.accounts[0].rentalBalanceCents, 12000);
  assert.equal(rentalDeductionDateEligible(undefined), false);
  assert.equal(rentalDeductionDateEligible('not a date'), false);
  f.close();
});

test('full booking prices count for paid, partly paid, unpaid, and manual-paid rentals', async () => {
  const f = await fixture();
  for (const [id, paidOnlineCents, fullyPaid] of [['paid', 6000, true], ['partial', 3500, false], ['unpaid', 0, false], ['manual', null, true], ['tip', 8000, true]]) {
    put(f, booking(id, '2026-11-07T17:00:00Z', { paidOnlineCents, fullyPaid }));
  }
  const state = await paymentAccounts(f.DB, 'rayne', now);
  assert.equal(state.rentalCharges.length, 5);
  assert.ok(state.rentalCharges.every(c => c.amountCents === 6000 && c.outstandingCents === 6000));
  assert.equal(state.accounts[0].carryForwardCents, 30000);
  assert.equal(state.accounts[0].payableCents, 0);
  f.close();
});

test('saved deductions are credited once and earlier settlements are left intact without blocking pay', async () => {
  const f = await fixture();
  put(f, booking('partial', '2026-11-07T17:00:00Z'));
  put(f, booking('settled', '2026-10-25T17:00:00Z'));
  put(f, booking('old', '2026-06-26T17:00:00Z'));
  for (const [id, amount] of [['partial', 2500], ['settled', 6000], ['old', 4000]]) {
    f.DB.sqlite.prepare('INSERT INTO payroll_rental_deductions(employee_id,rental_id,amount_cents) VALUES (?,?,?)').run('rayne', id, amount);
  }
  const before = f.DB.sqlite.prepare('SELECT * FROM payroll_rental_deductions ORDER BY rental_id').all();
  const first = await paymentAccounts(f.DB, 'rayne', now);
  assert.equal(first.accounts[0].rentalBalanceCents, 3500);
  assert.equal(first.accounts[0].reviewCount, 0);
  assert.equal(first.rentalCharges.find(c => c.rentalId === 'partial').appliedCents, 2500);
  assert.equal(first.rentalCharges.find(c => c.rentalId === 'settled').outstandingCents, 0);
  assert.deepEqual(await paymentAccounts(f.DB, 'rayne', now), first);
  assert.deepEqual(f.DB.sqlite.prepare('SELECT * FROM payroll_rental_deductions ORDER BY rental_id').all(), before);
  f.close();
});

test('removed or reduced post-cutoff rentals still require review after a saved deduction', async () => {
  const f = await fixture();
  put(f, booking('reduced', '2026-11-07T17:00:00Z', { priceCents: 1000 }));
  for (const id of ['removed', 'reduced']) f.DB.sqlite.prepare('INSERT INTO payroll_rental_deductions(employee_id,rental_id,amount_cents) VALUES (?,?,?)').run('rayne', id, 2500);
  const state = await paymentAccounts(f.DB, 'rayne', now);
  assert.equal(state.accounts[0].reviewCount, 2);
  assert.equal(state.accounts[0].rentalBalanceCents, 0);
  f.close();
});

test('renter matching uses a unique exact customer name or known email, never crew or a name in notes', () => {
  const config = { timeZone: 'America/New_York', importStart: '2026-01-01T00:00:00Z', commissionRate: .3,
    owner: { name: 'Studio' }, employees: [{ id: 'rayne', name: 'Rayne', email: 'r@example.invalid' }, { id: 'jordyn', name: 'Jordyn', email: 'j@example.invalid' }] };
  const event = { id: 'own', summary: '  RAYNE  : Studio A Rental', description: 'Price: $60\nEmail: different@example.invalid',
    start: { dateTime: '2026-11-07T17:00:00Z' }, end: { dateTime: '2026-11-07T18:00:00Z' }, attendees: [{ email: 'jordyn@example.invalid', responseStatus: 'accepted' }] };
  const renter = (patch, employees = config.employees) => buildDashboardPayloads({ calendarEvents: [{ ...event, ...patch }], config: { ...config, employees }, ledger: { employees: {} }, overrides: { events: {} }, source: 'sample' }).owner.rentals[0].teamRenterId;
  assert.equal(renter({}), 'rayne');
  assert.equal(renter({ description: 'Name: Jordyn\nPrice: $60' }), 'jordyn');
  assert.equal(renter({ description: 'Name: Rayne\nEmail: j@example.invalid\nPrice: $60' }), 'jordyn');
  assert.equal(renter({ summary: 'Rayne Otherperson: Studio A Rental' }), undefined);
  assert.equal(renter({ summary: 'Client: Studio A Rental', description: 'Price: $60\nAssistant: Rayne' }), undefined);
  assert.equal(renter({ summary: 'Rayne: Portrait Session' }), undefined);
  assert.equal(renter({ start: { dateTime: '2026-09-24T17:00:00Z' }, end: { dateTime: '2026-09-24T18:00:00Z' } }), undefined);
  assert.equal(renter({}, [...config.employees, { id: 'another-rayne', name: 'Rayne' }]), undefined);
});

test('a personal cutoff cannot move the studio cutoff earlier and uses the local start date', () => {
  assert.equal(rentalDeductionDateEligible('2026-09-24T17:00:00Z', '2026-08-01'), false);
  assert.equal(rentalDeductionDateEligible('2026-11-08T04:59:59Z', '2026-11-08'), false);
  assert.equal(rentalDeductionDateEligible('2026-11-08T05:00:00Z', '2026-11-08'), true);
  assert.equal(rentalDeductionDateEligible('2026-11-08T17:00:00Z', 'invalid'), false);
  for (const value of ['2026-02-30', '2026-13-01', '', '2026-1-01', '2026-11-08T00:00Z']) assert.equal(validRentalDeductionStart(value), false);
  assert.equal(validRentalDeductionStart('2028-02-29'), true);
});

test('saving a team start excludes earlier rentals and restores earned pay without recording a payment', async () => {
  const f = await fixture();
  const before = booking('before-team', '2026-10-01T23:00:00Z', { priceCents: 10000, paidOnlineCents: 10000 });
  put(f, before);
  f.DB.sqlite.prepare(`INSERT INTO payroll_rental_earnings(generation,employee_id,rental_id,amount_cents,paid_cents,earned_at,eligible,as_of)
    VALUES ('','rayne','earned-work',7500,0,'2026-11-01T18:00:00Z',1,'2026-11-10T18:00:00Z')`).run();
  assert.equal((await paymentAccounts(f.DB, 'rayne', now)).accounts[0].payableCents, 0);
  const oldPreview = (await f.call('owner', '/payroll/payments/preview?employee=rayne&through=2026-11-10')).data;
  const saved = await f.call('owner', '/team-roster', { id: 'rayne', rentalDeductionStart: '2026-10-10', revision: 0 }, 'PUT');
  assert.equal(saved.status, 200);
  assert.equal(saved.data.active, true);
  const after = await paymentAccounts(f.DB, 'rayne', now);
  assert.equal(after.accounts[0].payableCents, 7500);
  assert.equal(after.accounts[0].rentalBalanceCents, 0);
  assert.equal(after.accounts[0].carryForwardCents, 0);
  assert.deepEqual(after.rentalCharges, []);
  assert.deepEqual(after.paymentReceipts, []);
  const stalePayment = await f.call('owner', '/payroll/payments', { id: crypto.randomUUID(), employeeId: 'rayne', through: '2026-11-10',
    revision: oldPreview.revision, reviewKey: oldPreview.reviewKey, cashCents: oldPreview.cashCents, method: '', note: '' });
  assert.equal(stalePayment.status, 409);
  assert.equal(f.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM payroll_rental_deductions').get().n, 0);
  assert.doesNotThrow(() => verifyRentalDeductions(after, [before], new Date(now).toISOString()));
  put(f, before); // Reimporting the booking cannot restore the excluded deduction.
  assert.equal((await paymentAccounts(f.DB, 'rayne', now)).accounts[0].payableCents, 7500);
  f.close();
});

test('a cutoff applies to one renter and preserves deductions on or after their start', async () => {
  const f = await fixture();
  put(f, booking('earlier', '2026-11-07T17:00:00Z'));
  put(f, booking('eligible', '2026-11-08T17:00:00Z'));
  put(f, booking('other-person', '2026-11-07T17:00:00Z', { teamRenterId: 'jordyn' }));
  await f.call('owner', '/team-roster', { id: 'rayne', rentalDeductionStart: '2026-11-08', revision: 0 }, 'PUT');
  const state = await paymentAccounts(f.DB, 'owner', now);
  assert.deepEqual(state.rentalCharges.map(c => c.rentalId), ['other-person', 'eligible']);
  assert.equal(state.accounts.find(a => a.employeeId === 'rayne').rentalBalanceCents, 6000);
  assert.equal(state.accounts.find(a => a.employeeId === 'jordyn').rentalBalanceCents, 6000);
  assert.deepEqual((await paymentAccounts(f.DB, 'jordyn', now)).rentalPolicies, []);
  assert.deepEqual(scopedPayroll({ ...state, balances: [], allocations: [] }, 'jordyn').rentalPolicies, []);
  const employeeRoster = await f.call('jordyn', '/team-roster');
  assert.ok(employeeRoster.data.members.every(member => !Object.hasOwn(member, 'rentalDeductionStart')));
  f.close();
});

test('cutoff saves require the owner, reject invalid or stale changes, and preserve visibility', async () => {
  const f = await fixture();
  const input = { id: 'rayne', rentalDeductionStart: '2026-11-08', revision: 0 };
  assert.equal((await f.call('rayne', '/team-roster', input, 'PUT')).status, 403);
  assert.equal((await f.call('owner', '/team-roster', { ...input, rentalDeductionStart: '2026-02-30' }, 'PUT')).status, 400);
  await f.call('owner', '/team-roster', { id: 'rayne', active: false, revision: 0 }, 'PUT');
  assert.equal((await f.call('owner', '/team-roster', input, 'PUT')).status, 409);
  const before = (await paymentAccounts(f.DB, 'owner', now)).accountRevision;
  const saved = await f.call('owner', '/team-roster', { ...input, revision: 1 }, 'PUT');
  assert.equal(saved.status, 200);
  assert.equal(saved.data.active, false);
  assert.equal(saved.data.rentalDeductionStart, input.rentalDeductionStart);
  assert.ok((await paymentAccounts(f.DB, 'owner', now)).accountRevision > before);
  const active = await f.call('owner', '/team-roster', { id: 'rayne', active: true, revision: saved.data.revision }, 'PUT');
  assert.equal(active.data.rentalDeductionStart, input.rentalDeductionStart);
  const cleared = await f.call('owner', '/team-roster', { id: 'rayne', rentalDeductionStart: null, revision: active.data.revision }, 'PUT');
  assert.equal(cleared.data.rentalDeductionStart, null);
  assert.equal(cleared.data.active, true);
  f.close();
});

test('an already settled rental newly excluded by a cutoff requires review without rewriting its settlement', async () => {
  const f = await fixture();
  put(f, booking('settled-before-team', '2026-11-07T17:00:00Z'));
  f.DB.sqlite.prepare('INSERT INTO payroll_rental_deductions(employee_id,rental_id,amount_cents) VALUES (?,?,?)').run('rayne', 'settled-before-team', 2500);
  const before = f.DB.sqlite.prepare('SELECT * FROM payroll_rental_deductions').all();
  await f.call('owner', '/team-roster', { id: 'rayne', rentalDeductionStart: '2026-11-08', revision: 0 }, 'PUT');
  const state = await paymentAccounts(f.DB, 'rayne', now);
  assert.equal(state.accounts[0].reviewCount, 1);
  assert.equal(state.rentalCharges[0].needsReview, true);
  assert.equal(state.rentalCharges[0].appliedCents, 2500);
  assert.deepEqual(f.DB.sqlite.prepare('SELECT * FROM payroll_rental_deductions').all(), before);
  const preview = await f.call('owner', '/payroll/payments/preview?employee=rayne&through=2026-11-10');
  assert.equal(preview.data.reviewCount, 1);
  f.close();
});

test('team discount follows Eastern start, credits actual payments, and waives just one rental', async t => {
  const f = await fixture();
  t.after(() => f.close());
  const time = Date.parse('2026-12-20T23:00:00Z');
  const start = '2026-12-20T05:00:00Z';
  const rentals = [
    booking('before', '2026-12-20T04:59:59Z'),
    booking('waived', start, { paidOnlineCents: 0, rentalDeductionWaived: true }),
    booking('regular', start, { paidOnlineCents: 0 }),
    booking('partial', start, { paidOnlineCents: 2000 }),
    booking('minimum', start, { priceCents: 1500, paidOnlineCents: 0 }),
    booking('below', start, { priceCents: 1000, paidOnlineCents: 0 }),
    booking('paid', start, { paidOnlineCents: 6000 }),
    booking('manual', start, { paidOnlineCents: null, fullyPaid: true }),
    booking('client', start, { teamRenterId: undefined }),
    booking('future', '2026-12-21T17:00:00Z'),
  ];
  for (const r of rentals) put(f, calendarRecord(r));
  put(f, booking('cancelled', start, { cancelled: true }));
  const before = await paymentAccounts(f.DB, 'rayne', time);
  const amounts = Object.fromEntries(before.rentalCharges.map(c => [c.rentalId, [c.discountCents, c.creditCents, c.amountCents]]));
  assert.deepEqual(amounts, { before:[0,0,6000], regular:[1500,0,4500], partial:[1500,2000,2500] });
  assert.equal(before.accounts[0].rentalBalanceCents, 13000);
  verifyRentalDeductions(before, rentals, new Date(time).toISOString());
  const wrong = structuredClone(before);
  wrong.rentalCharges.find(c => c.rentalId === 'regular').amountCents = 6000;
  assert.throws(() => verifyRentalDeductions(wrong, rentals, new Date(time).toISOString()), /incorrect payroll amount/);
  for (const r of rentals) put(f, calendarRecord(r));
  const synced = await paymentAccounts(f.DB, 'rayne', time);
  assert.deepEqual(synced.accounts, before.accounts);
  assert.deepEqual(synced.rentalCharges, before.rentalCharges);
  f.DB.sqlite.prepare('INSERT INTO payroll_rental_deductions(employee_id,rental_id,amount_cents) VALUES (?,?,?)').run('rayne','waived',100);
  const after = await paymentAccounts(f.DB, 'rayne', time);
  assert.equal(after.rentalCharges.find(c => c.rentalId === 'waived').needsReview, true);
  assert.equal(after.accounts[0].rentalBalanceCents, 13000);
});
