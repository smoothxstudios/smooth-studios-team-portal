"use client";

import { BriefcaseBusiness, Building2, CalendarDays, Camera, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { attachCalendarDaySwipe } from "@/lib/calendar-day-swipe.mjs";
import { studioCalendarDay } from "@/lib/studio-calendar.mjs";
import type { RentalWorkRequest, StudioCalendarData, StudioCalendarEntry, TeamSchedule } from "@/lib/team-api";
import { addLocalDays, studioLocal } from "@/lib/team-schedule.mjs";
import { useClock } from "@/lib/use-clock";
import { date, personName, time, type ScheduleMutation } from "./shared";

const roomNames = { A: "Studio A", B: "Studio B", both: "Studios A & B", unknown: "Room unconfirmed", offsite: "Off-site", team: "Studio team" };
const kindNames = { rental: "Studio rental", photoshoot: "Photoshoot", other: "Booking", busy: "Studio hold", shift: "Studio shift" };
const requestLabels = { pending: "Awaiting approval", declined: "Request declined", closed: "Request closed", offered: "Offer sent to you", assigned: "Confirmed" };
const eventIcons = { rental: Building2, photoshoot: Camera, other: CalendarDays, busy: CalendarDays, shift: BriefcaseBusiness };

export function StudioCalendar({ calendar, busy, mutate }: {
  calendar: StudioCalendarData; busy: boolean; mutate: ScheduleMutation;
}) {
  const now = useClock();
  const today = studioLocal(now).slice(0, 10);
  const [selectedDay, setDay] = useState(today);
  const day = selectedDay < today ? today : selectedDay;
  const [selected, setSelected] = useState<StudioCalendarEntry | null>(null);
  const viewport = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null);
  const fresh = calendar.complete && now - Date.parse(calendar.syncedAt ?? "") <= 2 * 3600_000;
  const navigate = (value: string) => {
    if (!busy && value >= today && value <= calendar.lastDay) { setDay(value); setSelected(null); }
  };
  const offset = (days: number) => addLocalDays(day + "T00:00", days).slice(0, 10);
  useEffect(() => {
    const root = viewport.current, content = list.current;
    if (!root || !content) return;
    return attachCalendarDaySwipe(root, {
      canStart: () => !busy,
      onMove: (x: number) => { content.style.transform = x ? "translateX(" + x + "px)" : ""; },
      onRelease: (direction: number) => {
        content.style.transform = "";
        const next = addLocalDays(day + "T00:00", direction).slice(0, 10);
        if (direction && next >= today && next <= calendar.lastDay) { setDay(next); setSelected(null); }
      },
    });
  }, [busy, calendar.lastDay, day, today]);
  const { bookings, rooms } = studioCalendarDay(calendar.bookings, day);
  return <article className="schedule-panel studio-calendar">
    <header className="studio-calendar-heading"><h3>Studio calendar</h3><button type="button" disabled={busy || day === today} onClick={() => navigate(today)}>Today</button></header>
    <div className="studio-calendar-nav">
      <Button variant="outline" size="icon" aria-label="Previous day" disabled={busy || day <= today} onClick={() => navigate(offset(-1))}><ChevronLeft /></Button>
      <input aria-label="Studio calendar date" type="date" value={day} min={today} max={calendar.lastDay} disabled={busy} onChange={event => navigate(event.target.value)} />
      <Button variant="outline" size="icon" aria-label="Next day" disabled={busy || day >= calendar.lastDay} onClick={() => navigate(offset(1))}><ChevronRight /></Button>
    </div>
    <div className="studio-calendar-viewport" ref={viewport} data-sidebar-swipe="ignore"><div ref={list}>
      <h4>Bookings</h4>
      {!bookings.length && <p className="schedule-small">{fresh ? "No bookings scheduled." : "No bookings in the last update."}</p>}
      {bookings.map((item: StudioCalendarEntry, index: number) => {
        const Icon = eventIcons[item.kind];
        const requestable = Boolean(item.id && item.request === "open" && fresh && Date.parse(item.start) > now);
        const expanded = requestable && selected !== null && selected.id === item.id && selected.start === item.start && selected.end === item.end;
        const startsEarlier = studioLocal(Date.parse(item.start)).slice(0, 10) < day;
        const endsLater = studioLocal(Date.parse(item.end)).slice(0, 10) > day;
        const times = startsEarlier && endsLater ? "All day" : startsEarlier ? "Until " + time(item.end)
          : time(item.start) + "–" + time(item.end) + (endsLater ? " next day" : "");
        const content = <><Icon size={18} aria-hidden="true" className={"studio-calendar-icon booking-type-" + item.kind} /><span><strong>{kindNames[item.kind]}</strong><small>{roomNames[item.room]} · {times}</small></span></>;
        return <div className="studio-calendar-entry" key={item.id ?? [item.start,item.end,index].join("-")}>
          {requestable ? <button type="button" className="studio-calendar-row" aria-expanded={expanded} disabled={busy} onClick={() => setSelected(expanded ? null : item)}>
            {content}<span className="studio-request-label">Unassigned <ChevronRight size={15} /></span>
          </button> : <div className="studio-calendar-row">{content}{item.request && item.request !== "open" && <small className="studio-request-label">{requestLabels[item.request]}</small>}</div>}
          {expanded && <div className="studio-calendar-confirm"><Button disabled={busy} onClick={async () => {
            if (await mutate("/rental-work-requests", { appointmentId: item.id, start: item.start, end: item.end })) setSelected(null);
          }}>{busy ? "Sending…" : "Request to work this rental"}</Button></div>}
        </div>;
      })}
      <h4>Open time</h4>
      {fresh ? <><div className="studio-room-gaps">{rooms.map(({ room, gaps }) => <section key={room}>
        <strong>Studio {room}</strong>
        {gaps.length ? <ul>{gaps.map(gap => <li key={gap.start}>{time(gap.start)}–{time(gap.end)}</li>)}</ul> : <p>No open time</p>}
      </section>)}</div>
      {bookings.some((item: StudioCalendarEntry) => item.room === "unknown") && <p className="schedule-small">Bookings with an unconfirmed room are excluded from both rooms’ open time.</p>}</> :
      <p className="schedule-small" role="status">Open times and new requests will appear after the next studio calendar sync.</p>}
    </div></div>
    {calendar.syncedAt && <small className="studio-calendar-sync">Eastern time · Synced {date(calendar.syncedAt)} at {time(calendar.syncedAt)}</small>}
  </article>;
}

export function RentalRequestList({ requests, schedule, busy, onReview, onDecline }: {
  requests: RentalWorkRequest[]; schedule: TeamSchedule; busy: boolean;
  onReview: (item: RentalWorkRequest) => void; onDecline: (item: RentalWorkRequest) => void;
}) {
  if (!requests.length) return null;
  return <section className="schedule-panel studio-requests"><h3>Rental work requests <span className="schedule-count">{requests.length}</span></h3>
    {requests.map(item => {
      const booking = schedule.appointments.find(a => a.id === item.appointmentId);
      return <div className="studio-request-review" key={item.appointmentId + "/" + item.employeeId}>
      <span><strong>{personName(item.employeeId)}</strong><small>{booking?.customer ? booking.customer + " · " : ""}{booking?.title} · {date(item.start)} · {time(item.start)}–{time(item.end)}</small></span>
      <div><Button variant="outline" disabled={busy} onClick={() => onReview(item)}>Review request</Button><Button variant="ghost" disabled={busy} onClick={() => onDecline(item)}>Decline</Button></div>
    </div>;
    })}
  </section>;
}
