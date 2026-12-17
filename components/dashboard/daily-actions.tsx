"use client";
import { VaultUploadLink } from "@/components/vault-upload-link";
import { canUploadContent } from "@/lib/vault-upload.mjs";
import { BookingTypeBadge } from "@/components/booking-type-badge";
import { useId, useState, type ReactNode } from "react";
import { useClock } from "@/lib/use-clock";
import { studioLocal, TEAM } from "@/lib/team-schedule.mjs";
import { ArrowRight, ChevronDown, ChevronRight, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PersonLabel } from "./person-label";
import { ownerDailyWork, dailyWorkPreview, creativeNextActions } from "@/lib/daily-actions.mjs";
import { formatDate, formatTime } from "@/lib/dashboard-presentation";
import type { TeamSchedule } from "@/lib/team-api";
import type { WorkEntry } from "@/lib/schedule-calendar-types";
import type { CreativeAssignment, CreativeWorkState } from "@/lib/use-creative-work";

function HomeAgendaRow({ item, now, showDate = false, onOpen }: {
  item: WorkEntry; now: number; showDate?: boolean; onOpen: (item: WorkEntry) => void;
}) {
  const ended = Date.parse(item.end) <= now;
  const live = !ended && Date.parse(item.start) <= now;
  const action = !ended && (item.status === "unassigned" ? "Assign crew" : item.pendingIds.length ? "Review responses" : "");
  const crew = item.employeeIds.map(id => TEAM.find(person => person.id === id)?.name ?? id);
  const details = [live ? "In progress" : ended ? "Ended" : "", action, crew.join(", "), item.customer && item.title].filter(Boolean).join(" · ");
  return <><button type="button" className="daily-action-row home-agenda-row" onClick={() => onOpen(item)}>
    <time dateTime={item.start}>{formatTime(item.start)}{showDate && <small>{formatDate(item.start, true)}</small>}</time>
    {item.appointment ? <BookingTypeBadge booking={item.appointment} iconOnly /> : <span className="home-shift-icon"><ClipboardList size={16} aria-hidden="true" /><span className="sr-only">Shift</span></span>}
    <span className="home-agenda-description"><strong>{item.customer || item.title}</strong>{details && <small>{details}</small>}</span>
    <ChevronRight size={16} aria-hidden="true" />
  </button>
    {item.appointment && canUploadContent(item.appointment, now) &&
      <VaultUploadLink appointmentId={item.appointment.id} start={item.appointment.start} />}
  </>;
}

export function OwnerDailyActions({ schedule, loading, onOpen, onSchedule }: { schedule: TeamSchedule | null; loading: boolean; onOpen: (item: WorkEntry) => void; onSchedule: () => void }) {
  const now = useClock();
  const day = studioLocal(now).slice(0, 10);
  const [expandedDay, setExpandedDay] = useState("");
  const listId = useId();
  const expanded = expandedDay === day;
  const work = schedule ? ownerDailyWork(schedule, now) : { today: [], pending: [], unassigned: [] };
  const todayIds = new Set(work.today.map((item: WorkEntry) => item.id));
  const futurePending = work.pending.filter((item: WorkEntry) => !todayIds.has(item.id));
  const futureUnassigned = work.unassigned.filter((item: WorkEntry) => !todayIds.has(item.id));
  const preview = dailyWorkPreview(work.today, now);
  const staffingCount = futurePending.length + futureUnassigned.length;
  return <article className="panel daily-action-list home-agenda">
    <div className="panel-heading"><h2>Today’s action list</h2><Button variant="ghost" onClick={onSchedule}>Schedule<ArrowRight size={16} /></Button></div>
    {loading && !schedule ? <p role="status">Checking today’s work…</p> : !schedule ? <p>Today’s work couldn’t load. Use Try again above.</p> : <>
      <div id={listId}>
        {(expanded ? work.today : preview).map((item: WorkEntry) => <HomeAgendaRow key={item.id} item={item} now={now} onOpen={onOpen} />)}
        {!work.today.length && <p className="daily-empty">No rentals or assignments today.</p>}
      </div>
      {preview.length < work.today.length && <button type="button" className="home-agenda-disclosure" aria-expanded={expanded} aria-controls={listId} onClick={() => setExpandedDay(expanded ? "" : day)}>
        {expanded ? "Show less" : "View full day (" + work.today.length + ")"}<ChevronDown size={16} aria-hidden="true" />
      </button>}
      {staffingCount > 0 && <details className="home-agenda-staffing">
        <summary className="home-agenda-disclosure">Upcoming staffing ({staffingCount})<ChevronDown size={16} aria-hidden="true" /></summary>
        {[{ entries: futurePending, label: "Upcoming responses" }, { entries: futureUnassigned, label: "Upcoming work needing crew" }].map(({ entries, label }) => {
          return entries.length > 0 && <section key={label}><h3>{label} · {entries.length}</h3>
            {entries.slice(0, 3).map((item: WorkEntry) => <HomeAgendaRow key={item.id} item={item} now={now} onOpen={onOpen} showDate />)}
            {entries.length > 3 && <Button variant="ghost" onClick={onSchedule}>Open schedule</Button>}
          </section>;
        })}
      </details>}
    </>}
  </article>;
}

export function CreativeActionList({ state, isOwner, onOpen, children }: { state: CreativeWorkState; isOwner: boolean; onOpen: (id?: string) => void; children?: ReactNode }) {
  const items = creativeNextActions(state.items, isOwner) as CreativeAssignment[];
  if (!items.length && !children && !state.loading && !state.error) return null;
  return <article className="panel daily-action-list"><div className="panel-heading"><h2>{isOwner ? "Needs your decision" : "Work to do"}</h2><Button variant="ghost" onClick={() => onOpen()}>All work<ArrowRight size={16} /></Button></div>
    {state.loading && <p role="status">Checking work…</p>}{state.error && <p role="alert">Work couldn’t load. <button onClick={() => void state.refresh()}>Try again</button></p>}
    {items.slice(0, 5).map(item => <button className="daily-action-row" key={item.id} onClick={() => onOpen(item.id)}><span className="daily-action-copy"><strong>{item.title}</strong>{isOwner && <PersonLabel id={item.employeeId} />}<small>Due {formatDate(item.dueAt, true)} · {formatTime(item.dueAt)}</small><span className="daily-next-step">{isOwner ? item.status === "submitted" ? "Review submission" : "Awaiting acceptance · view assignment" : item.status === "offered" ? "Accept assignment" : item.status === "revision" ? "Review feedback & submit work" : "Submit work"}</span></span><ChevronRight size={18} /></button>)}
    {items.length > 5 && <Button variant="ghost" onClick={() => onOpen()}>View all {items.length} assignments</Button>}{children}
  </article>;
}
