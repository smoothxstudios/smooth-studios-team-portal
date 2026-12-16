"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AppPicker } from "@/components/ui/app-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { dollars, formatDate, formatTime } from "@/lib/dashboard-presentation";
import type { Employee, Rental } from "@/lib/dashboard-types";
import { rentalPayInput } from "@/lib/rental-pay-rates.mjs";
import { teamRequest } from "@/lib/team-api";

type Rate = ReturnType<typeof rentalPayInput>;
type Correction = { employeeId: string; rentalId: string; compensation: Rate };
const rateLabel = (rate: Rate) => rate.type === "hourly"
  ? `${dollars(rate.hourlyCents, true)}/hour` : `${Math.round(rate.rate * 10000) / 100}%`;

export function MissingAppointmentRates({ employee, bookings, token }: { employee: Employee; bookings: Rental[]; token: string }) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [type, setType] = useState("hourly");
  const [amount, setAmount] = useState("");
  const [saved, setSaved] = useState<Record<string, Rate>>({});
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const formId = useId();
  const saving = useRef(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void teamRequest<{ corrections: Correction[] }>(token, "/rental-pay-corrections").then(result => {
      if (cancelled) return;
      const corrections = result.corrections.filter(row => row.employeeId === employee.id);
      setSaved(Object.fromEntries(corrections.map(row => [row.rentalId, row.compensation])));
      setLoadState("ready");
    }).catch(cause => {
      if (cancelled) return;
      setError(cause instanceof Error ? cause.message : "Couldn’t load saved rates.");
      setLoadState("error");
    });
    return () => { cancelled = true; };
  }, [employee.id, open, reload, token]);

  const rental = bookings.find(item => item.id === selectedId);
  const minutes = rental ? (Date.parse(rental.end) - Date.parse(rental.start)) / 60000 : 0;
  const left = bookings.filter(item => !saved[item.id]);
  let rate: Rate | undefined;
  let validation = "";
  if (amount.trim()) {
    try { rate = rentalPayInput(type, amount); }
    catch (cause) { validation = cause instanceof Error ? cause.message : "Check the amount."; }
  }
  const estimatedPay = rental && rate ? Math.round(rate.type === "hourly"
    ? minutes / 60 * rate.hourlyCents
    : rental.priceCents * rate.rate) : undefined;

  function selectBooking(id: string) {
    setSelectedId(id);
    setAmount("");
    setType("hourly");
    setError("");
  }
  function openReview() {
    selectBooking((left[0] ?? bookings[0]).id);
    setLoadState("loading");
    setOpen(true);
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rental || !rate || loadState !== "ready" || saved[rental.id] || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await teamRequest<{ saved: boolean; correction: Correction }>(token, "/rental-pay-corrections", {
        employeeId: employee.id, rentalId: rental.id, compensation: rate,
      });
      if (!result.saved || result.correction?.employeeId !== employee.id || result.correction.rentalId !== rental.id) {
        throw new Error("Couldn’t confirm the saved rate. Reopen the review to check.");
      }
      setSaved(previous => ({ ...previous, [rental.id]: result.correction.compensation }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t save the rate. Try again.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <>
    <Button variant="outline" onClick={openReview} aria-label={left.length ? `Review missing rates for ${employee.name}` : `View saved rates for ${employee.name}`}>
      {left.length ? `Review missing rates (${left.length})` : "Rates saved · awaiting sync"}
    </Button>
    <Dialog open={open} onOpenChange={value => { if (!saving.current) setOpen(value); }}>
      <DialogContent presentation="sheet" closeDisabled={busy} className="app-task-sheet">
        <DialogHeader>
          <DialogTitle>Review missing rates · {employee.name}</DialogTitle>
          <DialogDescription>Choose one appointment for {employee.name} and review the amount before saving. The saved rate is final for that appointment.</DialogDescription>
        </DialogHeader>
        <div className="app-sheet-scroll">
          <AppPicker label="Appointment" disabled={busy || loadState !== "ready"} value={selectedId} onValueChange={selectBooking}
            options={bookings.map(item => ({
              value: item.id,
              label: `${formatDate(item.start, true)} · ${formatTime(item.start)} · ${item.customer || item.title}`,
              description: saved[item.id] ? "Rate saved" : item.title,
            }))} />
          {loadState === "loading" && <p role="status">Checking saved rates…</p>}
          {loadState === "ready" && rental && (saved[rental.id]
            ? <p className="schedule-success" role="status">{rateLabel(saved[rental.id])} saved. Earnings update on the next data sync.</p>
            : <form id={formId} onSubmit={save}>
                <p className="schedule-small">{formatDate(rental.start)} · {formatTime(rental.start)}–{formatTime(rental.end)} ET · {minutes} min</p>
                <div className="rental-pay-fields">
                  <AppPicker label="Pay type" value={type} disabled={busy} onValueChange={value => { setType(value); setAmount(""); setError(""); }}
                    options={[{ value: "hourly", label: "Hourly" }, { value: "commission", label: "Percentage of price" }]} />
                  <label>{type === "hourly" ? "Dollars per hour" : "Percentage of appointment price"}
                    <Input required inputMode="decimal" value={amount} disabled={busy} onChange={event => { setAmount(event.target.value); setError(""); }} />
                  </label>
                </div>
                {estimatedPay !== undefined && <p aria-live="polite">{rate && rateLabel(rate)} × {type === "hourly" ? `${minutes} min` : dollars(rental.priceCents, true)} · <strong>{dollars(estimatedPay, true)} appointment pay</strong></p>}
                {validation && <p className="schedule-small" role="status">{validation}</p>}
              </form>)}
          {error && <p className="schedule-warning" role="alert">{error}</p>}
          {loadState === "error" && <Button variant="outline" onClick={() => { setLoadState("loading"); setError(""); setReload(value => value + 1); }}>Retry</Button>}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Close</Button>
          {loadState === "ready" && rental && !saved[rental.id] && <Button type="submit" form={formId} disabled={busy || !rate}>{busy ? "Saving…" : "Save rate"}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
