import type { Employee, PaymentReceipt, PayrollState, Rental, UnpricedAppointment } from "./dashboard-types";
import { appointmentCategory, customerPaymentState, paidEarnings } from "./dashboard-presentation";
import { appointmentCancelled } from "./appointment-lifecycle.mjs";
import { studioLocal } from "./team-schedule.mjs";

export type AuditBooking = Rental | UnpricedAppointment;
type ReceiptPart = { receipt: PaymentReceipt; cents: number; withheld: number };
export const allBookings = { person: "all", pay: "all", payment: "all", category: "all", from: "", to: "", query: "" };
export type AuditFilters = typeof allBookings;

// Keep the amount earned, amounts already covered and funds still owed separate.
// An offset (advance or personal rental) is not another cash payment.
export function appointmentAudit(rentals: AuditBooking[], employees: Employee[], payroll: PayrollState | undefined, now: number) {
  const names = new Map(employees.map(e => [e.id, e.name]));
  const key = (person: string, id: string) => JSON.stringify([person, id]);
  const receipts = new Map<string, ReceiptPart[]>();
  for (const receipt of payroll?.paymentReceipts ?? []) {
    for (const part of receipt.items ?? []) {
      if (part.kind !== "rental") continue;
      const id = key(receipt.employeeId, part.sourceId);
      const list = receipts.get(id) ?? [];
      list.push({ receipt, cents: part.outstandingCents, withheld: part.deductionCents ?? 0 });
      receipts.set(id, list);
    }
  }
  const earnings = new Map((payroll?.earnings ?? []).filter(e => e.kind === "rental").map(e => [key(e.employeeId, e.sourceId), e]));
  const paid = new Map((payroll?.rentalPayments ?? []).map(p => [key(p.employeeId, p.rentalId), p]));
  const charges = new Map((payroll?.rentalCharges ?? []).map(c => [key(c.employeeId, c.rentalId), c]));
  const seen = new Set<string>();
  return rentals.filter(r => {
    if (seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  }).map(r => {
    const day = studioLocal(r.end).slice(0,10);
    const cancelled = appointmentCancelled(r, [], now);
    const future = Date.parse(r.end) > now;
    const payment = cancelled ? "cancelled" : r.priceCents === null ? "unpriced"
      : r.stripePayment?.disputed ? "review" : r.teamRenterId ? "team-rental" : customerPaymentState(r);
    const category = r.priceCents === null ? { id:r.categoryId ?? "other", label:r.category ?? "Other" } : appointmentCategory(r);
    const splitPayment = payment === "review" && r.priceCents !== null && !r.fullyPaid && !cancelled && !future &&
      r.calendarPaidOnlineCents != null && r.calendarPaidOnlineCents >= r.priceCents && (r.paidOnlineCents ?? 0) < r.priceCents;
    const extras = /\s\+\s|\b(?:fee|add[- ]on|extra time)\b/i.test(r.title);
    const charge = r.teamRenterId ? charges.get(key(r.teamRenterId,r.id)) : undefined;
    const rateCents = charge ? Math.max(0,charge.priceCents - (charge.discountCents ?? 0)) : 0;
    // An online balance can include a certificate. Surface the overlap for
    // verification without changing the receipt or assuming cash was collected.
    const overlap = charge && charge.appliedCents > 0 && charge.paidOnlineCents > 0
      ? Math.min(charge.appliedCents, Math.max(0,charge.appliedCents + Math.min(rateCents,charge.paidOnlineCents) - rateCents)) : 0;
    const personal = r.teamRenterId ? { person:r.teamRenterId, name:names.get(r.teamRenterId) ?? r.teamRenterId,
      charge, overlap, review:!!(overlap || charge?.needsReview) } : undefined;
    const assigned = Array.from(new Set(r.assignedEmployeeIds)).filter(id => id !== r.teamRenterId);
    const lines = assigned.map(person => {
      const id = key(person,r.id);
      const pay = r.employeePayouts[person];
      const earning = earnings.get(id);
      const parts = receipts.get(id) ?? [];
      const missing = !pay || pay.compensationConfigured === false || r.priceCents === null;
      const rate = pay?.compensationLabel ?? (missing ? "Check rate" : "Saved pay");
      const amount = pay?.amountCents ?? 0;
      const booked = paidEarnings(pay);
      const advance = pay?.advanceAppliedCents ?? 0;
      const deduction = pay?.rentalDeductionCents ?? 0;
      const canEarn = !missing && !cancelled && !future && r.fullyPaid;
      // In synced accounts payroll is authoritative. Never elevate a quote into payable work.
      const mismatch = (r.priceCents !== null && !!r.stripePayment?.disputed) || (canEarn && payroll?.earnings !== undefined && !earning && amount > 0) ||
        (!!earning && (!canEarn || (earning.amountCents != null && earning.amountCents !== amount) ||
          earning.outstandingCents !== Math.max(0,amount-booked))) ||
        (paid.get(id)?.recordedPaidAmountCents ?? 0) > amount ||
        (!canEarn && booked > 0) || booked > amount || advance + deduction > amount;
      const earned = canEarn && !mismatch ? amount : 0;
      const owed = canEarn && !mismatch ? (earning?.outstandingCents ?? Math.max(0,amount-booked)) : 0;
      const covered = earned - owed;
      const waiting = !cancelled && !missing && !future && !r.fullyPaid && !mismatch ? amount : 0;
      const estimate = !cancelled && !missing && future && !mismatch ? amount : 0;
      const partial = covered > 0 && owed > 0;
      const state = cancelled ? "cancelled" : missing || mismatch ? "check" : future ? "upcoming" :
        !r.fullyPaid ? "waiting" : owed > 0 ? "owed" : "covered";
      return { person, name:names.get(person) ?? person, parts, amount, rate, advance, deduction, earned, owed, covered,
        estimate, waiting, state, partial, missing, mismatch, booked };
    });
    return { r, day, payment, category, lines, future, cancelled, splitPayment, personal, extras };
  }).sort((a,b)=>Date.parse(b.r.start)-Date.parse(a.r.start));
}

export type AuditRow = ReturnType<typeof appointmentAudit>[number];
export type PayLine = AuditRow["lines"][number];

export function filterAudit(rows: AuditRow[], filter: AuditFilters) {
  const q = filter.query.toLowerCase().trim();
  const selected: AuditRow[] = [];
  const totals = { earned:0, covered:0, owed:0, waiting:0, estimate:0, assignments:0, review:0 };
  for (const row of rows) {
    const { r, day } = row;
    if ((filter.from && day < filter.from) || (filter.to && day > filter.to) ||
      (filter.category !== "all" && row.category.id !== filter.category) ||
      (filter.payment !== "all" && filter.payment !== "acuity" && row.payment !== filter.payment)) continue;
    if (filter.payment === "acuity" && (r.priceCents === null || r.paymentSource !== "acuity" || row.cancelled)) continue;
    if (filter.pay === "extras" && !row.extras) continue;
    const allPay = filter.pay === "all" || filter.pay === "extras";
    const unassigned = !row.lines.length && !r.teamRenterId && !r.ownerAccepted;
    if (filter.person === "unassigned" && !unassigned) continue;
    const everyone = filter.person === "all" || filter.person === "unassigned";
    const matches = !q || [r.customer,r.title].some(value=>value.toLowerCase().includes(q));
    const lines = row.lines.filter(line => (everyone || line.person === filter.person) &&
      (matches || line.name.toLowerCase().includes(q)) &&
      (allPay || line.state === filter.pay || (filter.pay === "partial" && line.partial) ||
        (filter.pay === "check" && (line.mismatch || line.partial || row.splitPayment))));
    const personal = row.personal && (everyone || row.personal.person === filter.person) &&
      (matches || row.personal.name.toLowerCase().includes(q)) &&
      (allPay || (filter.pay === "check" && row.personal.review)) ? row.personal : undefined;
    const noStaff = !row.lines.length && !row.personal && everyone && matches &&
      (allPay || (filter.pay === "check" && r.priceCents === null));
    if (!lines.length && !personal && !noStaff) continue;
    selected.push({ ...row, lines, personal });
    if (personal?.review || (row.splitPayment && lines.length) || r.priceCents === null || lines.some(l=>l.partial||l.mismatch||l.state==="check")) totals.review++;
    for (const line of lines) {
      totals.earned+=line.earned;
      totals.covered+=line.covered;
      totals.owed+=line.owed;
      totals.waiting+=line.waiting;
      totals.estimate+=line.estimate;
      totals.assignments++;
    }
  }
  return { selected, totals };
}
