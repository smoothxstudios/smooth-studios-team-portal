import { rentalPayAt } from "../../lib/rental-pay-rates.mjs";
import { explicitlyCancelled, withAppointmentLifecycle } from "../../lib/appointment-lifecycle.mjs";
import { createCipheriv, createDecipheriv, createHash, pbkdf2Sync, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { calendarDescriptionText, photoshootDetails, rentalDetails } from "../../lib/rental-details.mjs";
import { bookingType } from "../../lib/booking-type.mjs";
import { categorizeAppointment } from "../../lib/appointment-categories.mjs";
import { summarizeStripeSnapshot } from "./stripe-data.mjs";
import { calculateEmployeePayout, initializePayAdjustments } from "./employee-pay.mjs";
import { MAX_GUIDELINES } from "../../lib/studio-guidelines.mjs";
import { organizeGuideline } from "../../lib/guideline-content.mjs";
import { studioRoom } from "../../lib/studio-calendar.mjs";
import { CALENDAR_INVITATION_STATUSES } from "../../lib/calendar-invitations.mjs";
import { personalRentalQuote } from "../../lib/personal-rentals.mjs";
import { rentalDeductionDateEligible, TEAM_RATE_START } from "../../lib/team-rental-policy.mjs";

const KDF_ITERATIONS = 310_000;
const RULEBOOK_LIMITS = {
  entries: MAX_GUIDELINES,
  title: 120,
  category: 50,
  body: 5_000,
  tags: 8,
  tag: 30,
};

function cleanRulebookText(value, limit) {
  return typeof value === "string"
    ? value.replace(/\r\n?/g, "\n").replace(/\u0000/g, "").trim().slice(0, limit)
    : "";
}

export function normalizeRulebook(input, { updatedAt } = {}) {
  const source = Array.isArray(input) ? { entries: input } : (input && typeof input === "object" ? input : {});
  const rawEntries = Array.isArray(source.entries) ? source.entries : [];
  if (rawEntries.length > RULEBOOK_LIMITS.entries) {
    throw new Error(`Studio guide supports up to ${RULEBOOK_LIMITS.entries} guidelines`);
  }

  const usedIds = new Set();
  const entries = rawEntries.map((entry, index) => {
    if (!entry || typeof entry !== "object") throw new Error(`Guideline ${index + 1} is invalid`);
    const title = cleanRulebookText(entry.title, RULEBOOK_LIMITS.title);
    const category = cleanRulebookText(entry.category, RULEBOOK_LIMITS.category) || "General";
    const body = cleanRulebookText(entry.body, RULEBOOK_LIMITS.body);
    if (!title || !body) throw new Error(`Guideline ${index + 1} needs a title and instructions`);

    let id = cleanRulebookText(entry.id, 80).replace(/[^a-zA-Z0-9_-]/g, "");
    if (!id || usedIds.has(id)) {
      id = `guide-${createHash("sha256").update(`${title}|${body}|${index}`).digest("hex").slice(0, 16)}`;
    }
    usedIds.add(id);

    const tags = [];
    const seenTags = new Set();
    for (const value of Array.isArray(entry.tags) ? entry.tags : []) {
      const tag = cleanRulebookText(value, RULEBOOK_LIMITS.tag);
      const key = tag.toLowerCase();
      if (!tag || seenTags.has(key)) continue;
      tags.push(tag);
      seenTags.add(key);
      if (tags.length === RULEBOOK_LIMITS.tags) break;
    }
    return organizeGuideline({ id, title, category, body, tags });
  });

  const sourceUpdatedAt = typeof source.updatedAt === "string" && Number.isFinite(Date.parse(source.updatedAt))
    ? new Date(source.updatedAt).toISOString()
    : null;
  return {
    version: 1,
    updatedAt: updatedAt === undefined ? sourceUpdatedAt : updatedAt,
    entries,
  };
}

export function parseMoneyToCents(value) {
  if (typeof value !== "string") return null;
  const normalized = value.replace(/[$,\s]/g, "");
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

export function parseCalendarDescription(description = "") {
  const fields = {};
  const plain = calendarDescriptionText(description);
  for (const line of plain.split(/\r?\n/)) {
    const match = line.match(/^\s*(Name|Phone|Email|Price|Paid Online|Calendar)\s*:\s*(.*?)\s*$/i);
    if (match) fields[match[1].toLowerCase().replace(/\s+/g, "")] = match[2];
  }
  const acuityMatch = plain.match(/\bAcuityID\s*=\s*([^\s]+)/i);
  if (acuityMatch) fields.acuityId = acuityMatch[1];
  return {
    calendar: fields.calendar ?? null,
    name: fields.name ?? null,
    phone: fields.phone ?? null,
    email: fields.email ?? null,
    priceCents: parseMoneyToCents(fields.price),
    paidOnlineCents: parseMoneyToCents(fields.paidonline),
    acuityId: fields.acuityId ?? null,
    hasCertificate: /^\s*Certificate Code:[^\S\r\n]*\S[^\r\n]*$/im.test(plain),
  };
}

function summaryCustomer(summary = "") {
  const colon = summary.indexOf(":");
  return colon > 0 ? summary.slice(0, colon).trim() : "Studio customer";
}

function summaryRentalType(summary = "") {
  const colon = summary.indexOf(":");
  const value = colon >= 0 ? summary.slice(colon + 1).trim() : summary.trim();
  return value.replace(/\s*\(Smooth Studios\)\s*$/i, "") || "Studio Rental";
}

function employeeInvitationEmails(employee) {
  const configured = Array.isArray(employee.invitationEmails) ? employee.invitationEmails : [employee.email];
  return configured.map((email) => email?.trim().toLowerCase()).filter(Boolean);
}

function dashboardEmployee(employee, config) {
  const compensation = rentalPayAt(employee, config, Date.now());
  return { id: employee.id, name: employee.name, email: employee.email, accent: employee.accent, compensation,
    ...(employee.onboarding ? { onboarding: true, accessReady: employee.accessReady === true } : {}) };
}

function normalizedEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function normalizedName(value) {
  return typeof value === "string" ? value.toLowerCase().replace(/[^a-z0-9]+/g, "").trim() : "";
}

function privateIdFingerprint(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

function addStripeMatch(assignments, eventId, charge, confidence) {
  const existing = assignments.get(eventId) ?? [];
  existing.push({ charge, confidence });
  assignments.set(eventId, existing);
}

function assignedStripeTotal(assignments, eventId) {
  return (assignments.get(eventId) ?? []).reduce((sum, match) => sum + match.charge.receivedCents, 0);
}

function stripeCandidateScore(candidate, charge, assignments) {
  if (charge.receivedCents <= 0) return Number.NEGATIVE_INFINITY;
  const created = new Date(charge.created).getTime();
  const start = new Date(candidate.start).getTime();
  const end = new Date(candidate.end).getTime();
  const earliest = start - 370 * 86400000;
  const latest = end + 370 * 86400000;
  if (!Number.isFinite(created) || created < earliest || created > latest) return Number.NEGATIVE_INFINITY;

  const chargeEmail = normalizedEmail(charge.customerEmail);
  const chargeName = normalizedName(charge.customerName);
  const eventEmail = normalizedEmail(candidate.parsed.email);
  const eventName = normalizedName(candidate.parsed.name ?? candidate.customer);
  const emailMatch = Boolean(eventEmail && chargeEmail && eventEmail === chargeEmail);
  const nameMatch = Boolean(eventName && chargeName && eventName === chargeName);
  const nameInStripeText = Boolean(eventName && normalizedName(charge.searchText).includes(eventName));
  if (!emailMatch && !nameMatch && !nameInStripeText) return Number.NEGATIVE_INFINITY;

  let score = emailMatch ? 120 : 0;
  if (nameMatch) score += 70;
  else if (nameInStripeText) score += 28;

  const alreadyReceived = assignedStripeTotal(assignments, candidate.id);
  const remaining = Math.max(candidate.parsed.priceCents - alreadyReceived, 0);
  if (charge.receivedCents === remaining && remaining > 0) score += 58;
  else if (charge.receivedCents === candidate.parsed.priceCents) score += 45;
  else if (charge.receivedCents < candidate.parsed.priceCents) score += 22;
  else score += 14;

  const distanceDays = created <= start
    ? (start - created) / 86400000
    : (created - end) / 86400000;
  if (distanceDays <= 7) score += 36;
  else if (distanceDays <= 45) score += 27;
  else if (distanceDays <= 180) score += 16;
  else score += 5;

  return score;
}

export function reconcileStripePayments(calendarEvents, stripeCharges = [], manualStripeMatches = {}) {
  const candidates = calendarEvents
    .filter((event) => event?.start?.dateTime && !explicitlyCancelled(event) && event.end?.dateTime)
    .map((event) => {
      const parsed = parseCalendarDescription(event.description);
      if (parsed.priceCents === null) return null;
      return {
        id: event.id,
        start: event.start.dateTime,
        end: event.end.dateTime,
        customer: parsed.name ?? summaryCustomer(event.summary),
        parsed,
      };
    })
    .filter(Boolean);
  const assignments = new Map();
  const matchedChargeIds = new Set();
  const candidatesById = new Map(candidates.map((candidate) => [privateIdFingerprint(candidate.id), candidate]));
  const configuredMatches = manualStripeMatches?.charges ?? manualStripeMatches ?? {};
  // A repeated Acuity reference is not evidence for both events. Zero-net
  // refunds never enter the positive charge matcher, but must still prevent a
  // stale Acuity total from topping up a remaining Stripe deposit.
  const byAcuityId = new Map();
  for (const candidate of candidates) {
    const ref = candidate.parsed.acuityId;
    if (!ref) continue;
    const ids = byAcuityId.get(ref) ?? new Set();
    ids.add(candidate.id);
    byAcuityId.set(ref, ids);
  }
  // Keep a retained deposit on a canceled booking out of the customer-name
  // fallback, even when a replacement has the same price, contact and time.
  const cancelledRefs = new Set();
  for (const event of calendarEvents) {
    if (!event || !explicitlyCancelled(event)) continue;
    const ref = parseCalendarDescription(event.description).acuityId;
    if (ref && !byAcuityId.has(ref)) cancelledRefs.add(ref.toLowerCase());
  }
  const blockedAcuityTotals = new Set();
  const reversedEventIds = new Set();
  const fullyRefunded = new Map();
  for (const ids of byAcuityId.values()) {
    if (ids.size > 1) for (const id of ids) blockedAcuityTotals.add(id);
  }
  for (const charge of stripeCharges) {
    if (!charge?.id || !(charge.refundedCents > 0 || charge.disputed)) continue;
    const manual = candidatesById.get(configuredMatches[privateIdFingerprint(charge.id)]);
    const linked = new Set();
    if (manual) linked.add(manual.id);
    for (const [ref, ids] of byAcuityId) {
      if (charge.searchText?.includes(ref.toLowerCase())) {
        for (const id of ids) linked.add(id);
      }
    }
    for (const id of linked) reversedEventIds.add(id);
    // A zero-net charge is excluded from the matcher's positive receipts.
    // Keep its refund evidence only when it identifies one booking.
    if (linked.size === 1 && charge.receivedCents === 0 && !charge.disputed &&
        charge.capturedCents === charge.refundedCents && charge.refundedCents > 0) {
      const [id] = linked;
      fullyRefunded.set(id, (fullyRefunded.get(id) ?? 0) + charge.refundedCents);
    }
  }
  for (const id of reversedEventIds) blockedAcuityTotals.add(id);
  const charges = stripeCharges
    .filter((charge) => charge?.id && charge.receivedCents > 0)
    .sort((a, b) => new Date(a.created).getTime() - new Date(b.created).getTime());

  for (const charge of charges) {
    const eventKey = configuredMatches[privateIdFingerprint(charge.id)];
    const candidate = typeof eventKey === "string" ? candidatesById.get(eventKey) : null;
    if (!candidate) continue;
    addStripeMatch(assignments, candidate.id, charge, "manual");
    matchedChargeIds.add(charge.id);
  }

  for (const charge of charges) {
    if (matchedChargeIds.has(charge.id)) continue;
    const exactCandidates = candidates.filter((candidate) =>
      candidate.parsed.acuityId && charge.searchText.includes(candidate.parsed.acuityId.toLowerCase()),
    );
    if (exactCandidates.length === 1) {
      addStripeMatch(assignments, exactCandidates[0].id, charge, "acuity-id");
      matchedChargeIds.add(charge.id);
    }
  }

  for (const charge of charges) {
    if (matchedChargeIds.has(charge.id)) continue;
    // Calendar can omit deleted events entirely. A labeled Acuity reference
    // with no unique live match, or an orphaned manual link, needs review.
    if (configuredMatches[privateIdFingerprint(charge.id)] ||
        /\bacuity[\s_-]*(?:appointment[\s_-]*)?(?:id\b\s*)?[:=#-]?\s*\d{5,}\b/i.test(charge.searchText) ||
        [...cancelledRefs].some(ref => charge.searchText.includes(ref))) continue;
    const scored = candidates
      .map((candidate) => ({ candidate, score: stripeCandidateScore(candidate, charge, assignments) }))
      .filter((item) => Number.isFinite(item.score))
      .sort((a, b) => b.score - a.score);
    const first = scored[0];
    const second = scored[1];
    if (!first || first.score < 145 || (second && first.score - second.score < 25)) continue;
    addStripeMatch(assignments, first.candidate.id, charge, "high");
    matchedChargeIds.add(charge.id);
  }

  const paymentsByEventId = Object.fromEntries(
    [...assignments.entries()].map(([eventId, matches]) => [
      eventId,
      {
        receivedCents: matches.reduce((sum, match) => sum + match.charge.receivedCents, 0),
        grossCents: matches.reduce((sum, match) => sum + match.charge.capturedCents, 0),
        refundedCents: matches.reduce((sum, match) => sum + match.charge.refundedCents, 0),
        feeCents: matches.reduce((sum, match) => sum + match.charge.feeCents, 0),
        netCents: matches.reduce((sum, match) => sum + match.charge.netCents, 0),
        paymentCount: matches.length,
        matchConfidence: matches.some((match) => match.confidence === "manual")
          ? "manual"
          : matches.every((match) => match.confidence === "acuity-id")
            ? "acuity-id"
            : "high",
        disputed: matches.some((match) => match.charge.disputed),
      },
    ]),
  );
  const unmatchedPayments = charges
    .filter((charge) => !matchedChargeIds.has(charge.id))
    .sort((a, b) => new Date(b.created).getTime() - new Date(a.created).getTime())
    .map((charge) => ({
      matchKey: privateIdFingerprint(charge.id),
      reference: charge.id.slice(-8),
      created: charge.created,
      amountCents: charge.receivedCents,
      refundedCents: charge.refundedCents,
      customerName: charge.customerName,
      customerEmail: charge.customerEmail,
      description: charge.description,
      disputed: charge.disputed,
    }));

  return { paymentsByEventId, matchedChargeIds, unmatchedPayments, blockedAcuityTotals, reversedEventIds, fullyRefunded };
}

// An Acuity checkout price can be zero or omitted. Restore the rate saved
// by the owner only for a single confirmed, email-matched personal request.
// Never infer payroll authorization from a certificate, display name or crew.
function rentalProduct(title, start, end, room) {
  const minutes = (Date.parse(end) - Date.parse(start)) / 60000;
  const product = minutes === 30 ? 'Quick Studio Rental (Studio ' + room + ')' :
    'Studio ' + room + ' Rental' + (minutes > 60 ? ' + Add Time' : '');
  if (title === product || title === product + ' (Studio ' + room + ')') return personalRentalQuote(minutes);
  return null;
}

export function matchPersonalRentals(events, config, requests) {
  const matches = new Map();
  if (!requests.length) return matches;
  const candidates = new Map();
  for (const event of events) {
    if (!event?.id || explicitlyCancelled(event) || (event.status && event.status !== 'confirmed')) continue;
    const start = event.start?.dateTime, end = event.end?.dateTime;
    const title = summaryRentalType(event.summary);
    if (!rentalProduct(title, start, end, 'A')) continue;
    const parsed = parseCalendarDescription(event.description);
    const details = calendarDescriptionText(event.description);
    if (!parsed.email || !parsed.name || !parsed.calendar || !/^\d+$/.test(parsed.acuityId ?? '') ||
        (details.match(/^\s*Email\s*:/gim) ?? []).length !== 1 || (details.match(/\bAcuityID\s*=/gi) ?? []).length !== 1 ||
        studioRoom(title, parsed.calendar + ' ' + (event.location ?? '')) !== 'A') continue;
    const people = config.employees.filter(e => employeeInvitationEmails(e).includes(normalizedEmail(parsed.email)));
    if (people.length !== 1) continue;
    const key = JSON.stringify([people[0].id, Date.parse(start), Date.parse(end)]);
    const list = candidates.get(key) ?? [];
    list.push({ id: event.id, parsed });
    candidates.set(key, list);
  }
  for (const q of requests) {
    const list = candidates.get(JSON.stringify([q.employeeId, Date.parse(q.start), Date.parse(q.end)]));
    if (list?.length !== 1 || !Number.isSafeInteger(q.priceCents) || q.priceCents <= 0) continue;
    const { id, parsed } = list[0];
    if ((q.appointmentId && q.appointmentId !== id) || parsed.hasCertificate ||
        (parsed.priceCents !== null && parsed.priceCents !== 0 && parsed.priceCents !== q.priceCents)) continue;
    if (matches.has(id)) throw new Error("Multiple personal rental approvals match one booking. Review the schedule.");
    matches.set(id, q);
  }
  return matches;
}

// Acuity exports the *net* price on older individual employee coupons.
// Restore a known list price only for the corresponding exact discount.
// A gift certificate, deposit or unrelated service cannot trigger this.
function employeeCouponPrice(event, parsed, renter, title, start, end) {
  if (!renter || !parsed.hasCertificate || !/^\d+$/.test(parsed.acuityId ?? '') ||
      !rentalDeductionDateEligible(start, TEAM_RATE_START)) return null;
  const codes = [...calendarDescriptionText(event.description).matchAll(/^\s*Certificate Code:[ \t]*(\S+)[ \t]*$/gim)];
  if (codes.length !== 1 || codes[0][1].toLowerCase() !== renter.name.trim().toLowerCase()) return null;
  const room = studioRoom(title, parsed.calendar ?? '');
  if (!['A','B'].includes(room)) return null;
  const quote = rentalProduct(title, start, end, room);
  return quote && parsed.priceCents === quote.deductionCents ? quote.priceCents : null;
}

function calendarBooking(event, config, portalRemovals = []) {
  if (!event || explicitlyCancelled(event)) return null;
  const start = event.start?.dateTime;
  const end = event.end?.dateTime;
  if (!(Date.parse(end) > Date.parse(start)) || Date.parse(end) < Date.parse(config.importStart)) return null;
  const parsed = parseCalendarDescription(event.description);
  if (parsed.priceCents === null && !(parsed.name && parsed.calendar && (parsed.acuityId || parsed.hasCertificate))) return null;

  const removedIds = new Set(portalRemovals.filter(a => a.appointmentId === event.id &&
    Date.parse(a.start) === Date.parse(start) && Date.parse(a.end) === Date.parse(end)).map(a => a.employeeId));
  const calendarInvitations = config.employees.filter(employee => !removedIds.has(employee.id)).flatMap(employee => {
    const emails = new Set(employeeInvitationEmails(employee));
    const responses = (event.attendees ?? []).filter(guest => emails.has(guest.email?.trim().toLowerCase()))
      .map(guest => guest.responseStatus ?? "needsAction");
    // Aliases belong to one person. An accepted invitation takes precedence.
    const status = CALENDAR_INVITATION_STATUSES.find(value => responses.includes(value));
    return status ? [{ employeeId: employee.id, status }] : [];
  });
  const acceptedIds = new Set(calendarInvitations.filter(invitation => invitation.status === "accepted").map(invitation => invitation.employeeId));
  const assignedEmployees = config.employees.filter(employee => acceptedIds.has(employee.id));
  const title = summaryRentalType(event.summary);
  const category = categorizeAppointment(title);
  const customer = parsed.name ?? summaryCustomer(event.summary);
  const emailMatches = config.employees.filter(employee => parsed.email && employeeInvitationEmails(employee).includes(normalizedEmail(parsed.email)));
  // A unique exact booking name also identifies team rentals made with another email.
  // Never match a name mentioned in the notes, an assigned worker, or a partial name.
  const nameKey = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  const renterMatches = emailMatches.length ? emailMatches : rentalDeductionDateEligible(start)
    ? config.employees.filter(employee => nameKey(customer) && nameKey(customer) === nameKey(employee.name)) : [];
  // Limit the current policy to studio rental products. Other services can
  // carry a room suffix, for example "Podcast Room Rental (Studio A)".
  const studioRental = rentalDeductionDateEligible(start, TEAM_RATE_START)
    ? /^(?:quick )?studio(?: [ab])? rental(?: \(studio [ab]\))?(?: \+ add time)*(?: \(studio [ab]\))?$/i.test(title)
    : /studio.*rental|rental.*studio/i.test(title);
  const teamRenterId = studioRental && renterMatches.length === 1 ? renterMatches[0].id : undefined;
  const quote = config.personalRentalQuotes?.get(event.id);
  const personalRental = quote && quote.employeeId === teamRenterId && emailMatches.length === 1 ? quote : null;
  const priceCents = personalRental?.priceCents ??
    employeeCouponPrice(event, parsed, teamRenterId && emailMatches.length === 1 ? emailMatches[0] : null, title, start, end) ??
    parsed.priceCents;
  // One owner-approved exception. Scope it to the stable Calendar booking AND
  // roster identity so an import cannot undo it or waive somebody else's rent.
  const rentalDeductionWaived = teamRenterId &&
    privateIdFingerprint(teamRenterId + "/" + event.id) === "798254e7a16ca2e570d153604afd0200f66a47cc69e6b8f3bc5fa8486aac9644";
  const ownerAccepted = (event.attendees ?? []).some(guest => guest.responseStatus === 'accepted' && (guest.organizer === true || (config.owner?.email && normalizedEmail(guest.email) === normalizedEmail(config.owner?.email))));
  return {
    id: event.id,
    ...(teamRenterId ? { teamRenterId } : {}),
    ...(rentalDeductionWaived ? { rentalDeductionWaived: true } : {}),
    ...(ownerAccepted ? { ownerAccepted: true } : {}),
    title,
    studioRoom: studioRoom(title, [parsed.calendar, event.location].filter(Boolean).join(" ")),
    categoryId: category.id,
    category: category.label,
    rentalDetails: bookingType({ title, categoryId: category.id }).id === "photoshoot"
      ? photoshootDetails(event.description)
      : /\bstudio\b.*\brental\b|\brental\b.*\bstudio\b/i.test(title) ? rentalDetails(event.description) : "",
    customer,
    start,
    end,
    ...(personalRental ? { personalRentalId: personalRental.id } : {}),
    priceCents,
    paidOnlineCents: parsed.paidOnlineCents,
    assignedEmployeeIds: assignedEmployees.map(employee => employee.id),
    calendarInvitations,
  };
}

// Finance imports require a quoted price. The live schedule also includes
// identifiable Acuity bookings for which Calendar omitted that field.
export function calendarScheduleBookings(calendarEvents, pricedRentals, config, portalRemovals = []) {
  const appointments = new Map(pricedRentals.map(rental => [rental.id, rental]));
  for (const event of calendarEvents) {
    if (!event || appointments.has(event.id)) continue;
    const booking = calendarBooking(event, config, portalRemovals);
    if (booking && booking.priceCents === null) appointments.set(booking.id, booking);
  }
  return [...appointments.values()];
}

// Acuity's “Paid Online” field is a cumulative booking total, including
// manually recorded payments. It already includes the Stripe deposit.
// Accept only an exact price match from a single unambiguous Acuity record.
// A higher Stripe amount can still contain a tip and is left alone.
function acuityConfirmsBalance(event, booking, stripePayment) {
  if (!stripePayment || stripePayment.disputed || stripePayment.refundedCents > 0 ||
      !(stripePayment.receivedCents > 0 && stripePayment.receivedCents < booking.priceCents) ||
      booking.paidOnlineCents !== booking.priceCents || booking.teamRenterId ||
      (event.status && event.status !== "confirmed")) return false;
  const details = calendarDescriptionText(event.description);
  const parsed = parseCalendarDescription(event.description);
  if (!parsed.name || !parsed.calendar || !/^\d+$/.test(parsed.acuityId ?? "") || parsed.hasCertificate) return false;
  return (details.match(/^\s*Paid Online\s*:/gim) ?? []).length === 1 &&
    (details.match(/^\s*Price\s*:/gim) ?? []).length === 1 &&
    (details.match(/\bAcuityID\s*=/gi) ?? []).length === 1;
}

export function normalizeCalendarEvent(event, config, ledger, paymentOverrides = {}, stripePayment = null, portalRemovals = [], blockAcuityTotal = false) {
  const booking = calendarBooking(event, config, portalRemovals);
  if (!booking || booking.priceCents === null) return null;
  const override = paymentOverrides[event.id];
  const useAcuity = !blockAcuityTotal && typeof override !== "boolean" &&
    acuityConfirmsBalance(event, booking, stripePayment);
  // No positive Stripe charge survives a full refund. Do not fall back to
  // the unverified Calendar amount on a duplicate or a reversed payment.
  const holdCalendar = blockAcuityTotal && !stripePayment && typeof override !== "boolean" && !booking.teamRenterId;
  const recordedPaymentCents = holdCalendar ? null : useAcuity ? booking.paidOnlineCents
    : stripePayment?.receivedCents ?? booking.paidOnlineCents;
  const paidAtLeastPrice = recordedPaymentCents !== null && recordedPaymentCents >= booking.priceCents;
  const fullyPaid = typeof override === "boolean" ? override : paidAtLeastPrice && !stripePayment?.disputed;
  const tipCents = recordedPaymentCents === null ? 0 : Math.max(recordedPaymentCents - booking.priceCents, 0);
  const paymentSource = typeof override === "boolean" ? "manual"
    : useAcuity ? "acuity"
    : stripePayment ? "stripe"
    : recordedPaymentCents !== null ? "calendar" : "none";

  const employeePayouts = Object.fromEntries(
    config.employees.filter(employee => booking.assignedEmployeeIds.includes(employee.id) && employee.id !== booking.teamRenterId).map(employee => [
      employee.id,
      calculateEmployeePayout({ employee, config, ledger, rentalId: booking.id, start: booking.start, end: booking.end,
        priceCents: booking.priceCents, categoryId: booking.categoryId, fullyPaid }),
    ]),
  );
  return {
    ...booking,
    stripeMatchKey: privateIdFingerprint(event.id),
    paidOnlineCents: recordedPaymentCents,
    calendarPaidOnlineCents: booking.paidOnlineCents,
    tipCents,
    fullyPaid,
    paymentSource,
    ...(stripePayment ? { stripePayment } : {}),
    ...(holdCalendar || (stripePayment?.disputed && !fullyPaid) ? { paymentNeedsReview: true } : {}),
    ...(typeof override === 'boolean' ? { paymentOverride: override } : {}),
    employeePayouts,
  };
}

export function buildDashboardPayloads({ calendarEvents, config, ledger, overrides, stripeMatches = {}, source, ownerWorkflowToken, stripeSnapshot = null, rulebook, portalAssignments = [], portalRemovals = [] }) {
  initializePayAdjustments(config, ledger);
  const reconciliation = reconcileStripePayments(calendarEvents, stripeSnapshot?.charges ?? [], stripeMatches);
  const rentals = calendarEvents
    .map((event) => normalizeCalendarEvent(
      event,
      config,
      ledger,
      overrides.events ?? {},
      reconciliation.paymentsByEventId[event.id] ?? null,
      portalRemovals,
      reconciliation.blockedAcuityTotals.has(event.id),
    ))
    .filter(Boolean)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
  for (const rental of rentals) {
    if (!rental.fullyPaid && rental.paymentOverride === undefined && !rental.teamRenterId &&
        rental.calendarPaidOnlineCents === rental.priceCents && rental.priceCents > 0) {
      const stripe = rental.stripePayment;
      const refunds = (stripe?.refundedCents ?? 0) + (reconciliation.fullyRefunded.get(rental.id) ?? 0);
      if (stripe?.disputed) rental.acuityReview = "dispute";
      else if (refunds > 0 && (stripe?.receivedCents ?? 0) + refunds === rental.priceCents) {
        rental.acuityReview = "refund";
        rental.acuityRefundCents = refunds;
      } else if (reconciliation.reversedEventIds.has(rental.id) || stripe?.refundedCents > 0) {
        rental.acuityReview = "reversal";
      } else if (reconciliation.blockedAcuityTotals.has(rental.id)) rental.acuityReview = "duplicate";
      else rental.acuityReview = "verify";
    }
    for (const assignment of portalAssignments) {
      // Server export contains accepted offers only. The Calendar, never a
      // custom task or a client-supplied price, remains the payroll authority.
      if (assignment.appointmentId !== rental.id ||
          Date.parse(assignment.start) !== Date.parse(rental.start) || Date.parse(assignment.end) !== Date.parse(rental.end) ||
          !config.employees.some(employee => employee.id === assignment.employeeId) ||
          rental.assignedEmployeeIds.includes(assignment.employeeId) || rental.teamRenterId === assignment.employeeId) continue;
      const id = assignment.employeeId;
      rental.assignedEmployeeIds.push(id);
      rental.employeePayouts[id] = calculateEmployeePayout({ employee: config.employees.find(employee => employee.id === id), config, ledger,
        rentalId: rental.id, start: rental.start, end: rental.end, priceCents: rental.priceCents, categoryId: rental.categoryId, fullyPaid: rental.fullyPaid });
    }
  }
  for (const rental of rentals) Object.assign(rental, withAppointmentLifecycle(rental));
  const generatedAt = new Date().toISOString();
  const common = {
    version: 1,
    source,
    generatedAt,
    calendarName: config.calendarName,
    integrations: { calendar: true, stripe: Boolean(stripeSnapshot) },
    rulebook: normalizeRulebook(rulebook),
  };
  const dashboardEmployees = config.employees.map(employee => dashboardEmployee(employee, config));

  // Include unpriced Acuity appointments for owner review only. Do not add
  // fictitious zero-dollar rows to the finance, commission or payroll feeds.
  const unpricedAppointments = calendarScheduleBookings(calendarEvents, rentals, config, portalRemovals).flatMap(booking => {
    if (booking.priceCents !== null) return [];
    const assigned = new Set(booking.assignedEmployeeIds);
    for (const a of portalAssignments) {
      if (a.appointmentId === booking.id && Date.parse(a.start) === Date.parse(booking.start) &&
        Date.parse(a.end) === Date.parse(booking.end) && a.employeeId !== booking.teamRenterId &&
        config.employees.some(e => e.id === a.employeeId)) assigned.add(a.employeeId);
    }
    const { id, title, customer, start, end, category, categoryId, ownerAccepted, teamRenterId } = booking;
    return [withAppointmentLifecycle({ id, title, customer, start, end, category, categoryId, ownerAccepted, teamRenterId,
      assignedEmployeeIds: [...assigned], priceCents: null, fullyPaid: false, employeePayouts: {} })];
  });

  const owner = {
    ...common,
    ...(unpricedAppointments.length ? { unpricedAppointments } : {}),
    role: "owner",
    user: { id: "owner", name: config.owner.name, accent: "#e10000" },
    employees: dashboardEmployees,
    rentals,
    ...(stripeSnapshot ? {
      stripeSummary: summarizeStripeSnapshot(stripeSnapshot, reconciliation.matchedChargeIds),
      unmatchedStripePayments: reconciliation.unmatchedPayments,
    } : {}),
    ...(ownerWorkflowToken ? {
      workflowAccess: {
        provider: "github",
        repository: config.repository,
        allowedLogin: config.repository.split("/")[0],
        accessToken: ownerWorkflowToken,
      },
    } : {}),
  };
  const employeePayloads = Object.fromEntries(
    config.employees.map((employee) => {
      const visibleEmployee = dashboardEmployee(employee, config);
      const filteredRentals = rentals
        .filter((rental) => rental.assignedEmployeeIds.includes(employee.id) || rental.teamRenterId === employee.id)
        .map((rental) => {
          const employeeRental = { ...rental };
          delete employeeRental.acuityReview;
          delete employeeRental.acuityRefundCents;
          delete employeeRental.stripePayment;
          delete employeeRental.stripeMatchKey;
          delete employeeRental.calendarPaidOnlineCents;
          return {
            ...employeeRental,
            assignedEmployeeIds: [employee.id],
            calendarInvitations: rental.calendarInvitations.filter(invitation => invitation.employeeId === employee.id),
            employeePayouts: rental.employeePayouts[employee.id] ? { [employee.id]: rental.employeePayouts[employee.id] } : {},
          };
        });
      return [employee.id, { ...common, role: "employee", user: visibleEmployee, employees: [visibleEmployee], rentals: filteredRentals }];
    }),
  );
  return { owner, ...employeePayloads };
}

// Only emit fixed diagnostic categories in public CI. The individual reasons,
// monetary amounts and customer details belong in the encrypted owner view.
export function balanceCheckSummary(rentals, now = Date.now()) {
  const reasons = new Set(rentals.filter(r => !r.cancelled && r.assignedEmployeeIds.length &&
    Date.parse(r.end) <= now && r.acuityReview).map(r => r.acuityReview));
  const labels = [
    ["refund", "Stripe refunds explain the full difference"],
    ["reversal", "linked reversals require review"],
    ["dispute", "disputed payments"],
    ["duplicate", "duplicate references"],
    ["verify", "unconfirmed totals"],
  ];
  return labels.filter(([key]) => reasons.has(key)).map(([,label])=>label).join(", ") || "no automatic holds";
}

export function encryptPayload(payload, password) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = pbkdf2Sync(password, salt, KDF_ITERATIONS, 32, "sha256");
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  const ciphertext = Buffer.concat([encrypted, cipher.getAuthTag()]);
  return {
    version: 1,
    algorithm: "AES-GCM",
    kdf: "PBKDF2-SHA256",
    iterations: KDF_ITERATIONS,
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

export function decryptPayload(envelope, password) {
  if (!envelope || envelope.version !== 1 || envelope.algorithm !== "AES-GCM" || envelope.kdf !== "PBKDF2-SHA256") {
    throw new Error("Unsupported encrypted dashboard format");
  }
  const salt = Buffer.from(envelope.salt, "base64");
  const iv = Buffer.from(envelope.iv, "base64");
  const ciphertext = Buffer.from(envelope.ciphertext, "base64");
  if (ciphertext.length <= 16) throw new Error("Encrypted dashboard is incomplete");
  const key = pbkdf2Sync(password, salt, envelope.iterations, 32, "sha256");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
  const plaintext = Buffer.concat([
    decipher.update(ciphertext.subarray(0, ciphertext.length - 16)),
    decipher.final(),
  ]);
  return JSON.parse(plaintext.toString("utf8"));
}

export async function writeEncryptedDashboards({ payloads, passwords, outputDirectory, config }) {
  await mkdir(outputDirectory, { recursive: true });
  const profiles = [
    { id: "owner", label: "Smooth", role: "owner" },
    ...config.employees.filter(employee => !employee.onboarding || employee.accessReady).map((employee) => ({ id: employee.id, label: employee.name, role: "employee" })),
  ];
  for (const profile of profiles) {
    const password = passwords[profile.id];
    if (!password || password.length < 16) throw new Error(`Missing strong password for ${profile.id}`);
    const envelope = encryptPayload(payloads[profile.id], password);
    await writeFile(path.join(outputDirectory, `${profile.id}.json`), `${JSON.stringify(envelope)}\n`, "utf8");
  }
  await writeFile(path.join(outputDirectory, "access.json"), `${JSON.stringify({ version: 1, profiles }, null, 2)}\n`, "utf8");
}

export function generatePassword() {
  return `SS-${randomBytes(18).toString("base64url")}`;
}

export function stableEventFingerprint(event) {
  return createHash("sha256").update(`${event.id}|${event.updated ?? ""}|${event.start?.dateTime ?? ""}`).digest("hex");
}
