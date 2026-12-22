import { createRequestCoalescer } from "@/lib/request-coalescer.mjs";
const reads = createRequestCoalescer();

import { unbase64url } from "@/lib/team-auth.mjs";
import { TEAM_API_URL } from "@/lib/team-schedule.mjs";

export type TimeBlock = { id: string; userId: string; reason: string; startLocal: string; endLocal: string; repeatUntil: string | null; createdAt: string };
export type WorkPreference = { id: string; userId: string; note: string; allDay: boolean; startLocal: string; endLocal: string; repeatUntil: string | null; createdAt: string };
export type CalendarInvitation = { employeeId: string; status: "accepted" | "tentative" | "needsAction" | "declined" };
export type TeamAppointment = { cancelled?: boolean; cancelledForStaffing?: boolean; cancellationReason?: string; teamRenterId?: string; rentalDeductionWaived?: boolean; ownerAccepted?: boolean; rentalDetails?: string; id: string; title: string; customer: string; start: string; end: string; priceCents: number | null; fullyPaid?: boolean; paidOnlineCents?: number | null; acceptedEmployeeIds: string[]; calendarInvitations?: CalendarInvitation[] };
export type CalendarDelivery = { status: "pending" | "synced" | "needs_connection" | "retrying" | "needs_review" | "stale"; checkedAt: number; code?: string; googleStatus?: "accepted" | "declined" | "needsAction" | "tentative" | "removed" };
export type TeamAssignment = { workType?: "studio-task"; taskPay?: { type: "hourly" | "flat"; rateCents: number; amountCents: number }; completedAt?: string; payrollEntryId?: string; id: string; employeeId: string; appointmentId: string | null; title: string; instructions: string; start: string; end: string; status: "pending" | "accepted" | "declined" | "cancelled"; createdAt: string; updatedAt: string; note?: string; ownerConfirmation?: { confirmedBy: "owner"; confirmedAt: string }; removeCalendarGuest?: boolean; calendarSync?: CalendarDelivery; overlapApprovals?: { sourceId: string; sourceStart: string; sourceEnd: string; start: string; end: string; approvedAt: string }[]; conflictOverride?: { approvedBy: "owner"; approvedAt: string; start: string; end: string; relatedAssignments?: { id: string; start: string; end: string }[] } };
export type StudioCalendarEntry = {
  id?: string; start: string; end: string; room: "A" | "B" | "both" | "unknown" | "offsite" | "team";
  kind: "rental" | "photoshoot" | "other" | "busy" | "shift"; request?: "open" | "pending" | "declined" | "closed" | "offered" | "assigned" | null;
};
export type StudioCalendarData = { today: string; lastDay: string; syncedAt: string | null; complete: boolean; bookings: StudioCalendarEntry[] };
export type RentalWorkRequest = { appointmentId: string; employeeId: string; start: string; end: string };
export type PersonalRental = { id: string; start: string; end: string; employeeId: string; priceCents: number; email?: string; active?: boolean;
  status: "pending" | "approved" | "booked" | "changed" | "declined" };
export type TeamSchedule = { personalRentals?: { canRent: boolean; requests: PersonalRental[] }; studioCalendar?: StudioCalendarData; rentalWorkRequests?: RentalWorkRequest[]; inactiveEmployeeIds?: string[]; activeEmployeeIds?: string[]; revision: number; syncedAt: string | null; appointments: TeamAppointment[]; blocks: TimeBlock[]; workPreferences?: WorkPreference[]; availabilityVersion?: number; assignments: TeamAssignment[]; devices: Record<string, number>; pushPublicKey: string | null };
export type PushTestResult = { accepted: boolean; expired: boolean; status: number; provider: string; message: string };
export type GuidelineQuestionRequest = { id: string; askedBy: string; question: string; status: "open" | "answered" | "dismissed"; createdAt: string };

async function performTeamRequest<T>(token: string, path: string, data?: unknown, method?: string): Promise<T> {
  const actionMethod = method ?? (data === undefined ? "GET" : "POST");
  const visibleWrite = typeof window !== "undefined" && actionMethod !== "GET" && /^\/(assignments|personal-rentals|rental-work-requests|rental-staff|rental-checklists|blocks|work-preferences|creative-work|event-planner|dashboard-layout|studio-reference|rental-pay-rates|team-roster|engagement\/(rewards|reset)|notifications\/send)(\/|$)/.test(path);
  const actionId = visibleWrite ? crypto.randomUUID() : "";
  const feedback = (phase: string) => { if (visibleWrite) window.dispatchEvent(new CustomEvent("smooth-action-feedback", { detail: { id: actionId, phase } })); };
  feedback("saving");
  try {
  const response = await fetch(`${TEAM_API_URL}${path}`, {
    method: method ?? (data === undefined ? "GET" : "POST"), cache: "no-store", redirect: "error",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }), signal: AbortSignal.timeout(20_000),
  });
  let result;
  try { result = await response.json(); } catch { throw new Error("Team scheduling is not available yet. Please try again later."); }
  if (!response.ok) throw new Error(result.error || `The scheduling request failed (${response.status}).`);
  feedback("saved");
  return result as T;
  } catch (error) {
    feedback("error");
    if (error instanceof TypeError || (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name))) throw new Error("Couldn’t confirm the request. Check your connection, then try again.");
    throw error;
  }
}

/** Identical simultaneous reads share a request; writes always run independently. */
export function teamRequest<T>(token:string,path:string,data?:unknown,method?:string):Promise<T> {
  const verb=method ?? (data===undefined?"GET":"POST");
  if(verb==="GET") return reads.read(token,path,()=>performTeamRequest<T>(token,path,data,method));
  reads.invalidate(token);
  return performTeamRequest<T>(token,path,data,method).finally(()=>reads.invalidate(token));
}

export async function teamWorker() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    throw new Error("Push is unavailable here. On iPhone, add this dashboard to your Home Screen, then open it from that icon.");
  }
  const scope = new URL("./", window.location.href);
  const registration = await navigator.serviceWorker.register(new URL("team-sw.js", scope), { scope: scope.pathname });
  if (!registration.active) await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => window.setTimeout(() => reject(new Error("Notification setup took too long. Please try again.")), 10_000)),
  ]);
  return registration;
}

function matchesPushKey(subscription: PushSubscription, key: string) {
  const current = subscription.options.applicationServerKey;
  if (!current) return false;
  const actual = new Uint8Array(current), expected = unbase64url(key);
  return actual.length === expected.length && actual.every((value, index) => value === expected[index]);
}

async function currentTeamSubscription() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window) || Notification.permission !== "granted") return null;
  const registration = await navigator.serviceWorker.getRegistration(new URL("./", window.location.href).href);
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function teamPushIsEnabled(token: string, key: string | null) {
  const subscription = await currentTeamSubscription();
  if (!subscription || !key || !matchesPushKey(subscription, key)) return false;
  await teamWorker(); // Update the notification handler and upgrade existing devices.
  const result = await teamRequest<{ registered: boolean }>(token, "/push/device/status", { endpoint: subscription.endpoint, keys: subscription.toJSON().keys });
  return result.registered;
}

export class PushPermissionError extends Error {
  constructor(public permission: NotificationPermission) {
    super(permission === "denied" ? "Notifications were not allowed." : "Notifications weren’t enabled. Tap Enable on this device again and choose Allow.");
    this.name = "PushPermissionError";
  }
}

export async function enableTeamPush(token: string, key: string, permission: NotificationPermission) {
  if (permission !== "granted") throw new PushPermissionError(permission);
  const registration = await teamWorker();
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !matchesPushKey(subscription, key)) {
    await teamRequest(token, "/push/device", { endpoint: subscription.endpoint }, "DELETE");
    await subscription.unsubscribe();
    subscription = null;
  }
  if (!subscription) subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: unbase64url(key),
  });
  await teamRequest(token, "/push/device", { endpoint: subscription.endpoint, keys: subscription.toJSON().keys });
}

export async function testTeamPush(token: string, key: string | null) {
  await teamWorker();
  const subscription = await currentTeamSubscription();
  if (!subscription || !key || !matchesPushKey(subscription, key)) throw new Error("Enable notifications on this device again before testing.");
  const result = await teamRequest<PushTestResult>(token, "/push/test", { endpoint: subscription.endpoint });
  if (result.expired) await subscription.unsubscribe();
  return result;
}

export async function disableTeamPush(token: string) {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration(new URL("./", window.location.href).href);
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  // Remove the browser subscription even when the server cannot be reached.
  // A later push receives 410 and removes the stale server registration.
  try { await teamRequest(token, "/push/device", { endpoint: subscription.endpoint }, "DELETE"); }
  finally { await subscription.unsubscribe(); }
}
