"use client";
import { useState } from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/app-controls";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { teamRequest } from "@/lib/team-api";
import { periodLabel, payrollDateLabel, mondayOptions, teamPeriod, upcomingPayroll, validFirstWorkDate } from "@/lib/team-payroll-calendar.mjs";
import { studioLocal } from "@/lib/team-schedule.mjs";

type Settings = { enabled: boolean; anchor: string; lead: number; firstWorkDate?: string | null; revision: number };

export function PayrollReminderSettings({ token }: { token: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [legacy, setLegacy] = useState(false);
  const localNow = studioLocal(now);
  const options = mondayOptions(now);
  const cycle = draft && upcomingPayroll(draft.anchor, draft.lead, localNow.slice(0, 10));

  async function load() {
    const time = Date.now();
    setNow(time);
    setSaved(false);
    setError("");
    setDraft(null);
    setBusy(true);
    setOpen(true);
    try {
      const previous = await teamRequest<Settings>(token, "/payroll-reminders");
      const replace = new Date(previous.anchor + "T12:00Z").getUTCDay() !== 1;
      setLegacy(replace && previous.enabled);
      setDraft(replace ? { ...previous, anchor: mondayOptions(time)[1], firstWorkDate: null } : previous);
    }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn’t load payroll reminders."); }
    finally { setBusy(false); }
  }

  const valid = draft && cycle && validFirstWorkDate(draft.firstWorkDate, draft.anchor);
  async function save() {
    if (!draft || !valid) return;
    setBusy(true);
    setError("");
    try {
      setDraft(await teamRequest<Settings>(token, "/payroll-reminders", draft, "PUT"));
      window.dispatchEvent(new Event("smooth-reminders"));
      setSaved(true);
      setOpen(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn’t save payroll reminders."); }
    finally { setBusy(false); }
  }

  return <>
    <Button variant="outline" onClick={load}><Bell size={16} />Payroll reminders</Button>
    {saved && <small role="status">Reminders {draft?.enabled ? "saved" : "turned off"}</small>}
    <Dialog open={open} onOpenChange={next => { if (!busy) setOpen(next); }}>
      <DialogContent className="payroll-reminder-dialog" closeDisabled={busy}>
        <DialogHeader><DialogTitle>Payroll reminders</DialogTitle>
          <DialogDescription>You pay in Gusto. We remind you when to submit.</DialogDescription>
        </DialogHeader>
        {draft ? <div className="payroll-reminder-fields">
          <label className="payroll-reminder-toggle"><input type="checkbox" checked={draft.enabled}
            onChange={e => setDraft({ ...draft, enabled: e.target.checked })} />Remind me every two weeks</label>
          {draft.enabled && cycle && <>
            {legacy && <p role="status">Save to switch from your old schedule to every other Monday.</p>}
            {valid ? <dl className="payroll-reminder-preview" aria-live="polite">
              <div><dt>Work covered</dt><dd>{periodLabel(cycle.nominal, draft)}</dd></div>
              <div><dt>Submit in Gusto</dt><dd>{payrollDateLabel(cycle.submit)}</dd>
                <small>{localNow >= cycle.submit + "T19:00" ? "Cutoff passed. Check Gusto for a new date." : "Reminder at noon ET · Estimated cutoff 7 PM ET"}</small></div>
              <div><dt>Team gets paid</dt><dd>{payrollDateLabel(cycle.payday)}</dd>
                {cycle.payday !== cycle.nominal && <small>Earlier because of a bank holiday.</small>}</div>
            </dl> : <p role="alert">Choose a first workday on or before the period ends.</p>}
            {cycle.submit <= teamPeriod(cycle.nominal).end && <p role="alert">The deadline falls before the period closes. Check the deposit date in Gusto.</p>}
            <label>Next payday · Every other Monday
              <select disabled={busy} value={cycle.nominal} onChange={e => setDraft({
                ...draft, anchor:e.target.value, firstWorkDate:null,
              })}>
                {[...new Set([cycle.nominal, ...options])].sort().map(option =>
                  <option key={option} value={option}>{payrollDateLabel(option)}</option>)}
              </select>
            </label>
            <details className="payroll-options">
              <summary>Schedule details · {draft.lead} business day{draft.lead === 1 ? "" : "s"}</summary>
              {cycle.nominal === draft.anchor && <label>First unpaid workday
                <Input type="date" max={teamPeriod(draft.anchor).end} value={draft.firstWorkDate || teamPeriod(draft.anchor).start}
                  onChange={e => setDraft({ ...draft, firstWorkDate:e.target.value || null })} />
                <small>Set this to the day after the last paid workday. Later periods run Monday through Sunday for two weeks.</small>
              </label>}
              <label>Gusto processing time<AppSelect aria-label="Gusto processing speed" value={String(draft.lead)} onValueChange={v => setDraft({ ...draft, lead: Number(v) })}>
                <option value="4">4 business days</option><option value="2">2 business days</option><option value="1">1 business day</option>
              </AppSelect></label>
              <p>Confirm the deadline in Gusto. Bank holidays may move the deposit earlier. Saving only schedules reminders.</p>
            </details>
          </>}
        </div> : busy && <p role="status">Loading settings…</p>}
        {error && <p role="alert">{error}</p>}
        <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Close</Button>
          {draft ? <Button disabled={busy || !valid} onClick={save}>{busy ? "Saving…" : "Save reminders"}</Button> : error && <Button onClick={load}>Try again</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
