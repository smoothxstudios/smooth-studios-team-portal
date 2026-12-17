import { studioLocal } from "./team-schedule.mjs";

// Home prompts only while the booking is live. Appointment links stay available afterward.
/** @param {{id:string, start:string, end:string, cancelled?:boolean} | undefined | null} booking */
export function canUploadContent(booking, now = Date.now(), allowPast = false) {
  if (!booking?.id || booking.cancelled) return false;
  const start = Date.parse(booking.start), end = Date.parse(booking.end);
  return start < end && start <= now && (allowPast || now < end);
}

// The fragment only selects a record. The vault independently checks access
// against the studio’s upload calendar. Never send a name or a login token.
/** @param {string} id @param {string} start */
export async function vaultUploadUrl(id, start) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("smooth-vault:" + id));
  const key = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  return "https://content.smoothstudios.co/#upload=" + key + "&day=" + studioLocal(start).slice(0, 10);
}
