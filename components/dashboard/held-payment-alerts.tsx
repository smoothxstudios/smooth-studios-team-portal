"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { dollars } from "@/lib/dashboard-presentation";
import type { Employee, PaymentReceipt } from "@/lib/dashboard-types";
import { teamRequest } from "@/lib/team-api";
import { studioLocal } from "@/lib/team-schedule.mjs";
import { payrollDateLabel } from "@/lib/team-payroll-calendar.mjs";

const studioDay = () => studioLocal(Date.now()).slice(0, 10);

export function HeldPaymentAlerts({ receipts = [], employees, token, refresh }: {
  receipts?: PaymentReceipt[];
  employees: Employee[];
  token: string;
  refresh: () => Promise<unknown>;
}) {
  const [today, setToday] = useState(studioDay);
  const [review, setReview] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const pending = receipts.filter(r => r.depositDate && !r.depositConfirmedAt && r.cashCents > 0);
  const hasPending = pending.length > 0;
  useEffect(() => {
    if (!hasPending) return;
    const checkDay = () => setToday(studioDay());
    const timer = window.setInterval(checkDay, 30000);
    window.addEventListener("focus", checkDay);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", checkDay); };
  }, [hasPending]);

  async function confirm(receipt: PaymentReceipt, name: string) {
    if (busy || review !== receipt.id || !receipt.depositDate || today < receipt.depositDate) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await teamRequest<{duplicate:boolean}>(token, "/payroll/payments/" + receipt.id + "/confirm-deposit",
        { employeeId: receipt.employeeId, confirmed: true });
      setReview("");
      setNotice(result.duplicate ? "Already confirmed for " + name + ". No duplicate alert sent." : "Paid alert sent to " + name + ".");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Check the receipt and try again.");
    } finally { setBusy(false); }
  }

  if (!hasPending && !notice) return null;
  return <section className="panel held-payments">
    {hasPending && <><h2>Payment alerts on hold</h2>
      <p>Check each deposit in Gusto. Alerts stay on hold until you confirm, even after the expected date.</p>
      {pending.map(receipt => {
        const name = employees.find(e => e.id === receipt.employeeId)?.name ?? receipt.employeeId;
        const date = receipt.depositDate!;
        const ready = today >= date;
        return <div className="held-payment" key={receipt.id}>
          <b>{name} · {dollars(receipt.cashCents, true)}</b>
          <span>Work through {payrollDateLabel(receipt.through)}</span>
          <span>Expected deposit · {payrollDateLabel(date)}</span>
          {ready && review === receipt.id ? <>
            <p>Has Gusto paid {name}? This sends “You just got paid 💸” to {name} once. No money moves.</p>
            <div><Button variant="outline" disabled={busy} onClick={() => { setReview(""); setError(""); }}>Cancel</Button>
            <Button disabled={busy} onClick={() => void confirm(receipt, name)}>{busy ? "Sending…" : "Yes, send paid alert"}</Button></div>
            {error && <p role="alert">{error}</p>}
          </> : <Button variant="outline" aria-label={"Confirm Gusto paid " + name} disabled={busy || !ready}
              onClick={() => { setReview(receipt.id); setNotice(""); setError(""); }}>
              {ready ? "Confirm Gusto paid" : "Locked until deposit day"}
            </Button>}
        </div>;
      })}
    </>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
