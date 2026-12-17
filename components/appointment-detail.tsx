"use client";
import { VaultUploadLink } from "@/components/vault-upload-link";
import { canUploadContent } from "@/lib/vault-upload.mjs";
import { useClock } from "@/lib/use-clock";

import { BookingTypeBadge } from "@/components/booking-type-badge";
import { useState, type ReactNode } from "react";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhotoshootTimer } from "@/components/photoshoot-timer";
import { RentalDescription } from "@/components/rental-description";
import { PersonLabel } from "@/components/dashboard/person-label";
import { ScheduleConfirmation } from "@/components/schedule-confirmation";
import { AppleCalendarSettings } from "@/components/apple-calendar-settings";
import { CalendarAssignmentStatus } from "@/components/calendar-assignment-status";
import { type TeamAssignment, type TeamAppointment } from "@/lib/team-api";
import type { WorkEntry } from "@/lib/schedule-calendar-types";
import { canRemoveRentalStaff } from "@/lib/rental-staff.mjs";
import { bookingType } from "@/lib/booking-type.mjs";
import { assignmentResponseLabel } from "@/lib/calendar-invitations.mjs";
import { appointmentBalance } from "@/lib/daily-actions.mjs";
import { formatDate, formatTime, dollars } from "@/lib/dashboard-presentation";


export function AppointmentDetail({ item, token, userId, isOwner, busy, renderAssignment, onAssign, onRemovePerson, onPayment, feedback }: {
  item: WorkEntry; token: string; userId: string; isOwner: boolean; busy: boolean;
  renderAssignment: (item: TeamAssignment, compact?: boolean, onRemove?: () => void) => ReactNode;
  onAssign: (id: string) => void; onRemovePerson: (appointment: TeamAppointment, id: string) => Promise<boolean>;
  onPayment?: (id: string) => void; feedback: ReactNode;
}) {
  const [removing, setRemoving] = useState<string | null>(null);
  const appointment = item.appointment;
  const now = useClock();
  const kind = appointment && bookingType(appointment).id;
  const isRental = kind === "rental";
  const durationMs = Date.parse(item.end) - Date.parse(item.start);
  const canTimeShoot = kind === "photoshoot" && !appointment?.cancelled && durationMs > 0 &&
    (isOwner || item.confirmedIds?.includes(userId) || appointment?.acceptedEmployeeIds.includes(userId));
  const timerKey = JSON.stringify(["smooth-photoshoot-timer", userId, appointment?.id, item.start, item.end]);
  const balance = appointment ? appointmentBalance(appointment) : null;
  const live = item.assignments.filter(offer => ["pending", "accepted"].includes(offer.status));
  const canRemove = isOwner && canRemoveRentalStaff(appointment);
  const calendarOnly = item.confirmations.filter(person => !live.some(offer => offer.employeeId === person.employeeId));
  const previous = item.assignments.filter(offer => !["pending", "accepted"].includes(offer.status));
  return <div className="appointment-detail">
    <header>{appointment && <BookingTypeBadge booking={appointment} />}<h2>{item.customer || item.title}</h2>{item.customer && <p>{item.title}</p>}<p>{formatDate(item.start)} · {formatTime(item.start)}–{formatTime(item.end)}{formatDate(item.start) !== formatDate(item.end) ? ` · ends ${formatDate(item.end)}` : ""}</p></header>
    {appointment && (isOwner || item.confirmedIds?.includes(userId) || appointment.acceptedEmployeeIds.includes(userId)) &&
      canUploadContent(appointment, now, true) && <VaultUploadLink appointmentId={appointment.id} start={appointment.start} />}
    <div className="schedule-dialog-feedback">{feedback}</div>
    {canTimeShoot && <PhotoshootTimer key={timerKey} storageKey={timerKey} durationMs={durationMs} />}
    {appointment && balance && <section><h3>{isRental ? "Rental details" : "Booking details"}</h3><RentalDescription details={appointment.rentalDetails} showHeading={false} emptyMessage={kind === "photoshoot" ? "No intake questions were found in the synced booking." : isRental ? undefined : "No additional details were included in the booking."} />
      <dl className="appointment-balance">
        <div>
          <dt>{isRental ? "Rental price" : "Booking price"}</dt>
          <dd>{appointment.priceCents === null ? "Not listed" : dollars(appointment.priceCents, true)}</dd>
        </div>
        <div>
          <dt>{balance.label}</dt>
          <dd>{balance.remaining === null ? (isOwner ? "Unconfirmed" : "Confirm with Smooth") : dollars(balance.remaining, true)}</dd>
        </div>
      </dl>
      {appointment.fullyPaid && balance.remaining === 0 && (
        <p className="appointment-payment-status"><Check size={14} aria-hidden="true" />Paid in full</p>
      )}
      {isOwner && onPayment && appointment.priceCents !== null && !appointment.fullyPaid && <Button variant="outline" onClick={() => onPayment(appointment.id)}>Review payment</Button>}
    </section>}
    <section><div className="appointment-section-heading"><h3>Assigned people</h3>{isOwner && appointment && <Button disabled={busy} variant="outline" onClick={() => onAssign(appointment.id)}><Plus size={16} />{item.confirmations.length ? "Add person" : "Assign person"}</Button>}</div>
      {!item.confirmations.length && <p className="schedule-small">No one is assigned yet.</p>}
      {!isOwner && item.pendingIds.includes(userId) && !live.some(offer => offer.employeeId === userId) && <p className="schedule-notice">This invitation was sent through Google Calendar. Respond there, or ask Smooth to send an app offer.</p>}<ul className="appointment-people">{calendarOnly.map(person => <li key={person.employeeId}><span><PersonLabel id={person.employeeId} /><small>{assignmentResponseLabel(person)}</small></span>{(person.appStatus === "accepted" || person.calendarAccepted) && <Check size={17} aria-label="Accepted" />}{canRemove && <Button variant="ghost" disabled={busy} onClick={() => setRemoving(person.employeeId)} aria-label={`Remove ${person.employeeId} from rental`}>Remove</Button>}</li>)}</ul>
      {removing && appointment && <ScheduleConfirmation label="Remove person from rental"><p>Remove <PersonLabel id={removing} /> from this rental? Their current assignment will be removed. Rental earnings will update at the next sync. A connected Google Calendar will also update their invitation.</p><div className="schedule-actions"><Button variant="outline" disabled={busy} onClick={() => setRemoving(null)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={async () => { if (await onRemovePerson(appointment, removing)) setRemoving(null); }}>{busy ? "Removing…" : "Remove person"}</Button></div></ScheduleConfirmation>}
      <div className="appointment-offers">{live.map(offer => renderAssignment(offer, true, canRemove ? () => setRemoving(offer.employeeId) : undefined))}</div>
      {previous.length > 0 && <details className="appointment-history"><summary>Previous responses ({previous.length})</summary>{previous.map(offer => <div key={offer.id}><PersonLabel id={offer.employeeId} /><span className={`schedule-status ${offer.status}`}>{offer.status === "cancelled" ? "Offer cancelled" : "Declined"}</span><CalendarAssignmentStatus delivery={offer.calendarSync} /></div>)}</details>}
    </section>
    <details className="appointment-calendar-options"><summary>Calendar options</summary><AppleCalendarSettings key={userId} token={token} isOwner={isOwner} compact /></details>
  </div>;
}
