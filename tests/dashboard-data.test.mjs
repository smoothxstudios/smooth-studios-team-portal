import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import test from "node:test";

import { categorizeAppointment } from "../lib/appointment-categories.mjs";

import {
  buildDashboardPayloads,
  calendarScheduleBookings,
  decryptPayload,
  encryptPayload,
  normalizeCalendarEvent,
  normalizeRulebook,
  parseCalendarDescription,
  parseMoneyToCents,
  reconcileStripePayments,
} from "../scripts/lib/dashboard-data.mjs";
import { normalizeStripeCharge, summarizeStripeSnapshot } from "../scripts/lib/stripe-data.mjs";

const config = {
  importStart: "2026-01-01T00:00:00-05:00",
  calendarName: "Smooth Studios",
  repository: "smoothxstudios/smooth-studios-team-portal",
  commissionRate: 0.3,
  owner: { name: "Smooth Studios" },
  employees: [
    { id: "akiva", name: "Akiva", email: "akiva@example.invalid", invitationEmails: ["akiva@example.invalid", "akiva.alias@example.invalid"], accent: "#e10000" },
    { id: "jordyn", name: "Jordyn", email: "jordyn@example.invalid", accent: "#202024" },
    { id: "rayne", name: "Rayne", email: "rayne@example.invalid", accent: "#b21f2d" },
  ],
};
const ledger = { employees: {} };

const event = {
  id: "calendar-event-1",
  status: "confirmed",
  summary: "Example Customer: Studio Rental (Smooth Studios)",
  start: { dateTime: "2026-08-28T18:00:00-04:00" },
  end: { dateTime: "2026-08-28T19:00:00-04:00" },
  description: `August 28, 2026 6:00pm EDT
Calendar: Smooth Studios
Name: Example Customer
Phone: +10000000000
Email: customer@example.invalid
Price: $50.00
Paid Online: $50.00

Studio Rental Form
============
What type of photoshoot are you doing?:

AcuityID=1761525698`,
  attendees: [
    { email: "akiva@example.invalid", responseStatus: "accepted" },
    { email: "jordyn@example.invalid", responseStatus: "declined" },
  ],
};

test("a staffing correction overrides a stale Calendar acceptance during dashboard and earnings sync", () => {
  const removed = { appointmentId: event.id, employeeId: 'akiva', start: event.start.dateTime, end: event.end.dateTime };
  const accepted = { ...removed, employeeId: 'rayne' };
  const input = { calendarEvents: [event], config, ledger, overrides: {}, portalAssignments: [accepted] };
  const corrected = buildDashboardPayloads({ ...input, portalRemovals: [removed] });
  assert.deepEqual(corrected.owner.rentals[0].assignedEmployeeIds, ['rayne']);
  assert.deepEqual(Object.keys(corrected.owner.rentals[0].employeePayouts), ['rayne']);
  assert.equal(corrected.akiva.rentals.length, 0);
  const moved = buildDashboardPayloads({ ...input, portalRemovals: [{ ...removed, end: removed.start }] });
  assert.ok(moved.owner.rentals[0].assignedEmployeeIds.includes('akiva'));
});

test("accepted portal rentals merge without duplicate commissions or cross-employee data", () => {
  const common = { calendarEvents: [event], config, ledger, overrides: { events: {} }, source: "google-calendar" };
  const portalAssignments = [
    { appointmentId: event.id, employeeId: "jordyn", start: event.start.dateTime, end: event.end.dateTime },
    { appointmentId: event.id, employeeId: "akiva", start: event.start.dateTime, end: event.end.dateTime },
    { appointmentId: event.id, employeeId: "owner", start: event.start.dateTime, end: event.end.dateTime },
    { appointmentId: event.id, employeeId: "rayne", start: "2026-08-29T18:00:00-04:00", end: event.end.dateTime },
    { appointmentId: "custom-task", employeeId: "rayne", start: event.start.dateTime, end: event.end.dateTime },
  ];
  const payloads = buildDashboardPayloads({ ...common, portalAssignments });
  assert.deepEqual(payloads.owner.rentals[0].assignedEmployeeIds, ["akiva", "jordyn"]);
  assert.equal(payloads.owner.rentals[0].employeePayouts.jordyn.amountCents, 1500);
  assert.equal(payloads.owner.rentals[0].employeePayouts.akiva.amountCents, 1500);
  assert.equal(payloads.jordyn.rentals.length, 1);
  assert.deepEqual(payloads.jordyn.rentals[0].assignedEmployeeIds, ["jordyn"]);
  assert.equal(payloads.jordyn.rentals[0].employeePayouts.akiva, undefined);
  assert.equal(payloads.rayne.rentals.length, 0);
});

test("portal acceptance preserves the fully-paid requirement before payroll can be paid", () => {
  const depositEvent = { ...event, description: event.description.replace("Paid Online: $50.00", "Paid Online: $25.00"), attendees: [] };
  const portalAssignments = [{ appointmentId: event.id, employeeId: "jordyn", start: event.start.dateTime, end: event.end.dateTime }];
  const payloads = buildDashboardPayloads({ calendarEvents: [depositEvent], config,
    ledger: { employees: { jordyn: { paidThrough: "2026-09-09" } } }, overrides: { events: {} }, source: "google-calendar", portalAssignments });
  assert.equal(payloads.owner.rentals[0].fullyPaid, false);
  assert.equal(payloads.owner.rentals[0].employeePayouts.jordyn.paid, false);
});

test("parses the exact Calendar description fields", () => {
  const parsed = parseCalendarDescription(event.description);
  assert.equal(parsed.name, "Example Customer");
  assert.equal(parsed.priceCents, 5000);
  assert.equal(parsed.paidOnlineCents, 5000);
  assert.equal(parsed.acuityId, "1761525698");
  assert.equal(parseMoneyToCents("$1,250.50"), 125050);
});

test("assigns only accepted employees and gives each the full 30 percent", () => {
  const normalized = normalizeCalendarEvent(event, config, ledger, {});
  assert.equal(normalized.categoryId, "studio-rentals");
  assert.equal(normalized.category, "Studio Rentals");
  assert.deepEqual(normalized.assignedEmployeeIds, ["akiva"]);
  assert.equal(normalized.employeePayouts.akiva.amountCents, 1500);
  assert.equal(normalized.employeePayouts.jordyn, undefined);

  const bothAccepted = {
    ...event,
    attendees: event.attendees.map((attendee) => ({ ...attendee, responseStatus: "accepted" })),
  };
  const shared = normalizeCalendarEvent(bothAccepted, config, ledger, {});
  assert.equal(shared.employeePayouts.akiva.amountCents, 1500);
  assert.equal(shared.employeePayouts.jordyn.amountCents, 1500);
});

test("categorizes Acuity packages while keeping studio rentals separate", () => {
  const cases = [
    ["Studio Rental + Additional Hour", "studio-rentals"],
    ["Quick Studio Rental", "studio-rentals"],
    ["Modeling Package", "studio-packages"],
    ["Single Picture", "studio-packages"],
    ["Quick Portrait Package", "studio-packages"],
    ["Beauty Headshot", "studio-packages"],
    ["Silver Portrait Package", "studio-packages"],
    ["Gold Portrait Package", "studio-packages"],
    ["Platinum Portrait Package", "studio-packages"],
    ["Quick Lifestyle Portrait Package", "outside"],
    ["Event Portrait Package", "outside"],
    ["Outside Portrait Package", "outside"],
    ["Group Portrait Package", "outside"],
    ["Half Day Portrait Package", "outside"],
    ["Full Day Portrait Package", "outside"],
    ["Composite Editing Package", "graduation"],
    ["Quick Graduation Package", "graduation"],
    ["Studio Graduation Package", "graduation"],
    ["Bronze Graduation Package", "graduation"],
    ["Silver Graduation Package", "graduation"],
    ["Gold Graduation Package", "graduation"],
    ["Graduation Hype Video", "graduation"],
    ["Campaign Photoshoot", "campaign"],
    ["Campaign Promo Video", "campaign"],
    ["Promo Video (In Studio)", "video"],
    ["Promo Video (Out Of Studio) + Additional Hour", "video"],
    ["Event Recap Package", "video"],
    ["Advanced Promo Video (Out Of Studio)", "video"],
    ["Run & Gun Music Video", "video"],
    ["Industry Music Video", "video"],
    ["Professional Digitals", "business"],
    ["Group Photoshoot", "business"],
    ["Product Photography (Full Catalog)", "business"],
    ["Product Photography (Half Catalog)", "business"],
    ["Venue Photography (Full Catalog)", "business"],
    ["Venue Photography (Half)", "business"],
    ["Professional Headshot", "business"],
    ["Corporate Headshots", "business"],
    ["Custom Consultation", "other"],
  ];

  for (const [title, expected] of cases) {
    assert.equal(categorizeAppointment(title).id, expected, title);
  }
});

test("assigns an employee through any accepted invitation email", () => {
  const aliasAccepted = {
    ...event,
    attendees: [{ email: "AKIVA.ALIAS@example.invalid", responseStatus: "accepted" }],
  };
  const normalized = normalizeCalendarEvent(aliasAccepted, config, ledger, {});
  assert.deepEqual(normalized.assignedEmployeeIds, ["akiva"]);
  assert.equal(normalized.employeePayouts.akiva.amountCents, 1500);
});

test("Calendar guest statuses use configured aliases and pending invitations never earn payroll", () => {
  const invitations = { ...event, attendees: [
    { email: " AKIVA.ALIAS@EXAMPLE.INVALID ", responseStatus: "needsAction" },
    { email: "jordyn@example.invalid", responseStatus: "tentative" },
    { email: "rayne@example.invalid", responseStatus: "declined" },
    { email: "customer@example.invalid", responseStatus: "accepted" },
  ] };
  const normalized = normalizeCalendarEvent(invitations, config, ledger, {});
  assert.deepEqual(normalized.calendarInvitations, [
    { employeeId: "akiva", status: "needsAction" }, { employeeId: "jordyn", status: "tentative" },
    { employeeId: "rayne", status: "declined" },
  ]);
  assert.deepEqual(normalized.assignedEmployeeIds, []);
  assert.deepEqual(normalized.employeePayouts, {});
  const accepted = normalizeCalendarEvent({ ...invitations, attendees: [
    ...invitations.attendees, { email: "akiva@example.invalid", responseStatus: "accepted" },
  ] }, config, ledger, {});
  assert.deepEqual(accepted.calendarInvitations.filter(i => i.employeeId === "akiva"), [{ employeeId: "akiva", status: "accepted" }]);
  const payloads = buildDashboardPayloads({ calendarEvents: [{ ...invitations, attendees: [
    { email: "akiva@example.invalid", responseStatus: "accepted" }, ...invitations.attendees,
  ] }], config, ledger, overrides: {}, source: "google-calendar" });
  assert.deepEqual(payloads.akiva.rentals[0].calendarInvitations, [{ employeeId: "akiva", status: "accepted" }]);
  assert.equal(payloads.jordyn.rentals.length, 0, "pending invitations are live schedule information, not earned rentals");
  assert.deepEqual(normalizeCalendarEvent({ ...event, attendees: [] }, config, ledger, {}).calendarInvitations, []);
});

test("treats deposits as partial and payments above price as paid with a tip", () => {
  const partial = { ...event, description: event.description.replace("Paid Online: $50.00", "Paid Online: $49.99") };
  const partialRental = normalizeCalendarEvent(partial, config, ledger, {});
  assert.equal(partialRental.fullyPaid, false);
  assert.equal(partialRental.tipCents, 0);

  const tipped = { ...event, id: "tipped-event", description: event.description.replace("Paid Online: $50.00", "Paid Online: $62.00") };
  const tippedRental = normalizeCalendarEvent(tipped, config, ledger, {});
  assert.equal(tippedRental.fullyPaid, true);
  assert.equal(tippedRental.tipCents, 1200);
  assert.equal(tippedRental.employeePayouts.akiva.amountCents, 1500);

  const overridden = normalizeCalendarEvent(partial, config, ledger, { "calendar-event-1": true });
  assert.equal(overridden.fullyPaid, true);
  assert.equal(overridden.paymentOverride, true);
});

test("uses a matched Stripe payment instead of a stale Calendar payment amount", () => {
  const stripeCharge = {
    id: "ch_stripe_tip",
    created: "2026-08-20T16:00:00.000Z",
    currency: "usd",
    capturedCents: 6200,
    refundedCents: 0,
    receivedCents: 6200,
    feeCents: 210,
    netCents: 5990,
    customerEmail: "customer@example.invalid",
    customerName: "Example Customer",
    description: "Acuity appointment 1761525698",
    metadata: {},
    searchText: "acuity appointment 1761525698 customer@example.invalid",
    disputed: false,
  };
  const reconciliation = reconcileStripePayments([event], [stripeCharge]);
  assert.equal(reconciliation.paymentsByEventId[event.id].receivedCents, 6200);
  assert.equal(reconciliation.paymentsByEventId[event.id].matchConfidence, "acuity-id");

  const normalized = normalizeCalendarEvent(
    { ...event, description: event.description.replace("Paid Online: $50.00", "Paid Online: $25.00") },
    config,
    ledger,
    {},
    reconciliation.paymentsByEventId[event.id],
  );
  assert.equal(normalized.paidOnlineCents, 6200);
  assert.equal(normalized.calendarPaidOnlineCents, 2500);
  assert.equal(normalized.paymentSource, "stripe");
  assert.equal(normalized.fullyPaid, true);
  assert.equal(normalized.tipCents, 1200);
});

test("leaves ambiguous Stripe payments unmatched", () => {
  const duplicate = {
    ...event,
    id: "calendar-event-2",
    start: { dateTime: "2026-08-29T18:00:00-04:00" },
    end: { dateTime: "2026-08-29T19:00:00-04:00" },
    description: event.description.replace("AcuityID=1761525698", "AcuityID=1761525700"),
  };
  const charge = {
    id: "ch_ambiguous",
    created: "2026-08-27T16:00:00.000Z",
    currency: "usd",
    capturedCents: 5000,
    refundedCents: 0,
    receivedCents: 5000,
    feeCents: 175,
    netCents: 4825,
    customerEmail: "customer@example.invalid",
    customerName: "Example Customer",
    description: null,
    metadata: {},
    searchText: "customer@example.invalid example customer",
    disputed: false,
  };
  const reconciliation = reconcileStripePayments([event, duplicate], [charge]);
  assert.equal(Object.keys(reconciliation.paymentsByEventId).length, 0);
  assert.equal(reconciliation.unmatchedPayments.length, 1);
  assert.equal(reconciliation.unmatchedPayments[0].matchKey, createHash("sha256").update("ch_ambiguous").digest("hex"));
});

test("uses an owner-confirmed Stripe payment match before automatic matching", () => {
  const charge = {
    id: "ch_manual_match",
    created: "2026-02-01T16:00:00.000Z",
    currency: "usd",
    capturedCents: 2500,
    refundedCents: 0,
    receivedCents: 2500,
    feeCents: 100,
    netCents: 2400,
    customerEmail: "payer-with-different-name@example.invalid",
    customerName: "Different Cardholder",
    description: "Invoice payment",
    metadata: {},
    searchText: "invoice payment different cardholder",
    disputed: false,
  };
  const reconciliation = reconcileStripePayments(
    [event],
    [charge],
    { version: 1, charges: {
      [createHash("sha256").update("ch_manual_match").digest("hex")]: createHash("sha256").update(event.id).digest("hex"),
    } },
  );
  assert.equal(reconciliation.unmatchedPayments.length, 0);
  assert.equal(reconciliation.paymentsByEventId[event.id].receivedCents, 2500);
  assert.equal(reconciliation.paymentsByEventId[event.id].matchConfidence, "manual");
});

test("normalizes Stripe refunds, fees, and bank payouts", () => {
  const charge = normalizeStripeCharge({
    id: "ch_normalized",
    status: "succeeded",
    paid: true,
    captured: true,
    amount: 10000,
    amount_captured: 10000,
    amount_refunded: 2500,
    created: 1787850000,
    currency: "usd",
    payment_intent: "pi_normalized",
    billing_details: { email: "client@example.invalid", name: "Client Name" },
    metadata: { AcuityID: "12345" },
  }, { id: "pi_normalized", description: "Acuity payment", metadata: {} }, { fee: 320 });
  assert.equal(charge.receivedCents, 7500);
  assert.equal(charge.feeCents, 320);
  assert.equal(charge.netCents, 7180);
  assert.match(charge.searchText, /12345/);

  const summary = summarizeStripeSnapshot({
    generatedAt: "2026-08-28T12:00:00.000Z",
    charges: [charge],
    payouts: [
      { id: "po_paid", amountCents: 7000, status: "paid", currency: "usd" },
      { id: "po_pending", amountCents: 500, status: "pending", currency: "usd" },
    ],
  }, new Set([charge.id]));
  assert.equal(summary.grossCents, 10000);
  assert.equal(summary.refundedCents, 2500);
  assert.equal(summary.netCents, 7180);
  assert.equal(summary.bankPayoutCents, 7000);
  assert.equal(summary.pendingPayoutCents, 500);
  assert.equal(summary.unmatchedPaymentCount, 0);
});

test("never marks commission paid before the appointment is complete", () => {
  const futureEvent = {
    ...event,
    id: "future-event",
    start: { dateTime: "2099-08-28T18:00:00-04:00" },
    end: { dateTime: "2099-08-28T19:00:00-04:00" },
  };
  const futureLedger = { employees: { akiva: { paidThrough: "2099-12-31" } } };
  const normalized = normalizeCalendarEvent(futureEvent, config, futureLedger, {});
  assert.equal(normalized.employeePayouts.akiva.paid, false);
});

test("employee payloads contain only their own accepted appointments and payout", () => {
  const payloads = buildDashboardPayloads({
    calendarEvents: [event],
    config,
    ledger,
    overrides: { events: {} },
    source: "google-calendar",
    ownerWorkflowToken: "github_pat_owner_workflow_token_for_test_only",
  });
  assert.equal(payloads.owner.rentals.length, 1);
  assert.equal(payloads.akiva.rentals.length, 1);
  assert.equal(payloads.jordyn.rentals.length, 0);
  assert.deepEqual(Object.keys(payloads.akiva.rentals[0].employeePayouts), ["akiva"]);
  assert.equal(payloads.owner.employees[0].invitationEmails, undefined);
  assert.equal(payloads.owner.workflowAccess.repository, "smoothxstudios/smooth-studios-team-portal");
  assert.equal(payloads.owner.workflowAccess.allowedLogin, "smoothxstudios");
  assert.equal(payloads.owner.workflowAccess.accessToken, "github_pat_owner_workflow_token_for_test_only");
  assert.equal(payloads.akiva.workflowAccess, undefined);
  assert.equal(payloads.jordyn.workflowAccess, undefined);
  assert.equal(payloads.rayne.workflowAccess, undefined);
});

test("shares the same Studio Guide with every encrypted dashboard", () => {
  const rulebook = {
    version: 1,
    updatedAt: "2026-09-09T12:00:00.000Z",
    entries: [{
      id: "guide-arrival",
      title: "What should happen before arrival?",
      category: "Before the rental",
      body: "Review the appointment details before the renter arrives.",
      tags: ["arrival", "calendar"],
    }],
  };
  const payloads = buildDashboardPayloads({
    calendarEvents: [event],
    config,
    ledger,
    overrides: { events: {} },
    source: "google-calendar",
    rulebook,
  });
  assert.deepEqual(payloads.owner.rulebook, normalizeRulebook(rulebook));
  assert.deepEqual(payloads.akiva.rulebook, normalizeRulebook(rulebook));
  assert.deepEqual(payloads.jordyn.rulebook, normalizeRulebook(rulebook));
  assert.deepEqual(payloads.rayne.rulebook, normalizeRulebook(rulebook));
});

test("normalizes imported Studio Guide fields and generates stable IDs", () => {
  const normalized = normalizeRulebook({ entries: [{
    title: "  Closing checklist  ",
    category: "",
    body: "  Reset the studio.  ",
    tags: ["cleanup", "Cleanup", "lights"],
  }] }, { updatedAt: "2026-09-09T12:00:00.000Z" });
  assert.match(normalized.entries[0].id, /^guide-/);
  assert.equal(normalized.entries[0].category, "General");
  assert.equal(normalized.entries[0].body, "Reset the studio.");
  assert.deepEqual(normalized.entries[0].tags, ["cleanup", "lights"]);
  assert.equal(normalized.updatedAt, "2026-09-09T12:00:00.000Z");
});

test("Stripe reconciliation details remain only in Smooth's encrypted payload", () => {
  const stripeSnapshot = {
    generatedAt: "2026-08-29T12:00:00.000Z",
    charges: [{
      id: "ch_owner_only",
      created: "2026-08-20T16:00:00.000Z",
      currency: "usd",
      capturedCents: 5000,
      refundedCents: 0,
      receivedCents: 5000,
      feeCents: 175,
      netCents: 4825,
      customerEmail: "customer@example.invalid",
      customerName: "Example Customer",
      description: "Acuity appointment 1761525698",
      metadata: {},
      searchText: "acuity appointment 1761525698 customer@example.invalid",
      disputed: false,
    }],
    payouts: [{ id: "po_owner_only", amountCents: 4825, status: "paid", currency: "usd" }],
  };
  const payloads = buildDashboardPayloads({
    calendarEvents: [event],
    config,
    ledger,
    overrides: { events: {} },
    source: "google-calendar",
    stripeSnapshot,
  });
  assert.equal(payloads.owner.integrations.stripe, true);
  assert.equal(payloads.owner.stripeSummary.grossCents, 5000);
  assert.equal(payloads.owner.stripeSummary.bankPayoutCents, 4825);
  assert.equal(payloads.owner.rentals[0].stripePayment.netCents, 4825);
  assert.equal(payloads.akiva.rentals[0].stripePayment, undefined);
  assert.equal(payloads.akiva.stripeSummary, undefined);
  assert.equal(payloads.akiva.unmatchedStripePayments, undefined);
});

test("AES-GCM envelope decrypts with the correct password", async () => {
  const original = { private: "dashboard payload", amount: 1500 };
  const envelope = encryptPayload(original, "correct horse battery studio");
  const passwordKey = await webcrypto.subtle.importKey("raw", new TextEncoder().encode("correct horse battery studio"), "PBKDF2", false, ["deriveKey"]);
  const key = await webcrypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: Buffer.from(envelope.salt, "base64"), iterations: envelope.iterations }, passwordKey, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const plaintext = await webcrypto.subtle.decrypt({ name: "AES-GCM", iv: Buffer.from(envelope.iv, "base64") }, key, Buffer.from(envelope.ciphertext, "base64"));
  assert.deepEqual(JSON.parse(new TextDecoder().decode(plaintext)), original);
  assert.deepEqual(decryptPayload(envelope, "correct horse battery studio"), original);
});

test("a certificate booking without a price survives schedule sync without inventing a financial record", () => {
  const certificate = { ...event, summary: "Example Customer: Studio A Rental (Smooth Studios)",
    description: "Calendar: Smooth Studios<br>Name: Example Customer<br>Certificate Code: SAMPLE_ONLY<br>Backdrop: White" };
  const privateEvent = { ...certificate, id: "personal", description: "Calendar: Smooth Studios\nName: Personal reminder" };
  const events = [certificate, privateEvent, { ...certificate, id: "cancelled", status: "cancelled" },
    { ...certificate, id: "all-day", start: { date: "2026-08-28" } }];
  const { owner } = buildDashboardPayloads({ calendarEvents: events, config, ledger: { employees: {} }, overrides: {} });
  assert.equal(owner.rentals.length, 0);
  const bookings = calendarScheduleBookings(events, owner.rentals, config);
  assert.equal(bookings.length, 1);
  const [booking] = bookings;
  assert.equal(booking.priceCents, null);
  assert.equal(booking.fullyPaid, undefined);
  assert.deepEqual(booking.assignedEmployeeIds, ["akiva"]);
  assert.match(booking.rentalDetails, /Backdrop:\nWhite/);
  assert.doesNotMatch(booking.rentalDetails, /SAMPLE_ONLY/);
  const priced = { ...certificate, description: certificate.description + "<br>Price: $0.00" };
  const updated = buildDashboardPayloads({ calendarEvents: [priced], config, ledger: { employees: {} }, overrides: {} });
  assert.deepEqual(calendarScheduleBookings([priced], updated.owner.rentals, config).map(r => [r.id, r.priceCents]), [[booking.id, 0]]);
});

test("a booking cancellation overrides full payment, manual confirmation, and every team acceptance", () => {
  for (const change of [
    { status: "cancelled" }, { status: "Canceled" }, { canceled: true }, { cancelled: true },
    { summary: "CANCELLED: " + event.summary }, { summary: event.summary + " (Canceled)" },
    { summary: "[Cancelled] " + event.summary }, { summary: event.summary + " - Cancelled" },
  ]) {
    const booking = { ...event, ...change };
    const payloads = buildDashboardPayloads({ calendarEvents: [booking], config, ledger,
      overrides: { events: { [event.id]: true } },
      portalAssignments: [{ appointmentId: event.id, start: event.start.dateTime, end: event.end.dateTime, employeeId: 'rayne' }] });
    assert.deepEqual(payloads.owner.rentals, []);
    assert.deepEqual(payloads.akiva.rentals, []);
    assert.deepEqual(payloads.rayne.rentals, []);
    assert.deepEqual(calendarScheduleBookings([booking], [], config), []);
  }
  const active = { ...event, description: event.description + "\nPrevious session was canceled." };
  assert.equal(normalizeCalendarEvent(active, config, ledger).fullyPaid, true);
});

test("a canceled deposit cannot fund an identical replacement booking, even after Calendar removes the original", () => {
  const old = { ...event, status: "cancelled" };
  const replacement = { ...event, id: "new", description: event.description.replace("1761525698", "1761525700").replace("Paid Online: $50.00","Paid Online: $0.00") };
  const deposit = { id: "ch_old", receivedCents: 5000, capturedCents: 5000, netCents: 5000, feeCents: 0, refundedCents: 0,
    created: "2026-08-27T16:00:00Z", customerEmail: "customer@example.invalid", searchText: "acuity appointment 1761525698" };
  for (const events of [[old, replacement], [replacement]]) {
    const result = reconcileStripePayments(events, [deposit]);
    assert.deepEqual(result.paymentsByEventId, {});
    assert.equal(result.unmatchedPayments.length, 1);
    assert.equal(reconcileStripePayments(events, [{...deposit, searchText:"acuity appointment 1761525700"}]).paymentsByEventId.new.receivedCents,5000);
  }
  assert.deepEqual(reconcileStripePayments([old,replacement], [{...deposit, searchText:"reference 1761525698"}]).paymentsByEventId, {});
});
