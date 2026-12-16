import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { calculateEmployeePayout, initializePayAdjustments, markEmployeeThrough } from "../scripts/lib/employee-pay.mjs";
import { buildDashboardPayloads } from "../scripts/lib/dashboard-data.mjs";

const config = JSON.parse(await readFile(new URL("../config/studio.config.json", import.meta.url), "utf8"));
const jordyn = config.employees.find(e => e.id === "jordyn");
const originalLedger = () => initializePayAdjustments(config, { employees: { jordyn: { paidThrough: "2026-09-26" } } });
const payout = (options = {}) => calculateEmployeePayout({ employee: jordyn, config, ledger: originalLedger(), priceCents: 5000,
  start: "2026-09-26T18:00:00-04:00", end: "2026-09-26T19:00:00-04:00", categoryId: "studio-rentals", fullyPaid: true,
  now: Date.parse("2026-10-14T06:00:00Z"), ...options });

test("Jordyn earns $20 on a $50 appointment from September 26 in Eastern time", () => {
  assert.equal(payout().amountCents, 2000);
  assert.equal(payout({ start: "2026-09-26T03:59:00Z", end: "2026-09-26T04:59:00Z" }).amountCents, 1500);
  assert.equal(payout({ start: "2026-09-26T04:00:00Z", end: "2026-09-26T05:00:00Z" }).amountCents, 2000);
  assert.equal(payout({ priceCents: 10000 }).amountCents, 4000);
  assert.equal(payout({ employee: config.employees.find(e => e.id === "akiva") }).amountCents, 1500);
});

test("the raise preserves $15 paid and leaves $5 owed until explicitly marked paid", () => {
  const ledger = originalLedger();
  const first = payout({ ledger });
  assert.equal(first.paidAmountCents, 1500);
  assert.equal(first.outstandingCents, 500);
  assert.equal(first.paid, false);
  initializePayAdjustments(config, ledger);
  assert.deepEqual(payout({ ledger }), first);
  markEmployeeThrough(ledger.employees.jordyn, "2026-09-25");
  assert.equal(payout({ ledger }).outstandingCents, 500);
  markEmployeeThrough(ledger.employees.jordyn, "2026-09-26");
  const settled = payout({ ledger });
  assert.equal(settled.paidAmountCents, 2000);
  assert.equal(settled.outstandingCents, 0);
  assert.equal(settled.paid, true);
});

test("unpaid and future appointments use the new rate without inventing payments", () => {
  assert.equal(payout({ ledger: { employees: {} } }).outstandingCents, 2000);
  assert.equal(payout({ fullyPaid: false }).paidAmountCents, 0);
  assert.equal(payout({ now: Date.parse("2026-09-25") }).paid, false);
  const future = payout({ start: "2026-11-01T18:00:00-05:00", end: "2026-11-01T19:00:00-05:00" });
  assert.equal(future.amountCents, 2000);
  assert.equal(future.paidAmountCents, 0);
});

test("Calendar and portal acceptance use the same rate and private employee view", () => {
  const configured = { ...config, employees: config.employees.map(e => ({ ...e, email: `${e.id}@example.invalid` })) };
  const event = { id: "fixture-rate-change", summary: "Client: Studio Rental", start: { dateTime: "2026-09-26T18:00:00-04:00" }, end: { dateTime: "2026-09-26T19:00:00-04:00" },
    description: "Price: $50.00\nPaid Online: $60.00", attendees: [{ email: "jordyn@example.invalid", responseStatus: "accepted" }] };
  const options = { calendarEvents: [event], config: configured, ledger: originalLedger(), overrides: {}, source: "google-calendar" };
  const calendar = buildDashboardPayloads(options);
  const portal = buildDashboardPayloads({ ...options, calendarEvents: [{ ...event, attendees: [] }], portalAssignments: [{ appointmentId: event.id, employeeId: "jordyn", start: event.start.dateTime, end: event.end.dateTime }] });
  assert.deepEqual(portal.jordyn.rentals[0].employeePayouts, calendar.jordyn.rentals[0].employeePayouts);
  assert.equal(portal.owner.rentals[0].employeePayouts.jordyn.amountCents, 2000);
  assert.equal(portal.owner.rentals[0].employeePayouts.jordyn.outstandingCents, 500);
  assert.deepEqual(Object.keys(portal.jordyn.rentals[0].employeePayouts), ["jordyn"]);
});

test("new hires never inherit the legacy 30% while their pay is unset", () => {
  const employee = config.employees.find(e => e.id === "dacari");
  const pending = payout({ employee: { ...employee, compensation: { type: "pending" } } });
  assert.equal(pending.amountCents, 0);
  assert.equal(pending.compensationConfigured, false);
  assert.equal(pending.paid, false);
  const hourly = { ...employee, compensation: { type: "hourly", hourlyCents: 1500 } };
  assert.equal(payout({ employee: hourly, end: "2026-09-26T19:30:00-04:00" }).amountCents, 2250);
  assert.equal(payout({ employee: hourly, categoryId: "studio-packages" }).compensationConfigured, false);
});

test("confirmed new-hire rentals pay by actual duration at fifteen dollars per hour", () => {
  for (const id of ["dacari", "sorayia", "amia", "terrill"]) {
    const employee = config.employees.find(person => person.id === id);
    assert.equal(payout({ employee }).amountCents, 1500);
    assert.equal(payout({ employee, end: "2026-09-26T19:30:00-04:00" }).amountCents, 2250);
    assert.equal(payout({ employee }).compensationConfigured, true);
  }
});

test("named Studio A and B rentals apply confirmed hourly pay to past and future accepted appointments", () => {
  const hires = config.employees.filter(person => ['dacari', 'sorayia', 'amia', 'terrill'].includes(person.id)).map(person => ({ ...person, email: `${person.id}@example.invalid` }));
  const titles = ['Studio A Rental', 'Studio B Rental', 'Quick Studio Rental (Studio A)', 'Studio A — Rental', 'Rental — Studio B'];
  const calendarEvents = titles.flatMap((title, index) => ['2026-10-20', '2099-10-20'].map(day => ({
    id: `${index}-${day}`, status: 'confirmed', summary: `Fixture: ${title}`,
    start: { dateTime: `${day}T10:00:00-04:00` }, end: { dateTime: `${day}T11:30:00-04:00` },
    description: 'Price: $75.00\nPaid Online: $75.00',
    attendees: hires.map(person => ({ email: person.email, responseStatus: 'accepted' })),
  })));
  const payloads = buildDashboardPayloads({ calendarEvents, config: { ...config, employees: hires }, ledger: { employees: { dacari: { paidThrough: '2026-10-21' } } }, overrides: {} });
  assert.equal(payloads.owner.rentals.length, 10);
  for (const rental of payloads.owner.rentals) {
    assert.equal(rental.categoryId, 'studio-rentals', rental.title);
    for (const person of hires) {
      const pay = rental.employeePayouts[person.id];
      assert.equal(pay.compensationConfigured, true, `${person.id}: ${rental.title}`);
      assert.equal(pay.amountCents, 2250);
    }
    assert.equal(rental.employeePayouts.dacari.paidAmountCents, rental.start.startsWith('2026') ? 2250 : 0, 'existing payment coverage is retained');
  }
});

test('a correction pays only the selected person and appointment and does not mark new pay as already paid', () => {
  const employeeId = 'sorayia';
  const correction = { compensation: { type: 'hourly', hourlyCents: 1500 }, createdAt: '2026-12-16T17:00:00.000Z', recordedPaidAmountCents: 0 };
  const configured = { ...config, employees: config.employees.map(person => ({
    ...person, email: `${person.id}@example.invalid`, ...(person.id === employeeId && { rentalPayCorrections: { shoot: correction } }),
  })) };
  const event = { id: 'shoot', summary: 'Client: Winter White — Christmas Photoshoot', start: { dateTime: '2026-12-01T16:00:00-05:00' },
    end: { dateTime: '2026-12-01T16:30:00-05:00' }, description: 'Price: $100.00\nPaid Online: $100.00',
    attendees: ['sorayia','terrill'].map(id => ({ email: `${id}@example.invalid`, responseStatus: 'accepted' })) };
  const record = {};
  markEmployeeThrough(record, '2026-12-05', '2026-12-06T12:00:00.000Z');
  const options = { calendarEvents: [event, { ...event, id: 'other' }], config: configured, ledger: { employees: { sorayia: record } }, overrides: {} };
  const result = buildDashboardPayloads(options);
  const corrected = result.owner.rentals.find(r => r.id === event.id);
  assert.equal(corrected.employeePayouts.sorayia.compensationConfigured, true);
  assert.equal(corrected.employeePayouts.sorayia.amountCents, 750);
  assert.equal(corrected.employeePayouts.sorayia.paidAmountCents, 0);
  assert.equal(corrected.employeePayouts.sorayia.outstandingCents, 750);
  assert.equal(corrected.employeePayouts.terrill.compensationConfigured, false);
  assert.equal(result.owner.rentals.find(r => r.id === 'other').employeePayouts.sorayia.compensationConfigured, false);
  assert.equal(result.sorayia.user.rentalPayCorrections, undefined);
  assert.equal(result.terrill.rentals[0].employeePayouts.sorayia, undefined);

  const employee = configured.employees.find(e => e.id === employeeId);
  const calculate = () => payout({ employee, ledger: options.ledger, rentalId: event.id, categoryId: corrected.categoryId,
    start: corrected.start, end: corrected.end, now: Date.parse('2026-12-17') });
  markEmployeeThrough(record, '2026-11-30', '2026-12-17T12:00:00.000Z');
  assert.equal(calculate().paidAmountCents, 0);
  markEmployeeThrough(record, '2026-12-01', '2026-12-17T13:00:00.000Z');
  assert.equal(calculate().paidAmountCents, 750);
  const portal = buildDashboardPayloads({ ...options, calendarEvents: [{ ...event, attendees: [] }],
    portalAssignments: [{ appointmentId: event.id, employeeId, start: corrected.start, end: corrected.end }] });
  assert.equal(portal.sorayia.rentals[0].employeePayouts.sorayia.amountCents, 750);
});
