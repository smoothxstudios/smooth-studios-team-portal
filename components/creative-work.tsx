"use client";
import { IncludeInactive, useTeamRoster } from "@/components/team-roster";
import { ConfirmationRow, AppSelect } from "@/components/ui/app-controls";
import { PersonLabel } from "@/components/dashboard/person-label";
import { ManualPayEditor } from "@/components/manual-pay-editor";
import { MoreOptions } from "@/components/dashboard/more-options";

import { useEffect, useState } from "react";
import { ArrowUpRight, Check, ClipboardList, Copy, ChevronDown, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CREATIVE_STATUS, creativeEarningDate, creativeEarnings, creativeOwed, creativePaid, moneyInputCents } from "@/lib/creative-work.mjs";
import { studioLocal, TEAM } from "@/lib/team-schedule.mjs";
const teamAccent = (id: string) => TEAM.find(member => member.id === id)?.color ?? "#242428";
import type { Employee } from "@/lib/dashboard-types";
import type { CreativeAssignment, CreativeWorkState } from "@/lib/use-creative-work";

const dollars = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const date = (value: string) => new Date(value).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const workDate = (value: string) => new Date(value).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" });
const name = (id: string) => TEAM.find(member => member.id === id)?.name ?? id;
const splitLinks = (value: string) => value.split(/\n/).map(link => link.trim()).filter(Boolean);
const openStatuses = ["offered", "accepted", "revision", "submitted"];
const status = (item: CreativeAssignment) => item.status === "approved" && creativeOwed(item) === 0 ? "Paid" : item.entryType === "manual" ? "Unpaid" : CREATIVE_STATUS[item.status];

function WorkLinks({ links }: { links: string[] }) {
  if (!links.length) return null;
  return <ul className="creative-links">{links.map((link, i) => <li key={link}><a href={link} target="_blank" rel="noopener noreferrer">{new URL(link).hostname} · Link {i + 1}<ArrowUpRight size={15} /></a></li>)}</ul>;
}

export function CreativeWorkPreview({ state, isOwner, onOpen }: { state: CreativeWorkState; isOwner: boolean; onOpen: () => void }) {
  const active = state.items.filter(item => openStatuses.includes(item.status));
  const review = active.filter(item => item.status === "submitted").length;
  if (!state.error && (state.loading || !active.length)) return null;
  return <button className="creative-home-link" onClick={onOpen}><ClipboardList size={22} /><span><strong>Creative work</strong><small>{state.error ? "Open to refresh assignments" : isOwner ? `${review} awaiting review · ${active.length} active assignments` : `${active.length} active assignment${active.length === 1 ? "" : "s"} · View your briefs and submissions`}</small></span><ArrowUpRight size={18} /></button>;
}

export function CreativeWorkPage({ state, employees, isOwner, earningsOnly = false, year, focusId, onCloseFocus, focusLoading = false }: { focusLoading?: boolean; focusId?: string; onCloseFocus?: () => void; state: CreativeWorkState; employees: Employee[]; isOwner: boolean; earningsOnly?: boolean; year?: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(timer); }, []);
  const [search, setSearch] = useState(""), [filter, setFilter] = useState("active"), [person, setPerson] = useState("all");
  const [limit, setLimit] = useState(8);
  const [selected, setSelected] = useState<string | null>(null), [editor, setEditor] = useState<{ item?: CreativeAssignment; source?: CreativeAssignment; id: string; addPeople?: boolean } | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const selectedItem = state.items.find(item => item.id === (focusId ?? selected));
  const workItems = earningsOnly ? state.items : state.items.filter(item => item.entryType !== "manual");
  const summary = creativeEarnings(workItems, year);
  const visible = (earningsOnly ? summary.items : workItems).filter(item => {
    if (earningsOnly) return item.status === "approved" && (person === "all" || item.employeeId === person) && `${item.title} ${item.instructions} ${name(item.employeeId)}`.toLowerCase().includes(search.toLowerCase()) && (filter !== "paid" && filter !== "owed" || (filter === "owed" ? creativeOwed(item) > 0 : creativeOwed(item) === 0));
    return (person === "all" || item.employeeId === person) &&
      (filter === "all" || (filter === "active" ? openStatuses.includes(item.status) : filter === "closed" ? ["declined", "cancelled"].includes(item.status) : item.status === filter)) &&
      `${item.title} ${item.instructions} ${name(item.employeeId)}`.toLowerCase().includes(search.toLowerCase());
  }).sort((a, b) => earningsOnly ? creativeEarningDate(b).localeCompare(creativeEarningDate(a)) : a.dueAt.localeCompare(b.dueAt));
  const cards: CreativeAssignment[][] = [];
  for (const item of earningsOnly ? [] : visible) {
    const group = isOwner ? cards.find(entries => (entries[0].groupId ?? entries[0].id) === (item.groupId ?? item.id)) : undefined;
    if (group) group.push(item); else cards.push([item]);
  }
  const teamItems = selectedItem ? state.items.filter(item => (item.groupId ?? item.id) === (selectedItem.groupId ?? selectedItem.id)) : [];
  const act = async (input: Record<string, unknown>, item: CreativeAssignment) => {
    setBusy(true); setError("");
    try { await state.mutate(input, item); return true; }
    catch (error) { setError(error instanceof Error ? error.message : "The change couldn’t be saved. Refresh before retrying."); return false; }
    finally { setBusy(false); }
  };
  return <section className={earningsOnly ? "payment-history" : "creative-work"}>
    {state.error && <p className="creative-notice" role="alert">{state.loaded ? "Showing the last loaded creative work. " : "Creative work totals are unavailable. "}{state.error}</p>}
    {earningsOnly ? <details className="panel rental-deductions">
      <summary><h2>Other work &amp; payments</h2><span className="rental-deductions-count">{state.loaded ? summary.items.filter(item => item.status === "approved").length : ""}</span><ChevronDown size={18} /></summary>
      <div className="rental-deductions-content">
        <div className="creative-filters"><Input aria-label="Search pay entries" placeholder="Search pay entries" value={search} onChange={e => { setSearch(e.target.value); setLimit(8); }} />{isOwner && <AppSelect aria-label="Pay for person" value={person} onValueChange={value => { setPerson(value); setLimit(8); }}><option value="all">Everyone</option>{employees.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</AppSelect>}<AppSelect aria-label="Payment status" value={filter} onValueChange={value => { setFilter(value); setLimit(8); }}><option value="active">All payments</option><option value="owed">Owed</option><option value="paid">Paid</option></AppSelect></div>
        {state.loading ? <p role="status">Loading pay entries…</p> : visible.length ? <>
          {visible.slice(0, limit).map(item => <button type="button" className="pay-history-row" key={item.id} onClick={() => { setSelected(item.id); setError(""); }}>
            <span><strong>{item.title}</strong><small>{isOwner && name(item.employeeId) + " · "}{workDate(creativeEarningDate(item))}</small></span>
            <span><strong>{dollars(item.amountCents)}</strong><small>{creativeOwed(item) ? dollars(creativeOwed(item)) + " owed" : "Paid"}</small></span>
          </button>)}
          {visible.length > limit && <Button variant="outline" onClick={() => setLimit(limit + 8)}>Show more ({visible.length - limit})</Button>}
        </> : !state.error && <p>No matching pay entries.</p>}
      </div>
    </details> : <>
      <div className="creative-heading"><div><h2>Creative work</h2><p>{isOwner ? "Assign a deliverable, review the submission, and approve its pay." : "Your briefs, deadlines, submissions, and agreed pay."}</p></div>{isOwner && <Button onClick={() => { setEditor({ id: crypto.randomUUID() }); setError(""); }}><Plus size={17} />Assign work</Button>}</div>
      <div className="creative-totals"><div><span>Awaiting review</span><strong>{state.items.filter(item => item.status === "submitted").length}</strong></div><div><span>Approved · unpaid</span><strong>{dollars(summary.metrics.owed)}</strong></div><div><span>Paid</span><strong>{dollars(summary.metrics.paid)}</strong></div></div>
      <div className="creative-filters"><label className="creative-search"><Search size={17} /><span className="sr-only">Search creative work</span><Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search assignments" /></label><label><span className="sr-only">Assignment status</span><AppSelect value={filter} onValueChange={value => setFilter(value)}><option value="active">Active work</option><option value="submitted">Awaiting review</option><option value="approved">Approved & paid</option><option value="closed">Declined & cancelled</option><option value="all">All work</option></AppSelect></label>{isOwner && <label><span className="sr-only">Employee</span><AppSelect value={person} onValueChange={value => setPerson(value)}><option value="all">Everyone</option>{employees.map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</AppSelect></label>}</div>
    {state.loading ? <p role="status">Loading creative work…</p> : <div className="creative-grid">{cards.map(group => { const item = group[0]; return <button key={item.id} className="creative-card" onClick={() => { setSelected(item.id); setError(""); }}>
      <div className="creative-card-top"><span className={`creative-status is-${item.status}`}>{group.length > 1 ? `${group.length} people` : status(item)}</span>{isOwner && <span className="creative-person"><i style={{ background: teamAccent(item.employeeId) }} />{group.map(person => name(person.employeeId)).join(", ")}</span>}</div>
      <h3>{item.title}</h3><p className={openStatuses.includes(item.status) && Date.parse(item.dueAt) < now ? "creative-overdue" : ""}>Due {date(item.dueAt)}</p>
      <div className="creative-card-bottom"><strong>{dollars(group.reduce((sum, person) => sum + person.amountCents, 0))}{group.length > 1 && " total"}</strong><span>{group.length > 1 ? "Review each person" : item.status === "approved" ? creativeOwed(item) ? `${dollars(creativeOwed(item))} owed` : "Paid in full" : "Earned after approval"}<ArrowUpRight size={16} /></span></div>
    </button>; })}</div>}
    {!state.loading && !state.error && !visible.length && <div className="creative-empty"><ClipboardList size={26} /><h3>{workItems.length ? "No assignments match" : "No creative assignments yet"}</h3><p>{isOwner ? "Create work such as an edit, photo selection, design, or social post." : "Smooth’s creative assignments will appear here with a brief, deadline, and agreed pay."}</p></div>}
    </>}
    <Dialog open={Boolean(focusId || selectedItem)} onOpenChange={open => { if (!open && !busy) { setSelected(null); onCloseFocus?.(); } }}><DialogContent closeDisabled={busy} className="creative-dialog"><DialogHeader><DialogTitle>{selectedItem?.title ?? "Creative assignment"}</DialogTitle><DialogDescription>{selectedItem ? `${name(selectedItem.employeeId)} · ${status(selectedItem)} · ${selectedItem.entryType === "manual" ? "Worked" : "Due"} ${selectedItem.entryType === "manual" ? workDate(selectedItem.dueAt) : date(selectedItem.dueAt)}` : "Review the current assignment details."}</DialogDescription></DialogHeader>
      {!selectedItem && <p role="status">{state.loading || focusLoading ? "Loading assignment…" : state.error || "This assignment is no longer available to this account."}</p>}
      {isOwner && teamItems.length > 1 && <div className="creative-team-tabs" role="group" aria-label="Assigned people">{teamItems.map(person => <Button key={person.id} variant={selectedItem?.id === person.id ? "default" : "outline"} disabled={busy} aria-pressed={selectedItem?.id === person.id} onClick={() => { onCloseFocus?.(); setSelected(person.id); setError(""); }}>{name(person.employeeId)} · {status(person)}</Button>)}</div>}
      {selectedItem && <WorkDetails key={selectedItem.id} item={selectedItem} isOwner={isOwner} busy={busy} error={error} act={act} onDuplicate={() => { setEditor({ id: crypto.randomUUID(), source: selectedItem }); setSelected(null); onCloseFocus?.(); }} onAddPeople={() => { setEditor({ id: selectedItem.id, item: selectedItem, addPeople: true }); setSelected(null); onCloseFocus?.(); }} onEdit={() => { setEditor({ id: selectedItem.id, item: selectedItem }); setSelected(null); onCloseFocus?.(); }} />}
    </DialogContent></Dialog>
    {editor && <WorkEditor key={`${editor.id}-${editor.item?.version ?? 0}`} editor={editor} employees={employees} state={state} onClose={() => setEditor(null)} />}
  </section>;
}

function WorkDetails({ item, isOwner, busy, error, act, onEdit, onAddPeople, onDuplicate }: { item: CreativeAssignment; isOwner: boolean; busy: boolean; error: string; act: (input: Record<string, unknown>, item: CreativeAssignment) => Promise<boolean>; onEdit: () => void; onAddPeople: () => void; onDuplicate: () => void }) {
  const [action, setAction] = useState(""), [note, setNote] = useState(""), [links, setLinks] = useState(""), [pay, setPay] = useState(""), [method, setMethod] = useState("");
  const [validation, setValidation] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const today = studioLocal(Date.now()).slice(0, 10);
  const [completedDate, setCompletedDate] = useState(() => [studioLocal(item.dueAt).slice(0, 10), studioLocal(Date.now()).slice(0, 10)].sort()[0]);
  const [confirmCompleted, setConfirmCompleted] = useState(false);
  const owed = creativeOwed(item), paid = creativePaid(item);
  const show = (action: string) => { setAction(action); setConfirmCompleted(false); setValidation(""); setNote(""); setPay((owed / 100).toFixed(2)); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setValidation("");
    const input: Record<string, unknown> = { action, note };
    if (action === "submit") input.links = splitLinks(links);
    if (action === "confirm-past") { if (!confirmCompleted || !completedDate || completedDate > today) { setValidation("Confirm the completed work and choose a date today or earlier."); return; } input.workDate = completedDate; input.confirmCompleted = true; }
    if (action === "pay") { const amount = moneyInputCents(pay); if (!amount || amount > owed) { setValidation("Enter an amount up to the remaining approved pay."); return; } input.amountCents = amount; input.method = method; }
    if (await act(input, item)) { setAction(""); setNote(""); setLinks(""); }
  };
  return <div className="creative-details">
    {isOwner && item.entryType === "manual" && <ManualPayEditor key={item.id} item={item} busy={busy} act={act} />}
    <div className="creative-totals"><div><span>{item.entryType === "manual" ? "Recorded pay" : "Agreed pay"}</span><strong>{dollars(item.amountCents)}</strong></div><div><span>Paid</span><strong>{dollars(paid)}</strong></div><div><span>{item.status === "approved" ? "Owed" : "After approval"}</span><strong>{dollars(item.status === "approved" ? owed : openStatuses.includes(item.status) ? item.amountCents : 0)}</strong></div></div>
    {item.ownerConfirmation && <p className="creative-hint">Confirmed by Smooth · Completed {workDate(item.earnedAt!)}. Payment is recorded separately.</p>}
    {Boolean(item.advanceAppliedCents) && <p className="creative-hint">{dollars(item.advanceAppliedCents!)} of these earnings is covered by the advance.</p>}
    {(item.instructions || item.references.length > 0) && <section><h3>{item.instructions ? item.entryType === "manual" ? "Notes" : "Brief" : "References"}</h3>{item.instructions && <p className="creative-prose">{item.instructions}</p>}{item.references.length > 0 && <WorkLinks links={item.references} />}</section>}
    {item.submissions.length > 0 && <section><h3>Submissions</h3>{[...item.submissions].reverse().map((submission, index) => <div key={submission.id} className="creative-submission"><strong>{index === 0 ? "Latest submission" : "Earlier submission"} · {date(submission.submittedAt)}</strong><WorkLinks links={submission.links} />{submission.note && <p className="creative-prose">{submission.note}</p>}</div>)}</section>}
    {item.history.some(entry => entry.note) && <section><h3>Feedback</h3>{[...item.history].reverse().filter(entry => entry.note).map(entry => <div key={entry.id} className="creative-submission"><strong>{entry.event} · {date(entry.at)}</strong><p className="creative-prose">{entry.note}</p></div>)}</section>}
    {item.payments.length > 0 && <section><h3>Payment history</h3>{item.payments.map(payment => <p key={payment.id} className="creative-payment-line"><strong>{dollars(payment.cashCents ?? payment.amountCents)}</strong><span>{item.entryType === "manual" && "recordedAt" in payment ? workDate(payment.paidAt) : date(payment.paidAt)}{payment.method ? ` · ${payment.method}` : ""}{payment.rentalDeductionCents ? ` · ${dollars(payment.rentalDeductionCents)} rental deduction` : ""}</span></p>)}</section>}
    {!action && <div className="creative-actions">
      {!isOwner && item.status === "offered" && <><Button disabled={busy} onClick={() => void act({ action: "accept" }, item)}><Check size={17} />{busy ? "Saving…" : "Accept assignment"}</Button><Button variant="outline" disabled={busy} onClick={() => show("decline")}>Decline</Button></>}
      {!isOwner && ["accepted", "revision"].includes(item.status) && <Button disabled={busy} onClick={() => show("submit")}>Submit work</Button>}
      {isOwner && item.status === "submitted" && <><Button disabled={busy} onClick={() => show("approve")}><Check size={17} />Approve work</Button><Button variant="outline" disabled={busy} onClick={() => show("revise")}>Request changes</Button></>}
      {isOwner && item.status === "approved" && owed > 0 && <Button disabled={busy} onClick={() => show("pay")}>Record payout</Button>}
      {isOwner && item.entryType !== "manual" && <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild onPointerDown={event => event.preventDefault()}><Button variant="outline" disabled={busy} onClick={() => setMenuOpen(value => !value)}>Actions<ChevronDown size={16} /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="start" collisionPadding={12}>
          {openStatuses.includes(item.status) && <DropdownMenuItem onSelect={() => show("confirm-past")}><Check size={16} />Confirm past work</DropdownMenuItem>}
          <DropdownMenuItem onSelect={onDuplicate}><Copy size={16} />Duplicate assignment</DropdownMenuItem>
          {openStatuses.includes(item.status) && <DropdownMenuItem onSelect={onEdit}>Edit work</DropdownMenuItem>}
          {!["cancelled", "declined"].includes(item.status) && <DropdownMenuItem onSelect={onAddPeople}><Plus size={16} />Add people</DropdownMenuItem>}
          {openStatuses.includes(item.status) && <><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onSelect={() => show("cancel")}>Cancel assignment</DropdownMenuItem></>}
        </DropdownMenuContent>
      </DropdownMenu>}

    </div>}
    {action && <form className="creative-action-form" onSubmit={submit}>
      <h3>{{ submit: "Submit your work", approve: "Approve submitted work", "confirm-past": "Confirm past work", revise: "Request changes", pay: "Record a payout", cancel: "Cancel this assignment?", decline: "Decline this assignment?" }[action]}</h3>
      {action === "submit" && <><p>Add links if there are files to review. For physical work or anything that does not need a link, leave them blank and send it for review.</p><label>Submission links · optional, one per line<Textarea maxLength={20500} value={links} onChange={event => setLinks(event.target.value)} placeholder="https://…" /></label><label>Submission notes · optional<Textarea maxLength={4000} value={note} onChange={event => setNote(event.target.value)} placeholder="What you completed or where Smooth can review it" /></label></>}
      {action === "approve" && <p>Approving adds <strong>{dollars(item.amountCents)}</strong> to {name(item.employeeId)}’s earnings. Any remaining advance is applied first.</p>}
      {action === "confirm-past" && <><p>Add <strong>{dollars(item.amountCents)}</strong> to {name(item.employeeId)}’s earnings for work already completed. Any remaining advance is applied first. This does not record a payment.</p><label>Completion date<Input required type="date" max={today} value={completedDate} onChange={event => setCompletedDate(event.target.value)} /></label><ConfirmationRow checked={confirmCompleted} disabled={busy} onCheckedChange={setConfirmCompleted}>I confirm {name(item.employeeId)} completed this work.</ConfirmationRow><label>Note · optional<Textarea maxLength={4000} value={note} onChange={event => setNote(event.target.value)} /></label></>}
      {action === "revise" && <label>Feedback · optional<Textarea maxLength={4000} value={note} onChange={event => setNote(event.target.value)} placeholder="What should be adjusted?" /></label>}
      {action === "cancel" && <p>This closes the assignment. No earnings have been approved for it.</p>}
      {action === "decline" && <p>Smooth will see that you declined this offer.</p>}
      {action === "pay" && <><p>Record money you’ve already sent to {name(item.employeeId)}. This updates the payment record; it doesn’t transfer money.</p><label>Amount paid (USD)<Input required inputMode="decimal" value={pay} onChange={event => setPay(event.target.value)} /></label><label>Method or reference · optional<Input maxLength={80} placeholder="Apple Pay, cash, transfer…" value={method} onChange={event => setMethod(event.target.value)} /></label></>}
      {validation && <p className="login-error" role="alert">{validation}</p>}
      <div className="creative-actions"><Button disabled={busy} type="submit">{busy ? "Saving…" : error ? "Try again" : ({ submit: "Send for review", approve: "Approve & add earnings", "confirm-past": "Confirm & add earnings", revise: "Send back for changes", pay: "Save payment record", cancel: "Cancel assignment", decline: "Decline offer" }[action])}</Button><Button disabled={busy} type="button" variant="outline" onClick={() => setAction("")}>Back</Button></div>
    </form>}
    {error && <p className="login-error" role="alert">{error}</p>}
    <details className="creative-history"><summary>Activity history</summary>{[...item.history].reverse().map(entry => <p key={entry.id}>{name(entry.by)} · {entry.event}<small>{date(entry.at)}</small></p>)}</details>
  </div>;
}

function WorkEditor({ editor, employees, state, onClose }: { editor: { id: string; item?: CreativeAssignment; source?: CreativeAssignment; addPeople?: boolean }; employees: Employee[]; state: CreativeWorkState; onClose: () => void }) {
  const roster = useTeamRoster();
  const item = editor.item;
  const adding = Boolean(editor.addPeople);
  const source = item ?? editor.source;
  const assigned = item ? state.items.filter(entry => (entry.groupId ?? entry.id) === (item.groupId ?? item.id)).map(entry => entry.employeeId) : [];
  const activeEmployees = employees.filter(employee => roster?.visible(employee.id) !== false && (!employee.onboarding || employee.accessReady) && (!adding || !assigned.includes(employee.id)));
  const [employeeIds, setEmployeeIds] = useState<string[]>(item && !adding ? [item.employeeId] : editor.source && activeEmployees.some(employee => employee.id === editor.source?.employeeId) ? [editor.source.employeeId] : []);
  const [title, setTitle] = useState(source?.title ?? ""), [instructions, setInstructions] = useState(source?.instructions ?? "");
  const [due, setDue] = useState(item ? studioLocal(item.dueAt).slice(0, 16) : ""), [pay, setPay] = useState(source ? (source.amountCents / 100).toFixed(2) : "");
  const [references, setReferences] = useState(source?.references.join("\n") ?? ""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError("");
    const amountCents = moneyInputCents(pay);
    if (!amountCents) { setError("Enter a fixed payment amount with up to two decimal places."); return; }
    setBusy(true);
    try { await state.mutate({ id: editor.id, action: adding ? "add-people" : "edit", employeeIds, title, instructions, dueLocal: due, amountCents, references: splitLinks(references) }, item); onClose(); }
    catch (error) { setError(error instanceof Error ? error.message : "Assignment couldn’t be saved."); }
    finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent closeDisabled={busy} className="creative-dialog"><DialogHeader><DialogTitle>{editor.source ? "Duplicate assignment" : adding ? "Add people to creative work" : item ? "Edit creative work" : "Assign creative work"}</DialogTitle><DialogDescription>{editor.source ? "Review the copied details, choose people, and set a new deadline. This creates a new offer with no previous approvals or payments." : item && !adding ? `Editing ${name(item.employeeId)}’s assignment. Changes to accepted work require them to accept again.` : "Choose people for this work. Each person receives the fixed pay shown below after their work is approved."}</DialogDescription></DialogHeader>
    <form className="creative-editor" onSubmit={submit}>
      {item && !adding ? <p className="creative-hint">Assigned to {name(item.employeeId)}</p> : <fieldset className="creative-people"><legend>{adding ? "Add to this work" : "Assign to"}</legend><IncludeInactive />{activeEmployees.map(employee => <label key={employee.id}><input type="checkbox" checked={employeeIds.includes(employee.id)} onChange={event => setEmployeeIds(current => event.target.checked ? [...current, employee.id] : current.filter(id => id !== employee.id))} /><PersonLabel id={employee.id} /></label>)}{!activeEmployees.length && <p>Everyone with an active account is already assigned.</p>}</fieldset>}

      <label>Assignment title<Input required maxLength={160} value={title} onChange={event => setTitle(event.target.value)} placeholder="Edit a recap video, retouch a photo set…" /></label>

      <div className="creative-form-row"><label>Deadline<Input required type="datetime-local" value={due} onChange={event => setDue(event.target.value)} /></label><label>Pay per person (USD)<Input required inputMode="decimal" value={pay} onChange={event => setPay(event.target.value)} placeholder="0.00" /></label></div>
      <MoreOptions defaultOpen={Boolean(source && (instructions || references))}>
      <label>Brief & deliverables · optional<Textarea maxLength={8000} rows={5} value={instructions} onChange={event => setInstructions(event.target.value)} placeholder="Add instructions or deliverable details if needed." /></label>
      <label>Reference links · optional, one per line<Textarea maxLength={20500} value={references} onChange={event => setReferences(event.target.value)} placeholder="https://…" /></label>
      </MoreOptions>
      <p className="creative-hint">{adding ? "Existing assignments stay unchanged. " : ""}{employeeIds.length} {employeeIds.length === 1 ? "person" : "people"} · {dollars((moneyInputCents(pay) ?? 0) * employeeIds.length)} total agreed pay. Each person accepts, submits, and earns their own pay after approval.</p>
      {error && <p className="login-error" role="alert">{error}</p>}
      <DialogFooter><Button disabled={busy} type="button" variant="outline" onClick={onClose}>Cancel</Button><Button disabled={busy || !employeeIds.length} type="submit">{busy ? "Saving…" : error ? "Try again" : editor.source ? "Create new offer" : adding ? "Add people" : item ? "Save changes" : "Assign work"}</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}
