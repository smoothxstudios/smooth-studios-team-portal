import { studioLocal } from "./team-schedule.mjs";
import { explicitlyCancelled } from "./appointment-lifecycle.mjs";

// A completed booking may have no accepted staff and therefore no pay.
// File footage against the booking independently of who accepted the work.
/** @param {{id?:string, start:string, end:string, cancelled?:boolean, cancelledForStaffing?:boolean} | undefined | null} booking */
export function canUploadContent(booking, now = Date.now()) {
  if (!booking?.id) return false;
  const start = Date.parse(booking.start), end = Date.parse(booking.end);
  if (!(start < end && start <= now)) return false;
  const unstaffed = booking.cancelledForStaffing && end <= now;
  return !explicitlyCancelled(unstaffed ? { ...booking, cancelled: false } : booking);
}

// The fragment only selects a record. The vault independently checks access
// against the studio’s upload calendar. Never send a name or a login token.
/** @param {string} id @param {string} start */
export async function vaultUploadUrl(id, start) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("smooth-vault:" + id));
  const key = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  return "https://content.smoothstudios.co/#upload=" + key + "&day=" + studioLocal(start).slice(0, 10);
}
