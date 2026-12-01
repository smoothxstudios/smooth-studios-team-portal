"use client";
import { BookingTypeFilter, type BookingTypeSelection } from "@/components/booking-type-filter";
import { matchesBookingType, scheduleBookingMatchesType } from "@/lib/booking-type.mjs";
import { BookingTypeBadge } from "@/components/booking-type-badge";
import { IncludeInactive, useTeamRoster } from "@/components/team-roster";
import { AppSelect } from "@/components/ui/app-controls";
import { PersonAvatar } from "@/components/team-profile";
import { CalendarAssignmentStatus } from "@/components/calendar-assignment-status";
import { canRemoveRentalStaff, rentalStaffRemovals } from "@/lib/rental-staff.mjs";
import { ScheduleConfirmation } from "@/components/schedule-confirmation";
import { RentalDescription } from "@/components/rental-description";
import { RentalSuggestions } from "@/components/rental-suggestions";

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { AlertTriangle, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Plus, Search, SlidersHorizontal, UserMinus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { OwnerScheduleCalendar } from "@/components/owner-schedule-calendar";
import type { TeamAssignment, TeamAppointment, TeamSchedule } from "@/lib/team-api";
import type { WorkEntry, AvailabilityEntry, ScheduleEntry as Entry, ScheduleView as View } from "@/lib/schedule-calendar-types";
import { TEAM, STUDIO_ZONE, addLocalDays, assignmentConflicts, hasConflictOverride, localInstant, overlaps, studioLocal } from "@/lib/team-schedule.mjs";
import { agendaMatchesStatus, agendaOnDay, buildScheduleAgenda } from "@/lib/schedule-agenda.mjs";
import { calendarDays, calendarMonth, moveCalendarMonth } from "@/lib/schedule-calendar.mjs";
import { assignmentResponseLabel, calendarInvitationLabel } from "@/lib/calendar-invitations.mjs";

type Status = "all" | "unassigned" | "pending" | "confirmed";
const statusOptions: { id: Status; label: string }[] = [{ id: "all", label: "All work" }, { id: "unassigned", label: "Unassigned" }, { id: "pending", label: "Pending" }, { id: "confirmed", label: "Confirmed" }];
const name = (id: string) => TEAM.find(person => person.id === id)?.name ?? id;
const time = (value: string) => new Date(value).toLocaleTimeString("en-US", { timeZone: STUDIO_ZONE, hour: "numeric", minute: "2-digit" });
const shortDate = (value: string) => new Date(value).toLocaleDateString("en-US", { timeZone: STUDIO_ZONE, month: "short", day: "numeric" });
const dayLabel = (day: string) => new Date(localInstant(`${day}T12:00`)).toLocaleDateString("en-US", { timeZone: STUDIO_ZONE, weekday: "long", month: "short", day: "numeric" });
function timeRange(item: { start: string; end: string }) {
  return `${time(item.start)}–${studioLocal(item.start).slice(0, 10) === studioLocal(item.end).slice(0, 10) ? "" : `${shortDate(item.end)} `}${time(item.end)}`;
}
function Person({ id }: { id: string }) {
  return <span className="schedule-person"><i style={{ background: TEAM.find(person => person.id === id)?.color }} />{name(id)}</span>;
}
function Confirmation({ person, onRemove, busy }: { person: WorkEntry["confirmations"][number]; onRemove?: () => void; busy: boolean }) {
  const accepted = person.appStatus === "accepted" || (!person.appStatus && person.calendarAccepted);
  return <li className={`agenda-guest ${accepted ? "accepted" : "pending"}`}>
    <PersonAvatar personId={person.employeeId} name={name(person.employeeId)} className="agenda-guest-avatar"><span className="agenda-guest-check">{accepted ? <Check size={12} strokeWidth={3} /> : <Clock3 size={12} strokeWidth={2.5} />}</span></PersonAvatar>
    <span className="agenda-guest-copy"><strong>{name(person.employeeId)}</strong><span className="agenda-guest-response">{assignmentResponseLabel(person)}</span>
      {person.appStatus && person.calendarAccepted && <span className="agenda-guest-calendar"><Check size={12} aria-hidden="true" />Calendar accepted</span>}
      {person.appStatus && person.calendarStatus && <span className="agenda-guest-response">{calendarInvitationLabel(person.calendarStatus)}</span>}
    </span>
    {onRemove && <Button type="button" variant="ghost" size="icon" haptic="light" disabled={busy} className="rental-person-remove" aria-label={`Remove ${name(person.employeeId)} from rental`} onClick={onRemove}><UserMinus size={18} aria-hidden="true" /></Button>}
  </li>;
}

export function OwnerScheduleAgenda({ schedule, employeeId, onEmployeeChange, onAssign, onAvailability, busy, renderAssignment, onChecklist, onRemovePerson, feedback, onOpenWork }: {
  onOpenWork: (item: WorkEntry) => void;
  onRemovePerson: (appointment: TeamAppointment, employeeId: string) => Promise<boolean>; feedback: ReactNode;
  schedule: TeamSchedule; employeeId: string; onEmployeeChange: (id: string) => void;
  onAssign: (appointmentId?: string) => void; onAvailability: () => void;
  onChecklist?: () => void; busy: boolean; renderAssignment: (item: TeamAssignment) => ReactNode;
}) {
  const roster = useTeamRoster();
  const [removing, setRemoving] = useState<{ appointmentId: string; employeeId: string } | null>(null);
  const [now, setNow] = useState(Date.now);
  const [selectedDay, setSelectedDay] = useState(() => studioLocal(now).slice(0, 10));
  const [view, setView] = useState<View>("day");
  const [status, setStatus] = useState<Status>("all");
  const [bookingFilter, setBookingFilter] = useState<BookingTypeSelection>("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [dateDraft, setDateDraft] = useState("");
  const [query, setQuery] = useState("");
  const [showAvailability, setShowAvailability] = useState(false);
  const [focused, setFocused] = useState<{ id: string; day: string } | null>(null);
  useEffect(() => {
    const updateClock = () => setNow(Date.now());
    const timer = window.setInterval(updateClock, 60_000);
    window.addEventListener("focus", updateClock);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", updateClock); };
  }, []);
  const today = studioLocal(now).slice(0, 10);
  const displayDays = calendarDays(selectedDay, view) as string[];
  const rangeStart = displayDays[0];
  const rangeEnd = addLocalDays(`${displayDays[displayDays.length - 1]}T00:00`, 1).slice(0, 10);
  const entries = useMemo(() => {
    const days = view === "list" ? calendarDays(selectedDay, "list") : calendarMonth(selectedDay);
    // Include adjacent-day previews even when the selected date is on a month-grid edge.
    const from = localInstant(addLocalDays(`${days[0]}T00:00`, view === "day" ? -1 : 0));
    const to = localInstant(addLocalDays(`${days[days.length - 1]}T00:00`, view === "day" ? 2 : 1));
    return buildScheduleAgenda(schedule, { from, to, employeeId, query }) as Entry[];
  }, [schedule, employeeId, query, selectedDay, view]);
  const typedEntries = entries.filter(item => scheduleBookingMatchesType(item, bookingFilter));
  const rangeEntries = typedEntries.filter(item => overlaps(item, { start: localInstant(`${rangeStart}T00:00`), end: localInstant(`${rangeEnd}T00:00`) }));
  const counts = Object.fromEntries(statusOptions.map(option => [option.id, rangeEntries.filter(item => agendaMatchesStatus(item, option.id, employeeId)).length])) as Record<Status, number>;
  const work = rangeEntries.filter((item): item is WorkEntry => item.kind === "work" && agendaMatchesStatus(item, status, employeeId));
  const availability = rangeEntries.filter((item): item is AvailabilityEntry => item.kind !== "work");
  const calendarEntries = [...work, ...(showAvailability && status === "all" ? availability : [])];
  const monthEntries = typedEntries.filter(item => item.kind === "work" ? agendaMatchesStatus(item, status, employeeId) : showAvailability && status === "all");
  const focusedItem = focused ? entries.find(item => item.id === focused.id) : null;
  const secondaryFilters = [query.trim() ? `Search: ${query.trim()}` : "", employeeId !== "all" ? name(employeeId) : "", status !== "all" ? statusOptions.find(option => option.id === status)?.label : "", showAvailability ? "Availability" : "", roster?.includeInactive ? "Inactive included" : ""].filter(Boolean);
  const hasFilters = secondaryFilters.length > 0 || bookingFilter !== "all";
  const workSummary = `${work.length} ${work.length === 1 ? "booking or task" : "bookings & tasks"} · ET`;
  function openDate() { setDateDraft(selectedDay); setDateOpen(true); }
  const history = schedule.assignments.filter(item => matchesBookingType(schedule.appointments.find(appointment => appointment.id === item.appointmentId) ?? (item.appointmentId ? item : null), bookingFilter) && (employeeId === "all" || item.employeeId === employeeId) &&
    (!["pending", "accepted"].includes(item.status) || Date.parse(item.end) <= now))
    .sort((a, b) => Date.parse(b.start) - Date.parse(a.start));
  function clearFilters() { setQuery(""); setStatus("all"); setBookingFilter("all"); onEmployeeChange("all"); setShowAvailability(false); roster?.setIncludeInactive(false); }
  function moveDate(direction: number) {
    setSelectedDay(view === "month" ? moveCalendarMonth(selectedDay, direction) : addLocalDays(`${selectedDay}T00:00`, direction * (view === "week" ? 7 : view === "list" ? 30 : 1)).slice(0, 10));
  }
  function selectDay(day: string) { setSelectedDay(day); setView("day"); }
  function assign(appointmentId?: string) { setFocused(null); onAssign(appointmentId); }

  function workCard(item: WorkEntry, day: string, expanded = false) {
    const removal = removing?.appointmentId === item.appointment?.id ? removing : null;
    const removals = item.appointment ? rentalStaffRemovals(item.appointment, schedule.assignments, schedule.syncedAt) as TeamAssignment[] : [];
    const live = item.assignments.filter(offer => ["pending", "accepted"].includes(offer.status));
    const previous = item.assignments.filter(offer => !["pending", "accepted"].includes(offer.status));
    const conflicts = live.filter(offer => !hasConflictOverride(offer) && assignmentConflicts(offer.employeeId, offer, schedule.blocks, schedule.assignments, schedule.appointments, offer.id).length);
    const eventColor = item.employeeIds.length === 1 ? TEAM.find(person => person.id === item.employeeIds[0])?.color : "#4285f4";
    return <article className={`agenda-work ${item.status}`} style={{ "--agenda-event-color": eventColor ?? "#4285f4" } as CSSProperties} key={item.id}>
      <div className="agenda-work-heading">
        <div className="agenda-time"><Clock3 size={15} aria-hidden="true" /><span>{studioLocal(item.start).slice(0, 10) < day && <small>From {shortDate(item.start)} · </small>}{timeRange(item)}</span></div>
        <span className={`agenda-status ${item.status}`}>{item.status === "unassigned" ? "Unassigned" : item.status === "pending" ? "Pending response" : <><Check size={14} aria-hidden="true" />Confirmed</>}</span>
      </div>
      <div className="agenda-work-title">{item.appointment && <BookingTypeBadge booking={item.appointment} />}<h4>{item.customer || item.title}</h4>{item.customer && <p>{item.title}</p>}{!item.appointment && <small>Assignment</small>}</div>
      {item.appointment && !item.confirmations.length && Date.parse(item.start) > now && <RentalSuggestions period={item.appointment} schedule={schedule} />}
      <div className="agenda-staff">
        {item.confirmations.length > 0 && <ul className="agenda-guests" aria-label="Employee confirmations">{item.confirmations.map(person => <Confirmation person={person} key={person.employeeId} busy={busy} onRemove={item.appointment && canRemoveRentalStaff(item.appointment) ? () => setRemoving({ appointmentId: item.appointment!.id, employeeId: person.employeeId }) : undefined} />)}</ul>}
        {conflicts.length > 0 && <div className="agenda-conflict"><AlertTriangle size={15} aria-hidden="true" />Time conflict · {conflicts.map(offer => name(offer.employeeId)).join(", ")}</div>}
      </div>
      {removal && <ScheduleConfirmation label="Remove person from rental"><p>Remove {name(removal.employeeId)} from this rental? Their current assignment will be removed. Rental earnings will update at the next sync. A connected Google Calendar will also update their invitation.</p>{feedback}<div className="schedule-actions"><Button variant="outline" disabled={busy} onClick={() => setRemoving(null)}>Cancel</Button><Button variant="destructive" disabled={busy} aria-busy={busy} onClick={async () => { if (item.appointment && await onRemovePerson(item.appointment, removal.employeeId)) setRemoving(null); }}>{busy ? "Removing…" : "Remove person"}</Button></div></ScheduleConfirmation>}
      {removals.filter(offer => offer.calendarSync?.code !== "person_removed").map(offer => <div className="rental-removal-status" role="status" key={offer.id}><span>{name(offer.employeeId)} removed in app · Calendar removal</span><CalendarAssignmentStatus delivery={offer.calendarSync ?? { status: "pending", checkedAt: 0 }} /></div>)}
      <div className="agenda-work-actions">
        {item.appointment && <Button disabled={busy} variant={item.status === "unassigned" ? "default" : "outline"} onClick={() => assign(item.appointment!.id)}><Plus size={15} />{item.status === "unassigned" ? "Assign person" : "Add person"}</Button>}
        <Button variant="outline" onClick={() => onOpenWork(item)}>Open appointment</Button>
      </div>
    </article>;
  }

  return <div className="owner-agenda">
    <section className="schedule-panel agenda-panel" aria-label="Team calendar">
      <div className="agenda-compact-toolbar">
        <AppSelect className="agenda-view-picker" aria-label="Calendar view" value={view} onValueChange={value => setView(value as View)} options={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "list", label: "List" }]} />
        <Button variant="ghost" className="agenda-filter-button" aria-haspopup="dialog" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={17} aria-hidden="true" />Filters{secondaryFilters.length > 0 && <span>{secondaryFilters.length}</span>}</Button>
        <Button className="agenda-create-button" aria-label="Schedule Work" title="Schedule Work" disabled={busy} onClick={() => onAssign()}><Plus size={20} aria-hidden="true" /><span>Schedule Work</span></Button>
      </div>
      {secondaryFilters.length > 0 && <div className="agenda-active-filters"><p>{secondaryFilters.join(" · ")}</p><button type="button" aria-label="Clear filters" onClick={clearFilters}><X size={16} aria-hidden="true" /></button></div>}
      {view !== "day" && <div className="agenda-range-nav">
        <button type="button" className="agenda-range-label" aria-label="Change date" onClick={openDate}><strong>{new Date(localInstant(`${selectedDay}T12:00`)).toLocaleDateString("en-US", { timeZone: STUDIO_ZONE, month: "long", year: "numeric" })}</strong><CalendarDays size={16} aria-hidden="true" /></button>
        <div><button type="button" aria-label={`Previous ${view === "list" ? "30 days" : view}`} onClick={() => moveDate(-1)}><ChevronLeft size={18} /></button><button type="button" onClick={() => setSelectedDay(today)}>Today</button><button type="button" aria-label={`Next ${view === "list" ? "30 days" : view}`} onClick={() => moveDate(1)}><ChevronRight size={18} /></button></div>
        <p role="status">{workSummary}{view === "list" ? " · Next 30 days" : ""}</p>
      </div>}
      {view !== "list" ? <OwnerScheduleCalendar onPickDate={openDate} daySummary={workSummary} bookingFilter={bookingFilter} onBookingFilter={setBookingFilter} selectedDay={selectedDay} view={view} days={displayDays} today={today} now={now} entries={calendarEntries} monthEntries={monthEntries} onDay={selectDay} onNavigate={setSelectedDay} onEvent={(item, day) => item.kind === "work" ? onOpenWork(item) : setFocused({ id: item.id, day })} /> : <div className="agenda-results"><BookingTypeFilter compact value={bookingFilter} onChange={setBookingFilter} />
        {!work.length && <div className="agenda-empty"><CalendarDays size={26} aria-hidden="true" /><h4>{hasFilters ? "No matching work in this range" : "No bookings or tasks in this range"}</h4><p>{hasFilters ? "Clear a filter, try another name, or choose another month." : "Choose another date or open the calendar."}</p><Button variant="outline" onClick={() => setView("month")}>Open calendar</Button></div>}
        {displayDays.map(day => {
          const dayWork = agendaOnDay(work, day) as WorkEntry[];
          const dayAvailability = agendaOnDay(availability, day) as AvailabilityEntry[];
          if (!dayWork.length && (!dayAvailability.length || status !== "all")) return null;
          const blocked = dayAvailability.filter(item => item.kind === "block");
          const preferred = dayAvailability.filter(item => item.kind === "preference");
          return <section className="agenda-day-group has-date" aria-label={dayLabel(day)} key={day}>
            <h3 className={`agenda-day-label${day === today ? " is-today" : ""}`} aria-label={`${day === today ? "Today, " : ""}${dayLabel(day)}`}><span aria-hidden="true">{new Date(`${day}T12:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short" })}</span><strong aria-hidden="true">{Number(day.slice(-2))}</strong><small aria-hidden="true">{new Date(`${day}T12:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short" })}</small></h3>
            <div className="agenda-day-content">
            {dayWork.map(item => workCard(item, day))}
            {status === "all" && dayAvailability.length > 0 && <details className="agenda-availability"><summary><CalendarDays size={17} aria-hidden="true" /><span>Team availability <small>{blocked.length} blocked · {preferred.length} prefer to work</small></span><ChevronDown size={16} aria-hidden="true" /></summary><div>{dayAvailability.map(item => <div className={`agenda-availability-entry ${item.kind}`} key={item.id}><Person id={item.userId} /><strong>{item.kind === "block" ? item.title : "Wants to work"}</strong><span>{item.allDay ? "Full day" : `${shortDate(item.start)} · ${timeRange(item)}`}{item.kind === "block" ? " · Blocked" : ""}</span>{item.note && <p>{item.note}</p>}</div>)}<Button variant="outline" onClick={onAvailability}>Manage availability</Button></div></details>}
            </div>
          </section>;
        })}
      </div>}
      <div className="agenda-sync"><span>{schedule.syncedAt ? `Calendar synced ${shortDate(schedule.syncedAt)} at ${time(schedule.syncedAt)} ET` : "Waiting for Calendar sync"}</span></div>
    </section>
    <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}><DialogContent presentation="sheet" className="agenda-filter-dialog"><DialogHeader><DialogTitle>Filters</DialogTitle><DialogDescription>Find bookings and focus on your team.</DialogDescription></DialogHeader>
      <div className="agenda-filter-fields">
        <label className="agenda-search"><Search size={17} aria-hidden="true" /><Input aria-label="Search schedule" placeholder="Search clients or bookings" type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <div className="app-field"><label htmlFor="schedule-person">Team member</label><AppSelect id="schedule-person" aria-label="Team member" value={employeeId} onValueChange={onEmployeeChange}><option value="all">Everyone</option>{TEAM.filter(person => roster?.visible(person.id) !== false).map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</AppSelect></div>
        <div className="app-field"><label htmlFor="schedule-status">Staffing status</label><AppSelect id="schedule-status" aria-label="Staffing status" value={status} onValueChange={value => setStatus(value as Status)} options={statusOptions.map(option => ({ value: option.id, label: `${option.label} (${counts[option.id]})` }))} /></div>
        {view !== "list" && <label className="calendar-availability-toggle"><input type="checkbox" checked={showAvailability} onChange={event => setShowAvailability(event.target.checked)} disabled={status !== "all" || bookingFilter !== "all"} />Show availability{(status !== "all" || bookingFilter !== "all") && <small>Choose All work and the All booking type to include time blocks.</small>}</label>}
        <IncludeInactive />
        <Button variant="ghost" className="agenda-manage-availability" onClick={() => { setFiltersOpen(false); onAvailability(); }}><CalendarDays size={17} aria-hidden="true" />Manage availability</Button>
      </div><div className="agenda-filter-footer"><Button variant="ghost" onClick={clearFilters} disabled={!hasFilters}>Clear filters</Button><Button onClick={() => setFiltersOpen(false)}>Show {work.length} {work.length === 1 ? "booking" : "bookings"}</Button></div>
    </DialogContent></Dialog>
    <Dialog open={dateOpen} onOpenChange={setDateOpen}><DialogContent className="agenda-jump-dialog"><DialogHeader><DialogTitle>Go to date</DialogTitle><DialogDescription>Choose a date or return to today.</DialogDescription></DialogHeader><Input aria-label="Jump to date" type="date" value={dateDraft} onChange={event => setDateDraft(event.target.value)} /><div className="agenda-filter-footer"><Button variant="outline" onClick={() => { setSelectedDay(today); setDateOpen(false); }}>Today</Button><Button disabled={!/^\d{4}-\d{2}-\d{2}$/.test(dateDraft)} onClick={() => { setSelectedDay(dateDraft); setDateOpen(false); }}>Go to date</Button></div></DialogContent></Dialog>
    <Dialog open={Boolean(focusedItem && focusedItem.kind !== "work")} onOpenChange={open => { if (!open) setFocused(null); }}><DialogContent className="calendar-event-dialog"><DialogHeader><DialogTitle>{focusedItem?.kind === "work" ? "Booking & team" : "Team availability"}</DialogTitle><DialogDescription>{focused ? dayLabel(focused.day) : ""}</DialogDescription></DialogHeader>
      <div className="calendar-event-body"><div className="schedule-dialog-feedback">{feedback}</div>
      {focusedItem?.kind === "work" ? workCard(focusedItem, focused!.day, true) : focusedItem && <div className="calendar-availability-detail"><Person id={focusedItem.userId} /><h3>{focusedItem.title}</h3><p>{focusedItem.allDay ? "Full day" : timeRange(focusedItem)}</p>{focusedItem.note && <p>{focusedItem.note}</p>}<Button variant="outline" onClick={() => { setFocused(null); onAvailability(); }}>Manage availability</Button></div>}
      </div>
    </DialogContent></Dialog>
    {history.length > 0 && <details className="schedule-panel agenda-history"><summary><span>Past offers & responses <small>{history.length}</small></span><ChevronDown size={17} aria-hidden="true" /></summary><div>{history.slice(0, 50).map(item => <div key={item.id}><Person id={item.employeeId} /><strong>{item.title}</strong><span>{shortDate(item.start)} · {time(item.start)}</span><span className={`schedule-status ${item.status}`}>{item.status === "pending" ? "No response" : item.status}</span></div>)}{history.length > 50 && <p className="schedule-small">Showing the latest 50 responses.</p>}</div></details>}
    <details className="agenda-help"><summary>Calendar & assignment details</summary><p>Assign work here or add the employee as a guest in Google Calendar. Calendar invitations sync here as invited, tentative, or accepted. Dashboard offers can be accepted in the app. Invitations sent only through Google Calendar are answered there. A green check with “Accepted in app” means the employee accepted a dashboard offer; those responses remain separate.</p><p>For studio rentals, open the Google Calendar event to see the same app response at the top of its description after the next sync. Syncing is scheduled every 5 minutes and can be delayed. This is a backup copy of the app response; Google’s guest RSVP check stays separate. Custom tasks stay here.</p><p>To reassign a booking, open Details, cancel the existing offer, then add the new person.</p></details>
  </div>;
}
