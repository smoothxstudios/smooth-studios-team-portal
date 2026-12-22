"use client";
import { useMemo, useState } from "react";
import { ChevronDown, ReceiptText, Search, SlidersHorizontal } from "lucide-react";
import { AppSelect } from "@/components/ui/app-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppointmentUpload } from "@/components/vault-upload-link";
import { useClock } from "@/lib/use-clock";
import { appointmentAudit, filterAudit, allBookings, type PayLine, type AuditRow, type AuditFilters } from "@/lib/appointment-audit";
import { dollars, formatDate, formatTime, type PaymentFilter } from "@/lib/dashboard-presentation";
import type { Employee, PayrollState, Rental, UnpricedAppointment } from "@/lib/dashboard-types";
import { rentalChargeTerms, usesTeamRate } from "@/lib/team-rental-policy.mjs";
import { PaymentAmount } from "./rental-table";

const cash = (cents:number) => dollars(cents,true);
const customerLabels: Record<string,string> = {
  paid:"Client paid", acuity:"Paid in Acuity · Partial Stripe match", review:"Review balance", deposit:"Deposit paid", pending:"Awaiting payment",
  cancelled:"Cancelled", "team-rental":"Team rental", unpriced:"Price missing"
};
const staffLabels: Record<string,string> = {
  owed:"Still owed", covered:"Covered", waiting:"Awaiting client", upcoming:"Estimate", cancelled:"Cancelled", check:"Review pay"
};
const pageSize = 40;
function Assignment({ line }: { line: PayLine }) {
  const l = line;
  return <div className="audit-assignment">
    <div className="audit-person"><strong>{l.name}</strong>
      <span>{l.missing ? "Rate or price needed" : l.rate}</span>
    </div>
    <div className="audit-amount">
      <strong>{l.missing || l.mismatch ? "Review" : cash(l.state === "cancelled" ? 0 : l.amount)}</strong>
      <span data-state={l.state}>{l.state === "owed" ? cash(l.owed)+" owed" : staffLabels[l.state]}</span>
    </div>
    {l.mismatch && <p className="audit-warning">The saved payment and booking disagree. Check Payouts before paying.</p>}
    {(l.booked > 0 || l.parts.length > 0) && <details className="audit-receipts">
      <summary>{cash(l.booked)} covered{l.partial ? " · Partial" : ""}<ChevronDown size={14}/></summary>
      {l.parts.map(({receipt,cents,withheld})=><div key={receipt.id}>
        <b>{cash(cents)}</b> · {formatDate(receipt.recordedAt)} · {receipt.method || "Recorded payment"}
        {withheld > 0 && <span>Includes {cash(withheld)} in rental deductions</span>}
        {receipt.depositDate && !receipt.depositConfirmedAt && <span>Deposit unconfirmed</span>}
      </div>)}
      {l.advance > 0 && <div>{cash(l.advance)} covered by advance</div>}
      {!l.parts.length && l.booked > l.advance && <div>Prior payment · See Payouts for history</div>}
      {l.deduction > 0 && !l.parts.some(p=>p.withheld>0) && <div>Includes {cash(l.deduction)} in rental deductions</div>}
    </details>}
  </div>;
}

export function AuditItem({ row, now, onOpen, onReview }: {
  row: AuditRow; now:number; onOpen:(id:string)=>void; onReview:(id:string)=>void;
}) {
  const { r, lines, personal } = row;
  const terms = personal && !row.cancelled && usesTeamRate(r) && r.priceCents !== null ? rentalChargeTerms(r) : null;
  return <li className="audit-booking">
    <div className="audit-info">
      <span className="audit-when">{formatDate(r.start)} · {formatTime(r.start)}–{formatTime(r.end)}</span>
      <button className="audit-title" type="button" onClick={()=>onOpen(r.id)} aria-label={`Open appointment for ${r.customer || r.title} on ${formatDate(r.start)} at ${formatTime(r.start)}`}>{r.customer || "Open appointment"}</button>
      <span>{r.title}</span>
      {row.extras && lines.some(l=>l.rate.includes("%")) && <span className="audit-extra">Commission uses the full booking price</span>}
      <div className="audit-actions"><button onClick={()=>onOpen(r.id)}>Open appointment</button>
        <AppointmentUpload booking={r} now={now} compact/></div>
    </div>
    <div className="audit-client">
      <span className="audit-mini">{terms ? "Regular price" : "Client price"}</span>
      {r.priceCents !== null && <PaymentAmount rental={r} showDetails/>}
      <span className="audit-tag" data-state={row.payment}>{customerLabels[row.payment]}</span>
      {row.payment==="review" && r.priceCents!==null && !r.paymentNeedsReview && !r.stripePayment?.disputed && (!r.acuityReview || r.acuityReview==="verify") && <p className="audit-warning">{row.splitPayment ? "Calendar shows full payment. " : ""}Check Acuity for cash or other payments.</p>}
      {r.priceCents!==null && r.acuityReview==="refund" && <p className="audit-warning">Check for a replacement payment before confirming this balance.</p>}
      {row.payment==="review" && r.priceCents!==null && !r.stripePayment?.disputed && <button onClick={()=>onReview(r.id)}>Review payment</button>}
    </div>
    <div className="audit-people">
      <span className="audit-mini">Assigned team · Pay</span>
      {personal && <div className="audit-renter">
        <strong>{personal.name} · Personal rental</strong>
        <span>No commission for the renter</span>
        {terms && r.priceCents !== null && !r.rentalDeductionWaived && <span>{cash(terms.discountCents)} discount{terms.creditCents > 0 && " · " + cash(terms.creditCents) + " paid"} · <b>{cash(terms.amountCents)} {row.future ? "estimated" : "deduction"}</b></span>}
        {personal.charge && <span>{cash(personal.charge.appliedCents)} deducted · {cash(personal.charge.outstandingCents)} left</span>}
        {personal.review && <p className="audit-warning">{personal.overlap ? "Possible "+cash(personal.overlap)+" overlap. Check online payments and certificates against the deduction." : "Review this deduction in Payouts."}</p>}
      </div>}
      {lines.map(l=><Assignment key={l.person} line={l}/>)}
      {!lines.length && !personal && <span>{r.ownerAccepted ? "Owner only" : "Unassigned"}</span>}
      {lines.length > 1 && <div className="audit-sum">Combined pay <b>{lines.some(l=>l.missing||l.mismatch) ? "Review" : cash(row.cancelled ? 0 : lines.reduce((s,l)=>s+l.amount,0))}</b></div>}
    </div>
  </li>;
}

export function AppointmentAudit({ rentals, unpriced, employees, payroll, error, payment, setPayment, onOpen, onReview, onPayment }: {
  rentals: Rental[]; unpriced?: UnpricedAppointment[]; employees: Employee[]; payroll?: PayrollState; error?:string;
  payment:PaymentFilter; setPayment:(v:PaymentFilter)=>void; onOpen:(id:string)=>void; onReview:(id:string)=>void; onPayment?:()=>void;
}) {
  const now = useClock();
  const [filters,setFilters] = useState(allBookings);
  const [limit,setLimit] = useState(pageSize);
  const update = (next:Partial<AuditFilters>) => { setFilters(f=>({...f,...next})); setLimit(pageSize); };
  const rows = useMemo(()=>appointmentAudit([...rentals,...(unpriced??[])],employees,payroll,now),[rentals,unpriced,employees,payroll,now]);
  const categories = useMemo(()=>Array.from(new Map(rows.map(r=>[r.category.id,r.category.label])),([value,label])=>({value,label})),[rows]);
  const {selected,totals} = useMemo(()=>filterAudit(rows,{...filters,payment}),[rows,filters,payment]);
  const invalid=!!(filters.from && filters.to && filters.from>filters.to);
  const filtered=payment!=="all" || Object.keys(allBookings).some(k=>filters[k as keyof AuditFilters]!==allBookings[k as keyof AuditFilters]);
  const money = [
    ["Earned",totals.earned],["Already covered",totals.covered],["Still owed",totals.owed],["Awaiting client",totals.waiting]
  ] as const;
  return <article className="panel page-panel appointment-audit">
    <div className="panel-heading page-heading">
      <div><h2>All appointments</h2><p aria-live="polite">{selected.length} of {rows.length} bookings · {totals.assignments} assignments</p></div>
      {onPayment && <Button onClick={onPayment} size="sm" variant="outline"><ReceiptText size={15}/> Record payment received</Button>}
    </div>
    <div className="audit-tools">
      <div className="audit-filters">
        <label className="audit-search"><Search size={16}/><Input type="search" aria-label="Search appointments" placeholder="Client, service or team member" value={filters.query} onChange={e=>update({query:e.target.value})}/></label>
        <AppSelect aria-label="Assigned team member" value={filters.person} onValueChange={person=>update({person})}
          options={[{value:"all",label:"All team members"},...employees.map(e=>({value:e.id,label:e.name})),{value:"unassigned",label:"Unassigned"}]}/>
        <AppSelect aria-label="Team pay status" value={filters.pay} onValueChange={pay=>update({pay})}
          options={[{value:"all",label:"All pay statuses"},{value:"owed",label:"Still owed"},{value:"partial",label:"Partly covered"},
            {value:"covered",label:"Fully covered"},{value:"waiting",label:"Awaiting client"},{value:"check",label:"Review pay"},{value:"extras",label:"Add-ons & fees"},{value:"upcoming",label:"Upcoming estimates"}]}/>
      </div>
      <div className="audit-filter-actions">
        <details className="audit-range" open={payment!=="all" || undefined}>
          <summary><SlidersHorizontal size={15}/> Dates &amp; filters{filters.from||filters.to ? ` · ${[filters.from,filters.to].filter(Boolean).join(" – ")}` : ""}<ChevronDown size={14}/></summary>
          <div>
            <label>From<Input type="date" max={filters.to||undefined} value={filters.from} onChange={e=>update({from:e.target.value})}/></label>
            <label>Through<Input type="date" min={filters.from||undefined} value={filters.to} onChange={e=>update({to:e.target.value})}/></label>
            <label>Category<AppSelect aria-label="Filter appointments by category" value={filters.category} onValueChange={category=>update({category})} options={[{value:"all",label:"All categories"},...categories]}/></label>
            <label>Client payment<AppSelect aria-label="Filter appointments by payment status" value={payment} onValueChange={v=>{setPayment(v as PaymentFilter);setLimit(pageSize)}}
              options={[{value:"all",label:"All payments"},...Object.entries(customerLabels).map(([value,label])=>({value,label}))]}/></label>
          </div>
          <p>Both dates are included. Appointments use their end time in Tallahassee.</p>
        </details>
        {filtered && <button className="audit-clear" onClick={()=>{update(allBookings);setPayment("all")}}>Clear filters</button>}
      </div>
      {invalid && <p role="alert">Choose an end date on or after the start date.</p>}
      {error && <p role="alert">{error}</p>}
      {!payroll?.earnings && <p role="status">Showing appointment estimates until payroll balances load. Check Payouts before paying.</p>}
    </div>
    {!invalid && <><dl className="audit-totals">{money.map(([label,amount])=><div key={label}><dt>{label}</dt><dd>{cash(amount)}</dd></div>)}</dl>
      <div className="audit-note">Appointment earnings only. Covered includes recorded payments, advances and rental offsets. Check Payouts for net pay.
        {totals.estimate>0 && <span> Upcoming estimates · {cash(totals.estimate)}</span>}
        {totals.review>0 && filters.pay!=="check" && <button onClick={()=>update({pay:"check"})}>Review pay ({totals.review})</button>}
      </div>
      {!selected.length ? <p className="audit-empty">No appointments match these filters.</p> :
        <><div className="audit-columns" aria-hidden="true"><span>Appointment</span><span>Client price</span><span>Assigned team · Pay</span></div>
          <ul>{selected.slice(0,limit).map(row=><AuditItem key={row.r.id} row={row} now={now} onOpen={onOpen} onReview={onReview}/>)}</ul>
          {limit<selected.length && <div className="audit-more"><Button variant="outline" onClick={()=>setLimit(n=>n+pageSize)}>Show more · {selected.length-limit} remaining</Button></div>}</>}
    </>}
  </article>;
}
