// A booking cancellation takes precedence over a payment, invitation or owner
// acceptance. Match status markers, never incidental text in booking notes.
export function explicitlyCancelled(item) {
  if (item.cancelled === true || item.canceled === true || /^cancell?ed$/i.test(String(item.status ?? "").trim())) return true;
  const title = String(item.summary ?? item.title ?? '').trim().replace(/\s*\(Smooth Studios\)$/i, '');
  return /(?:^|:\s+)cancell?ed(?:$|[\s:–—-])/i.test(title) ||
    /(?:^|:\s+)(?:\[cancell?ed\]|\(cancell?ed\))/i.test(title) ||
    /(?:\[cancell?ed\]|\(cancell?ed\)|\s[-–—]\s*cancell?ed)$/i.test(title);
}

/** A team member's own booking is self-served. Never treat the renter as paid staff. */
export function appointmentCancelled(item, assignments = [], now = Date.now()) {
  if (explicitlyCancelled(item)) return true;
  if (item.teamRenterId || item.ownerAccepted || Date.parse(item.end) > now) return false;
  const accepted = item.acceptedEmployeeIds ?? item.assignedEmployeeIds;
  if (!Array.isArray(accepted)) return false; // Compatibility with older display-only objects.
  return !accepted.length && !assignments.some(a => a.appointmentId === item.id && a.status === 'accepted' &&
    Date.parse(a.start) === Date.parse(item.start) && Date.parse(a.end) === Date.parse(item.end));
}

export function withAppointmentLifecycle(item, assignments = [], now = Date.now()) {
  const cancelled = appointmentCancelled(item, assignments, now);
  if (!cancelled) return { ...item, cancelled };
  // Keep the existing earnings status while distinguishing an unstaffed
  // booking from one the client or studio actually canceled.
  const staffingOnly = !explicitlyCancelled(item);
  const cancellationReason = item.cancellationReason || (!staffingOnly
    ? 'Appointment cancelled.' : 'No team member accepted before the appointment ended.');
  return { ...item, cancelled, cancellationReason, ...(staffingOnly ? { cancelledForStaffing: true } : {}) };
}
