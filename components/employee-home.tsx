"use client";
import { VaultUploadLink } from "@/components/vault-upload-link";
import { canUploadContent } from "@/lib/vault-upload.mjs";
import { BookingTypeBadge } from "@/components/booking-type-badge";
import { useClock } from "@/lib/use-clock";
import { RentalDescription } from "@/components/rental-description";
import { Button } from "@/components/ui/button";
import { calendarInvitationLabel } from "@/lib/calendar-invitations.mjs";
import { dollars,formatDate,formatTime } from "@/lib/dashboard-presentation";
import type { AdvanceBalance,Rental } from "@/lib/dashboard-types";
import { bookingType } from "@/lib/booking-type.mjs";
import { employeeHomeWork } from "@/lib/employee-home.mjs";
import { rentalSetupDetails } from "@/lib/rental-details.mjs";
import type { TeamAssignment,TeamSchedule } from "@/lib/team-api";
import { ArrowRight,BookOpen,ChevronDown,Plus } from "lucide-react";
import type { ReactNode } from "react";

export type EmployeeHomeOptions = {
  rentals: Rental[]; owed: number; advance?: AdvanceBalance; work?: ReactNode; extras?: ReactNode;
  onSchedule: () => void; onAvailability: () => void; onEarnings: () => void; onGuide: () => void; onChecklist?: () => void;
};

export function EmployeeHome({ userId, schedule, loading, options, onBlockTime, renderOffer, onOpenRental }: {
  userId: string; schedule: TeamSchedule | null; loading: boolean; options: EmployeeHomeOptions;
  onBlockTime: () => void; renderOffer: (assignment: TeamAssignment) => ReactNode; onOpenRental: (id: string) => void;
}) {
  const now = useClock();
  const { offers, updates, calendarInvitations, upcoming } = employeeHomeWork(userId, schedule, options.rentals, now);
  const next = upcoming[0];
  const activeBookings = (schedule?.appointments ?? []).filter(booking =>
    canUploadContent(booking, now) && upcoming.some(entry => entry.appointmentId === booking.id));
  const setup = rentalSetupDetails(next?.rentalDetails);
  const nextIsRental = next && bookingType(next).id === "rental";
  return <div className="employee-home">
    {options.extras}
    <section className="panel employee-home-next" aria-labelledby="employee-next-heading">
      <div className="employee-section-heading"><h2 id="employee-next-heading">{next && Date.parse(next.start) <= now ? "Happening now" : next?.appointmentId ? "Your next booking" : next ? "Your next shift" : "Up Next"}</h2><Button variant="ghost" onClick={options.onSchedule}>Schedule<ArrowRight size={16} /></Button></div>
      {loading && !schedule ? <p className="daily-empty" role="status">Checking your schedule…</p> : next ? <div className="employee-next-action">{next.appointmentId && <BookingTypeBadge booking={next} />}<p>{formatDate(next.start)} · {formatTime(next.start)}–{formatTime(next.end)}</p><h3>{next.customer || next.title}</h3>{next.customer && <p>{next.title}</p>}{!schedule && <p className="schedule-warning">From the last sync. Open Schedule to confirm current details.</p>}{next.appointmentId && (setup ? <RentalDescription details={setup} heading={nextIsRental ? "Rental setup" : "Booking details"} /> : <p className="schedule-small">Setup details aren’t available in the current booking. Confirm the backdrop and equipment with Smooth.</p>)}{next.instructions && <p className="schedule-instructions">{next.instructions}</p>}
        {activeBookings.map(booking => <VaultUploadLink key={booking.id} appointmentId={booking.id} start={booking.start}
          label={booking.id === next.appointmentId && activeBookings.length === 1 ? undefined : booking.customer || booking.title} />)}
        <Button onClick={() => next.appointmentId ? onOpenRental(next.appointmentId) : options.onSchedule()}>{next.appointmentId ? (nextIsRental ? "View rental details" : "View booking details") : "View Shift"}</Button>{upcoming.length > 1 && <Button variant="ghost" onClick={options.onSchedule}>{upcoming.length - 1} more upcoming</Button>}</div> : <p className="daily-empty">{offers.length ? "Accept an offer below to confirm your next shift or booking." : schedule ? "No upcoming shifts or bookings." : "Your schedule couldn’t load. Try again above."}</p>}
    </section>
    {offers.length > 0 && <section className="panel employee-attention" aria-labelledby="employee-offers-heading"><div className="employee-section-heading"><h2 id="employee-offers-heading">Needs your response <span className="schedule-count">{offers.length}</span></h2></div><div className="schedule-offers">{offers.slice(0, 3).map(offer => renderOffer(offer))}</div>{offers.length > 3 && <div className="employee-offers-footer"><Button variant="outline" onClick={options.onSchedule}>View all {offers.length} offers</Button></div>}</section>}
    {options.work}
    {calendarInvitations.length > 0 && <section className="panel daily-action-list"><div className="panel-heading"><h2>Calendar invitations</h2></div>{calendarInvitations.slice(0, 3).map(item => <button className="daily-action-row" key={item.id} onClick={() => onOpenRental(item.id)}><span className="daily-action-copy"><BookingTypeBadge booking={item} /><strong>{item.customer || item.title}</strong><small>{formatDate(item.start)} · {formatTime(item.start)}</small><span className="daily-next-step">{calendarInvitationLabel(item.calendarStatus)} · view invitation</span></span><ArrowRight size={18} /></button>)}</section>}
    {updates.length > 0 && <details className="home-finances employee-updates"><summary>Schedule updates ({updates.length})<ChevronDown size={18} /></summary>{updates.map(item => <p key={item.id}><strong>{item.appointmentId ? "Offer cancelled" : "Shift cancelled"} · {item.title}</strong><br />{formatDate(item.start)} · {formatTime(item.start)}. {item.note || (item.appointmentId ? "Smooth cancelled this dashboard offer." : "Smooth cancelled this shift.")}</p>)}</details>}
    <button type="button" className="panel employee-earnings-card" onClick={options.onEarnings}>
      <span className="employee-earnings-card-top">
        <strong>Earnings</strong>
        <span className="employee-earnings-card-link">View earnings <ArrowRight size={16} aria-hidden="true" /></span>
      </span>
      <span className="employee-earnings-card-amount">
        <span>{options.advance?.remainingCents ? "Advance remaining" : "Pay owed"}</span>
        <strong>{dollars(options.advance?.remainingCents || options.owed)}</strong>
      </span>
    </button>
    <nav className="employee-shortcuts" aria-label="Employee shortcuts"><button className="panel employee-shortcut" onClick={options.onAvailability ?? (schedule ? onBlockTime : options.onSchedule)}><Plus size={20} /><span><strong>Update availability</strong></span><ArrowRight size={18} /></button><button className="panel employee-shortcut" onClick={options.onGuide}><BookOpen size={20} /><span><strong>Studio guidelines</strong></span><ArrowRight size={18} /></button></nav>
  </div>;
}
