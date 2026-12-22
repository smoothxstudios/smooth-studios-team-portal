"use client";

import { useState } from "react";
import { Building2, ChevronDown, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PERSONAL_RENTAL_MINUTES, personalRentalQuote, personalRentalStarts } from "@/lib/personal-rentals.mjs";
import { TEAM_RATE_DISCOUNT_CENTS } from "@/lib/team-rental-policy.mjs";
import type { PersonalRental, TeamSchedule } from "@/lib/team-api";
import { date, money, personName, time, type ScheduleMutation } from "./shared";

type Props = { schedule: TeamSchedule; busy: boolean; mutate: ScheduleMutation; now: number };
const labels = { pending: "Requested", approved: "Waiting for Acuity", booked: "Booked", declined: "Declined", changed: "Booking changed or canceled" };
const duration = (minutes: number) => minutes === 30 ? "30 min" : minutes / 60 + (minutes === 60 ? " hour" : " hours");

function RentalRow({ item, owner, busy, mutate, now }: Pick<Props, "busy" | "mutate" | "now"> & { item: PersonalRental; owner: boolean }) {
  const minutes = (Date.parse(item.end) - Date.parse(item.start)) / 60000;
  const change = (action: string) => void mutate("/personal-rentals", { id: item.id, action });
  const book = owner && item.status === "approved";
  const waiting = item.status === "pending";
  return <section className="personal-rental-row">
    <div><strong>{owner ? personName(item.employeeId) : "Studio A"}</strong><span>{labels[item.status]}</span></div>
    <p>{date(item.start)} · {time(item.start)}–{time(item.end)} ET</p>
    {item.status !== "changed" && item.status !== "declined" &&
      <p>{money(item.priceCents)} rental − {money(TEAM_RATE_DISCOUNT_CENTS)} discount · <b>{money(item.priceCents - TEAM_RATE_DISCOUNT_CENTS)} from pay</b></p>}
    {owner && !item.active && <p role="alert">Check team access and the booking email before proceeding.</p>}
    {book && item.active && <>
      <p>In Acuity, add <b>{minutes === 30 ? "Quick Studio Rental (Studio A)" : "Studio A Rental"}</b>{minutes > 60 && " + Add Time (" + (minutes - 60) + " min)"} at this exact time for <strong>{item.email}</strong>.</p>
      <p>Collect $0 now. Leave the regular price unpaid or set this appointment alone to $0. Skip coupons. The next calendar sync will match the booking and remove it from this list.</p>
    </>}
    {item.status === "changed" && <p>Check the booking with {owner ? personName(item.employeeId) : "Smooth"} before making another request.</p>}
    {(waiting || book) && <div>
      {owner && waiting && <Button disabled={busy || !item.active || Date.parse(item.start) <= now} onClick={() => change("approve")}>Approve request</Button>}
      {book && item.active && <Button asChild><a target="_blank" rel="noopener noreferrer" href="https://secure.acuityscheduling.com/home.php">Open Acuity <ExternalLink size={15}/></a></Button>}
      <Button variant="outline" disabled={busy} onClick={() => change(owner ? "decline" : "withdraw")}>{owner ? "Decline" : "Withdraw"}</Button>
    </div>}
  </section>;
}

export function PersonalRentals({ schedule, owner, busy, mutate, now }: Props & { owner: boolean }) {
  const data = schedule.personalRentals;
  const calendar = schedule.studioCalendar;
  const today = calendar?.today ?? "";
  const [selected, setSelected] = useState("");
  const day = selected < today ? today : selected;
  const [minutes, setMinutes] = useState(60);
  const [start, setStart] = useState("");
  if (!data || (owner ? !data.requests.length : !data.canRent && !data.requests.length)) return null;
  const rows = data.requests.map(item => <RentalRow key={item.id} {...{item, owner, busy, mutate, now}} />);
  if (owner) return <article className="schedule-panel personal-rentals">
    <h3>Personal studio rentals <span className="schedule-count">{data.requests.length}</span></h3>
    <p className="schedule-small">Approve here, then book Studio A in Acuity. Approval alone leaves the time open and creates no deduction.</p>
    {rows}
  </article>;
  const fresh = calendar?.complete && now - Date.parse(calendar.syncedAt ?? "") <= 7200000;
  const slots = fresh ? personalRentalStarts(calendar.bookings, day, minutes, now).filter(value =>
    !data.requests.some(r => ["pending","approved"].includes(r.status) && Date.parse(value) < Date.parse(r.end) && Date.parse(value) + minutes * 60000 > Date.parse(r.start))) : [];
  const quote = personalRentalQuote(minutes)!;
  const ready = slots.includes(start);
  const request = async () => {
    if (ready && await mutate("/personal-rentals", {action:"request", start, minutes, deductionCents: quote.deductionCents})) setStart("");
  };
  return <details className="panel personal-rentals">
    <summary><Building2 size={18}/>Rent Studio A{data.requests.length > 0 && <span className="schedule-count">{data.requests.length}</span>}<ChevronDown size={18}/></summary>
    {rows}
    {data.canRent && (fresh ? <section className="personal-rental-form">
      <p>Choose a time for your own rental. Smooth confirms it in Acuity.</p>
      <div className="personal-rental-fields">
        <label>Date<input aria-label="Personal rental date" type="date" min={today} max={calendar.lastDay} value={day} disabled={busy}
          onChange={event => {setSelected(event.target.value); setStart("");}} /></label>
        <label>Length<select disabled={busy} value={minutes} onChange={event => {setMinutes(Number(event.target.value)); setStart("");}}>
          {PERSONAL_RENTAL_MINUTES.map(value => <option key={value} value={value}>{duration(value)}</option>)}
        </select></label>
      </div>
      <label>Start time · Eastern<select disabled={busy || !slots.length} value={ready ? start : ""} onChange={event => setStart(event.target.value)}>
        <option disabled value="">{slots.length ? "Select an open time" : "No openings for this length"}</option>
        {slots.map(value => <option key={value} value={value}>{time(value)}–{time(new Date(Date.parse(value) + minutes * 60000).toISOString())}</option>)}
      </select></label>
      <dl aria-live="polite">
        <div><dt>Regular rental</dt><dd>{money(quote.priceCents)}</dd></div>
        <div><dt>Employee discount</dt><dd>−{money(quote.discountCents)}</dd></div>
        <div><dt>Due today</dt><dd>{money(0)}</dd></div>
        <div><dt>From your paycheck</dt><dd>{money(quote.deductionCents)}</dd></div>
      </dl>
      <p>The deduction applies after your rental ends. Canceled bookings cost you $0. Wait for Acuity confirmation before coming in.</p>
      <Button disabled={busy || !ready} onClick={() => void request()}>Request Studio A</Button>
    </section> : <p className="schedule-small">Open times will appear after the next calendar sync.</p>)}
  </details>;
}
