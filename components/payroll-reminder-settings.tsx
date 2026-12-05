"use client";
import { useState } from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/app-controls";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { teamRequest } from "@/lib/team-api";
import { payrollDateLabel, suggestedPayday, upcomingPayroll } from "@/lib/team-payroll-calendar.mjs";
import { studioLocal } from "@/lib/team-schedule.mjs";

type Settings = { enabled: boolean; anchor: string; lead: number; revision: number };

export function PayrollReminderSettings({ token }: { token: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const localNow = studioLocal(Date.now());
  const cycle = draft && upcomingPayroll(draft.anchor, draft.lead, localNow.slice(0, 10));

  async function load() {
    setSaved(false);
    setError("");
    setDraft(null);
    setBusy(true);
    setOpen(true);
    try { setDraft(await teamRequest<Settings>(token, "/payroll-reminders")); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn’t load payroll reminders."); }
    finally { setBusy(false); }
  }

  async function save() {
    if (!draft || !cycle) return;
    setBusy(true);
    setError("");
    try {
      setDraft(await teamRequest<Settings>(token, "/payroll-reminders", draft, "PUT"));
      setSaved(true);
      setOpen(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn’t save payroll reminders."); }
    finally { setBusy(false); }
  }

  return <>
    <Button variant="outline" onClick={load}><Bell size={16} />Payroll reminders</Button>
    <span className="sr-only" role="status">{saved && "Payroll reminder settings saved."}</span>
    <Dialog open={open} onOpenChange={next => { if (!busy) setOpen(next); }}>
      <DialogContent className="payroll-reminder-dialog" closeDisabled={busy}>
        <DialogHeader><DialogTitle>Payroll reminders</DialogTitle><DialogDescription>Get an owner alert when it’s time to submit team pay in Gusto.</DialogDescription></DialogHeader>
        {draft ? <div className="payroll-reminder-fields">
          <label className="payroll-reminder-toggle"><input type="checkbox" checked={draft.enabled} onChange={e => setDraft({ ...draft, enabled: e.target.checked, anchor: cycle ? draft.anchor : suggestedPayday() })} />Remind me every two weeks</label>
          {draft.enabled && <>
            <label>First scheduled payday<Input type="date" value={draft.anchor} onChange={e => setDraft({ ...draft, anchor: e.target.value })} /></label>
            <label>Gusto processing speed<AppSelect aria-label="Gusto processing speed" value={String(draft.lead)} onValueChange={v => setDraft({ ...draft, lead: Number(v) })}>
              <option value="4">4 business days</option><option value="2">2 business days</option><option value="1">1 business day</option>
            </AppSelect></label>
            {cycle ? <div className="payroll-reminder-preview" aria-live="polite">
              <strong>Payday · {payrollDateLabel(cycle.payday)}</strong>
              <span>Submit by 7 PM ET on {payrollDateLabel(cycle.submit)}.</span>
              <span>{localNow >= cycle.submit + "T19:00" ? "This cycle’s submission cutoff has passed. Check the deposit date in Gusto." : "Your reminder arrives at noon Eastern on the submission day."}</span>
            </div> : <p role="status">Choose a weekday for your first scheduled payday.</p>}
            <p>Use the speed shown in your Gusto account. A bank holiday moves payday to the preceding business day.</p>
          </>}
        </div> : busy && <p role="status">Loading settings…</p>}
        {error && <p role="alert">{error}</p>}
        <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Close</Button>
          {draft ? <Button disabled={busy || !cycle} onClick={save}>{busy ? "Saving…" : "Save reminders"}</Button> : error && <Button onClick={load}>Try again</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
