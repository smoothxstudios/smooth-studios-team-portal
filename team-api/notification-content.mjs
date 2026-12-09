import { TEAM, STUDIO_ZONE, localInstant } from "../lib/team-schedule.mjs";

// Keep payment alerts consistent without putting amounts or private notes on
// the lock screen. Only call after recording an actual payment, not an offset.
export function paymentNotification(personId, targetId) {
  return { title: "You just got paid 💸", body: "Smooth recorded your payment. View it in Earnings.",
    target: "payouts", ...(targetId ? { targetId } : {}), personId };
}

const day = new Intl.DateTimeFormat("en-US", { timeZone: STUDIO_ZONE, weekday: "short", month: "short", day: "numeric" });
const clock = new Intl.DateTimeFormat("en-US", { timeZone: STUDIO_ZONE, hour: "numeric", minute: "2-digit" });
const zone = new Intl.DateTimeFormat("en-US", { timeZone: STUDIO_ZONE, timeZoneName: "short" });
const zoneName = date => zone.formatToParts(date).find(part => part.type === "timeZoneName").value;
const person = id => TEAM.find(member => member.id === id)?.name ?? "A team member";
export const notificationText = (value, limit) => typeof value === "string"
  ? Array.from(value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim()).slice(0, limit).join("") : "";

export function notificationDetails(value) {
  if (!value || typeof value !== "object") return {};
  const title = notificationText(value.title, 80), body = notificationText(value.body, 360);
  return title && body ? { title, body } : {};
}

export function notificationTime(start, end, { legacyTimezone = false } = {}) {
  const from = new Date(start), to = new Date(end);
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime())) return "Open your dashboard for the time";
  if (!legacyTimezone) {
    if (day.format(from) !== day.format(to)) return `${day.format(from)}, ${clock.format(from)}–${day.format(to)}, ${clock.format(to)}`;
    return `${day.format(from)} · ${clock.format(from)}–${clock.format(to)}`;
  }
  // Retain the old format only for exact matching of saved recovery evidence.
  const firstZone = zoneName(from), lastZone = zoneName(to);
  if (day.format(from) !== day.format(to)) return `${day.format(from)}, ${clock.format(from)} ${firstZone}–${day.format(to)}, ${clock.format(to)} ${lastZone}`;
  return `${day.format(from)} · ${clock.format(from)}${firstZone !== lastZone ? ` ${firstZone}` : ""}–${clock.format(to)} ${lastZone}`;
}

export function assignmentNotifications(item, event, recipients, options) {
  const type = item.appointmentId ? "rental" : "shift", name = person(item.employeeId);
  const detail = `${notificationText(item.title, 120)} · ${notificationTime(item.start, item.end, options)}.`;
  return [...new Set(recipients)].map(userId => {
    const owner = userId === "owner";
    const content = {
      recorded: { title: item.appointmentId ? "Rental work confirmed by Smooth" : "Shift confirmed by Smooth", body: `${detail} Smooth recorded you as working this ${type}. View the saved record in your dashboard.` },
      request_confirmed: { title: "Rental confirmed", body: `${detail} Smooth approved your request. You’re scheduled to work this rental.` },
      offered: { title: item.appointmentId ? "New rental assignment" : "New shift", body: `${detail} Tap to accept or decline.` },
      accepted: { title: `${name} accepted a ${type}`, body: detail },
      declined: { title: `${name} declined a ${type}`, body: `${detail} Choose another team member.` },
      cancelled: { title: item.appointmentId ? "Rental assignment cancelled" : "Shift cancelled", body: detail },
      conflict: { title: item.appointmentId ? "Time conflict approved" : "Shift conflict approved", body: `${detail} Smooth approved the conflict. Tap to review your ${item.appointmentId ? "offer" : "shift"}.` },
      rescheduled: { title: owner ? `${name}’s ${type} time changed` : `${type === "rental" ? "Rental" : "Shift"} time changed`, body: `${detail} ${owner ? "A new acceptance is needed." : "Tap to accept the new time."}` },
      duration: { title: owner ? `${name}’s rental duration updated` : "Rental duration updated", body: `${detail} ${item.status === "accepted" ? (item.ownerConfirmation ? "Smooth’s work confirmation is kept." : "The existing acceptance is kept.") : "The existing offer is still awaiting a response."}` },
      same_day: { title: owner ? `${name}’s rental time updated` : "Rental time updated", body: `${detail} The rental is still on the same day. ${item.status === "accepted" ? (item.ownerConfirmation ? "Smooth’s work confirmation is kept." : "The existing acceptance is kept.") : "The existing offer is still awaiting a response."}` },
      removed: { title: owner ? `${name}’s rental was cancelled` : "Rental removed from Calendar", body: `${detail} The assignment is cancelled.` },
      past: { title: "Changed rental needs review", body: `${name} · ${detail} The assignment was cancelled because the new time is in the past.` },
    }[event];
    if (!content) throw new Error("Unsupported assignment notification.");
    return { userId, kind: !item.appointmentId ? "shift" : event === "offered" ? "assignment" : "schedule", ...notificationDetails(content), target: "scheduling", targetId: item.id, personId: item.employeeId };
  });
}

export function blockNotifications(item, removed, recipients) {
  const time = notificationTime(localInstant(item.startLocal), localInstant(item.endLocal));
  const repeat = item.repeatUntil ? ` Repeats weekly through ${day.format(new Date(localInstant(`${item.repeatUntil}T12:00`)))}.` : "";
  return [...new Set(recipients)].map(userId => ({ userId, kind: "schedule",
    title: userId === "owner" ? `${person(item.userId)} ${removed ? "removed a time block" : "blocked time"}` : `Time block ${removed ? "removed" : "added"}`,
    body: `${time}.${repeat}`, target: "availability", personId: item.userId,
  }));
}
