"use client";
import { RentalBreakdown } from "./rental-deductions";
import { Input } from "@/components/ui/input";
import { useEffect, useRef, useState } from "react";
import { ConfirmationRow } from "@/components/ui/app-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { teamRequest } from "@/lib/team-api";
import { payrollDateLabel } from "@/lib/team-payroll-calendar.mjs";
import { studioLocal } from "@/lib/team-schedule.mjs";
import { dollars, formatDate } from "@/lib/dashboard-presentation";
import type { Employee, PaymentReceipt } from "@/lib/dashboard-types";

type Preview = {
  depositDate: string | null;
  employeeId: string; through: string; reviewKey: string; revision: number; grossCents: number; deductionCents: number; cashCents: number;
  remainingPayableCents: number; carryForwardCents: number; reviewCount: number;
  items: { kind: string; sourceId: string; title: string; customer?: string; earnedAt: string; outstandingCents: number }[];
  charges: { priceCents: number; discountCents?: number; creditCents?: number; appliedCents: number; rentalId: string; title: string; earnedAt: string; outstandingCents: number }[];
};
export function RecordPaymentDialog({open,onOpenChange,employeeId,employees,token,onSaved,initialThrough,request=teamRequest}: {
  initialThrough?: string;
  request?: typeof teamRequest;
  open:boolean;onOpenChange:(open:boolean)=>void;employeeId:string;employees:Employee[];token:string;onSaved:()=>Promise<unknown>;
}) {
  const [through,setThrough]=useState(()=>initialThrough||studioLocal(Date.now()).slice(0,10));
  const [preview,setPreview]=useState<Preview|null>(null),[receipt,setReceipt]=useState<PaymentReceipt|null>(null);
  const [method,setMethod]=useState(""),[note,setNote]=useState(""),[error,setError]=useState("");
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[confirmed,setConfirmed]=useState(false);
  const [reviewSequence,setReviewSequence]=useState(0);
  const attempt=useRef<{id:string;revision:number;method:string;note:string}|null>(null);
  const name=employees.find(p=>p.id===employeeId)?.name??"Team member";
  useEffect(()=>{
    if(!open)return;
    let cancelled=false;setLoading(true);setError("");setPreview(null);setReceipt(null);setConfirmed(false);attempt.current=null;
    request<Preview>(token,`/payroll/payments/preview?employee=${encodeURIComponent(employeeId)}&through=${encodeURIComponent(through)}`)
      .then(value=>{
        if(cancelled)return;
        if(value.cashCents>0 && value.depositDate===undefined)throw new Error("Payment alert timing is unavailable. Refresh before recording payment.");
        setPreview(value);
      }).catch(reason=>{if(!cancelled)setError(reason.message);}).finally(()=>{if(!cancelled)setLoading(false);});
    return()=>{cancelled=true;};
  },[open,employeeId,through,token,reviewSequence,request]);
  async function save(){
    if(!preview||busy||!confirmed||preview.through!==through||preview.employeeId!==employeeId)return;
    setBusy(true);setError("");
    try {
      const createId=()=>{
        if(crypto.randomUUID)return crypto.randomUUID();
        const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
        const hex=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
        return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
      };
      attempt.current??={id:createId(),revision:preview.revision,method:method.trim() || (preview.depositDate ? "Gusto" : ""),note};
      const result=await request<{receipt:PaymentReceipt}>(token,"/payroll/payments",{...attempt.current,employeeId,through,reviewKey:preview.reviewKey,cashCents:preview.cashCents});
      setReceipt(result.receipt);await onSaved();
    }catch(reason){setError(reason instanceof Error?reason.message:"Payment could not be confirmed. Retry to check the same payment.");}
    finally{setBusy(false);}
  }
  return <Dialog open={open} onOpenChange={value=>{if(!busy)onOpenChange(value);}}><DialogContent presentation="sheet" closeDisabled={busy} data-review-state={receipt?"receipt":"review"} className="payment-record-dialog app-task-sheet"><DialogHeader>
    <DialogTitle>{receipt?"Payment recorded":`Record payment · ${name}`}</DialogTitle>
    <DialogDescription>{receipt?"Saved in the payment history. The receipt confirms the balance after this payment.":"Review all earned appointments, training, onboarding, and approved creative work. This saves your payment record. No money moves."}</DialogDescription>
  </DialogHeader>
  <div className="app-sheet-scroll">{receipt?<div className="payment-receipt" role="status"><strong>{dollars(receipt.cashCents,true)} recorded for {name}</strong>{receipt.depositDate&&!receipt.depositConfirmedAt&&<p className="payment-alert-timing"><b>Paid alert on hold</b>Confirm the deposit in Payouts on or after {payrollDateLabel(receipt.depositDate)}. Nothing sends automatically.</p>}<p>{dollars(receipt.deductionCents,true)} applied to studio rentals.</p><p>Pay still owed: <b>{dollars(receipt.remainingPayableCents,true)}</b></p>{receipt.carryForwardCents>0&&<p>Rental balance carried forward: {dollars(receipt.carryForwardCents,true)}</p>}<small>Receipt {receipt.id.slice(0,8)} · {formatDate(receipt.recordedAt)}</small><Button onClick={()=>onOpenChange(false)}>Done</Button></div>:<>
    <label className="payout-control">Work completed through<Input type="date" max={studioLocal(Date.now()).slice(0,10)} value={through} disabled={busy||!!attempt.current} onChange={e=>setThrough(e.target.value)}/></label>
    {(loading || (!preview && !error)) && <div className="payment-loading" role="status"><p>Checking the current balance…</p><div aria-hidden="true" className="payment-loading-lines"><span/><span/><span/><span/></div></div>}
    {preview&&<><dl className="payment-preview-totals"><div><dt>Earned, unpaid</dt><dd>{dollars(preview.grossCents,true)}</dd></div><div><dt>Studio rental deduction</dt><dd>−{dollars(preview.deductionCents,true)}</dd></div><div className="payment-preview-net"><dt>Payment to record</dt><dd>{dollars(preview.cashCents,true)}</dd></div></dl>
      <details className="payment-line-items"><summary>{preview.items.length} earnings included</summary>{preview.items.map(item=><div key={`${item.kind}:${item.sourceId}`}><span><b>{item.title}</b><small>{item.customer?`${item.customer} · `:""}{formatDate(item.earnedAt)}</small></span><strong>{dollars(item.outstandingCents,true)}</strong></div>)}</details>
      {preview.charges.length>0&&<details className="payment-line-items"><summary>Studio rentals deducted</summary>{preview.charges.map(item=><div key={item.rentalId}><span>{item.title}<small>{formatDate(item.earnedAt)}</small><RentalBreakdown charge={item} /></span><strong>{dollars(item.outstandingCents,true)}</strong></div>)}</details>}
      <p>After recording: <b>{dollars(preview.remainingPayableCents,true)}</b> still owed{preview.carryForwardCents>0?` · ${dollars(preview.carryForwardCents,true)} rental balance carries forward`:""}.</p>
      {preview.reviewCount>0&&<p role="alert">A rental already deducted has changed. Review that charge before recording another payment.</p>}
      {preview.cashCents>0 && <div className="payment-alert-timing" role="status">
        {preview.depositDate ? <><b>Paid alert on hold</b><span>Expected deposit · {payrollDateLabel(preview.depositDate)}</span>
        <span>Saving updates Earnings now. Confirm in Payouts after Gusto pays {name} to send the alert.</span></> :
        <span>Saving sends “You just got paid 💸” to {name} immediately.</span>}
      </div>}
      <label className="payout-control">Payment method<input value={method} disabled={busy||!!attempt.current} maxLength={80} placeholder={preview.depositDate ? "Gusto" : "Gusto, Cash App, Zelle, cash…"} onChange={e=>setMethod(e.target.value)}/></label>
      <label className="payout-control">Note (optional)<input value={note} disabled={busy||!!attempt.current} maxLength={1000} onChange={e=>setNote(e.target.value)}/></label>
      <ConfirmationRow checked={confirmed} disabled={busy} onCheckedChange={setConfirmed}>{preview.depositDate?`I submitted ${dollars(preview.cashCents,true)} for ${name}. Hold the alert.`:preview.cashCents>0?`I already sent ${dollars(preview.cashCents,true)} to ${name}.`:"Apply these rental deductions. No cash payment is needed."}</ConfirmationRow>

    </>}
  </>}
  {error&&<div><p className="schedule-warning" role="alert">{error}</p>{/balance changed|Pay changed|updated balance|current balance/.test(error)&&<Button variant="outline" disabled={busy} onClick={()=>setReviewSequence(n=>n+1)}>Review updated balance</Button>}</div>}
  </div>{!receipt && <DialogFooter><Button disabled={busy} variant="outline" onClick={()=>onOpenChange(false)}>Cancel</Button><Button disabled={busy||loading||!preview||!confirmed||!preview.items.length||preview.reviewCount>0} onClick={()=>void save()}>{!preview?"Record payment":busy?"Saving payment…":attempt.current?"Retry this payment":preview.cashCents>0?`Record ${dollars(preview.cashCents,true)} payment`:"Apply rental deductions"}</Button></DialogFooter>}
  </DialogContent></Dialog>;
}
