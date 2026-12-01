"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3 } from "lucide-react";
import { BookingTypeBadge } from "@/components/booking-type-badge";
import type { ScheduleEntry } from "@/lib/schedule-calendar-types";
import { agendaOnDay } from "@/lib/schedule-agenda.mjs";
import { calendarWeek } from "@/lib/schedule-calendar.mjs";
import { attachCalendarDaySwipe } from "@/lib/calendar-day-swipe.mjs";
import { addLocalDays, STUDIO_ZONE, studioLocal, TEAM } from "@/lib/team-schedule.mjs";

const offsetDay = (day: string, offset: number) => addLocalDays(`${day}T00:00`, offset).slice(0, 10);
const dateLabel = (day: string) => new Date(`${day}T12:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const time = (value: string) => new Date(value).toLocaleTimeString("en-US", { timeZone: STUDIO_ZONE, hour: "numeric", minute: "2-digit" });
const name = (id: string) => TEAM.find(person => person.id === id)?.name ?? id;

export function OwnerScheduleDay({ day, today, entries, onDay, onEvent, onPickDate, summary, toolbar }: {
  onPickDate?: () => void; summary?: string; toolbar?: ReactNode;
  day: string; today: string; entries: ScheduleEntry[]; onDay: (day: string) => void;
  onEvent: (item: ScheduleEntry, day: string) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null);
  const animation = useRef<Animation | null>(null);
  const navigate = useRef(onDay); navigate.current = onDay;
  useEffect(() => {
    const root = viewport.current, slider = track.current;
    if (!root || !slider) return;
    const cleanup = attachCalendarDaySwipe(root, {
      canStart: () => !animation.current,
      onMove: (x: number) => { slider.style.transform = `translate3d(${x}px,0,0)`; },
      onRelease: (direction: number, x: number) => {
        const finish = () => {
          animation.current?.cancel(); animation.current = null; slider.style.transform = "";
          if (direction) navigate.current(offsetDay(day, direction));
        };
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { finish(); return; }
        animation.current = slider.animate([
          { transform: `translate3d(${x}px,0,0)` },
          { transform: `translate3d(${-direction * root.clientWidth}px,0,0)` },
        ], { duration: 150, easing: "ease-out", fill: "forwards" });
        animation.current.onfinish = finish;
      },
    });
    return () => { cleanup(); animation.current?.cancel(); animation.current = null; slider.style.transform = ""; };
  }, [day]);

  function dayContents(date: string) {
    const items = (agendaOnDay(entries, date) as ScheduleEntry[]).slice().sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.id.localeCompare(b.id));
    if (!items.length) return <div className="calendar-day-empty"><CalendarDays size={26} aria-hidden="true" /><strong>No matching work</strong><p>No bookings or time blocks to show for {dateLabel(date)}.</p></div>;
    return <div className="calendar-day-cards">{items.map(item => {
      const isWork = item.kind === "work";
      const heading = isWork ? item.customer || item.title : `${name(item.userId)} · ${item.title}`;
      const status = isWork ? item.status === "confirmed" ? "Confirmed" : item.status === "pending" ? "Pending" : "Unassigned" : item.kind === "block" ? "Blocked" : "Available";
      const eventColor = isWork && item.employeeIds.length === 1 ? TEAM.find(person => person.id === item.employeeIds[0])?.color : undefined;
      const startsBefore = studioLocal(item.start).slice(0, 10) < date;
      const endsAfter = studioLocal(item.end).slice(0, 10) > date;
      const times = `${startsBefore ? "Continued · " : ""}${time(item.start)}–${time(item.end)}${endsAfter ? " · next day" : ""}`;
      return <button type="button" className={`calendar-day-card ${item.kind}`} key={item.id} style={{ "--day-person-color": eventColor ?? (item.kind === "block" ? "#71717a" : "#d4d4d8") } as CSSProperties} aria-label={`${heading}. ${times}. ${status}. Open details.`} onClick={() => onEvent(item, date)}>
        <span className="calendar-day-card-top">{isWork && item.appointment ? <BookingTypeBadge booking={item.appointment} /> : <span className="calendar-day-kind">{isWork ? "Studio Tasks" : item.kind === "block" ? "Time Block" : "Wants to Work"}</span>}<span className={`calendar-day-status ${isWork ? item.status : item.kind}`}>{status === "Confirmed" ? <Check size={13} aria-hidden="true" /> : status === "Pending" ? <Clock3 size={13} aria-hidden="true" /> : null}{status}</span></span>
        <strong className="calendar-day-card-title">{heading}</strong>
        <span className="calendar-day-card-time">{times}</span>
        {isWork && item.customer && <span className="calendar-day-service">{item.title}</span>}
        {isWork && item.employeeIds.length > 0 && <span className="calendar-day-people">{item.employeeIds.map(name).join(", ")}</span>}
      </button>;
    })}</div>;
  }

  return <section className="calendar-day-agenda" aria-label="Daily schedule">
    <div className="calendar-day-heading"><button type="button" aria-label="Previous day" onClick={() => onDay(offsetDay(day, -1))}><ChevronLeft size={20} /></button><div aria-live="polite" aria-atomic="true"><h3>{onPickDate ? <button type="button" className="calendar-day-date" aria-label={`Change date, ${dateLabel(day)}`} onClick={onPickDate}>{dateLabel(day)}<CalendarDays size={15} aria-hidden="true" /></button> : dateLabel(day)}</h3><span>{summary ?? `${day === today ? "Today · " : ""}Eastern Time`}</span></div><button type="button" aria-label="Next day" onClick={() => onDay(offsetDay(day, 1))}><ChevronRight size={20} /></button></div>
    <div className="calendar-day-strip" role="group" aria-label="Choose day">{(calendarWeek(day) as string[]).map(date => <button type="button" key={date} aria-label={dateLabel(date)} aria-pressed={date === day} aria-current={date === today ? "date" : undefined} onClick={() => onDay(date)}><span>{new Date(`${date}T12:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short" })}</span><strong>{Number(date.slice(-2))}</strong></button>)}</div>
    {toolbar}
    <p className="sr-only">Swipe left or right to change days</p>
    <div className="calendar-day-viewport" data-sidebar-swipe="ignore" ref={viewport} role="region" aria-label="Daily bookings. Swipe left for the next day, right for the previous day." tabIndex={0} onKeyDown={event => { if (event.target !== event.currentTarget || !["ArrowLeft", "ArrowRight"].includes(event.key)) return; event.preventDefault(); onDay(offsetDay(day, event.key === "ArrowLeft" ? -1 : 1)); }}>
      <div className="calendar-day-track" ref={track}>{[-1, 0, 1].map(offset => <div key={offset} className={`calendar-day-page${offset === 0 ? " is-current" : ""}`} style={{ left: `${offset * 100}%` }} aria-hidden={offset !== 0 || undefined} inert={offset !== 0} data-day={offsetDay(day, offset)}>{dayContents(offsetDay(day, offset))}</div>)}</div>
    </div>
  </section>;
}
