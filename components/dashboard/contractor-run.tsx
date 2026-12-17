"use client";

import { useEffect, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { teamRequest } from "@/lib/team-api";
import { dollars } from "@/lib/dashboard-presentation";
import { studioLocal } from "@/lib/team-schedule.mjs";
import { teamPeriod, periodLabel, payrollDateLabel } from "@/lib/team-payroll-calendar.mjs";
import { payTimeline, readGusto, worksheet } from "@/lib/contractor-run.mjs";
import type { Employee, PayrollState } from "@/lib/dashboard-types";
import { PayrollReminderSettings } from "@/components/payroll-reminder-settings";

type Settings = { enabled: boolean; lead: number; anchor: string; firstWorkDate?: string | null };
type Row = { items:{earnedAt:string;outstandingCents:number}[]; earlierCents:number; employeeId:string; name:string; reviewCount:number; grossCents:number; deductionCents:number; cashCents:number; revision:number };
type Payment = { name?:string; id:string; contractor:string; cents:number; date:string; status:string };

function GustoReview({ through }: { through:string }) {
  const [report,setReport] = useState<Payment[]>();
  const [error,setError] = useState("");
  const [connecting,setConnecting]=useState(false);
  const start = new Date(through+"T12:00Z");
  start.setUTCDate(start.getUTCDate()-13);
  const from = Number.isFinite(start.getTime()) ? start.toISOString().slice(0,10) : "";
  return <details><summary>Check Gusto contractor payments</summary>
    <p>On a computer with Node 22 and the <a href="https://github.com/Gusto/gusto-cli" target="_blank" rel="noreferrer">Gusto CLI</a>, sign in to Gusto and select Smooth Studios. <a download href="./gusto-review.mjs">Download the read-only connector</a> and run this in its folder. Adjust the dates to include the actual payment dates.</p>
    <code>node gusto-review.mjs {from} {through}</code>
    <form className="run-row" onSubmit={async e=>{
      e.preventDefault();
      const form=e.currentTarget;
      const code=String(new FormData(form).get("code")).trim();
      setConnecting(true);setError("");setReport(undefined);form.reset();
      try {
        const response=await fetch("http://127.0.0.1:43761/review",{headers:{"X-Review-Code":code},credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
        if(!response.ok)throw Error();
        setReport(readGusto(await response.json()));
      }catch{setError("Could not read the local connector. Run it again on this computer or use the JSON option below.");}
      finally{setConnecting(false);}
    }}>
      <label>One-time connector code<input name="code" type="password" required autoComplete="off" pattern="[0-9a-f]{36}"/></label>
      <Button type="submit" disabled={connecting}>{connecting?"Reading…":"Read Gusto payments"}</Button>
    </form>
    <p>Compare payment IDs, dates and wages with receipts before recording a payment. Reimbursements are excluded. Data stays in this tab. Nothing is submitted or marked paid.</p>
    <details><summary>Import a JSON file instead</summary>
    <code>gusto contractor-payment list --start-date {from} --end-date {through} --all --json &gt; gusto-payments.json</code>
    <input aria-label="Gusto contractor payment JSON" type="file" accept=".json" onChange={async e=>{
      const file=e.target.files?.[0]; e.target.value=""; setReport(undefined); setError("");
      if(!file)return;
      try {
        if(file.size>5000000)throw Error();
        setReport(readGusto(JSON.parse(await file.text())));
      } catch {setError("Choose a complete, unique Gusto contractor payment report under 5 MB.");}
    }}/>
    </details>
    {error&&<p role="alert">{error}</p>}
    {report&&<><p>{report.length} Gusto payments · Check each status before recording.</p>
      {report.map(p=><div className="run-row" key={p.id}><span>{p.name&&<b>{p.name} · </b>}{p.date} · {p.status}<small>Contractor {p.contractor} · Payment {p.id}</small></span><b>{dollars(p.cents,true)}</b></div>)}
      <Button variant="outline" onClick={()=>setReport(undefined)}>Clear report</Button></>}
  </details>;
}

export function ContractorRun({ token, home, open, payroll, employees=[], review, stale, holds=[] }:{
  token:string; home?:boolean; open?:()=>void; payroll?:PayrollState; employees?:Employee[];
  review?:(id:string,date:string)=>void; stale?:boolean; holds?:string[];
}) {
  const [settings,setSettings]=useState<Settings>();
  const [failed,setFailed]=useState(false);
  const [tick,setTick]=useState(()=>Date.now());
  const now=studioLocal(tick);
  const [result,setResult]=useState<{cycle:string;rows:Row[];date:string;at:number}>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const seq=useRef(0);
  useEffect(()=>{
    let live=true, generation=0;
    async function load(){
      const request=++generation;
      try {const s=await teamRequest<Settings>(token,"/payroll-reminders");if(live&&request===generation){setSettings(s);setFailed(false);}}
      catch {if(live&&request===generation)setFailed(true);}
    }
    void load();
    const timer=setInterval(()=>setTick(Date.now()),30000);
    window.addEventListener("focus",load);
    window.addEventListener("smooth-reminders",load);
    return ()=>{live=false;clearInterval(timer);window.removeEventListener("focus",load);window.removeEventListener("smooth-reminders",load);};
  },[token]);
  const runs=payTimeline(settings,now);
  const next=failed?undefined:runs[0];
  const period=next?teamPeriod(next.nominal,settings):undefined;
  const today=now.slice(0,10);
  const [custom,setCustom]=useState<{cycle:string;date:string}>();
  const cycle=next ? next.nominal + "/" + period?.start : "";
  const date=custom&&custom.cycle===cycle?custom.date:payroll?.suggestedPaymentThrough ?? (period&&period.end<today?period.end:today);
  const setThrough=(value:string)=>setCustom({cycle,date:value});
  const rows=result&&result.date===date && result.cycle===cycle ? result.rows : undefined;
  const outdated=stale || !result || tick-result.at>300000 ||
    rows?.some(row=>row.revision!==payroll?.accountRevision);
  const hold=(r:Row)=>r.reviewCount>0||holds.includes(r.employeeId)||payroll?.reviewPeople?.some(p=>p.employeeId===r.employeeId&&p.count>0);
  async function prepare(){
    const n=++seq.current;
    setBusy(true);setResult(undefined);setError("");
    try {
      if(!payroll?.accounts?.length)throw Error();
      const list:Row[]=[];
      for(const account of payroll.accounts){
        const id=account.employeeId;
        const preview=await teamRequest<Row>(token,"/payroll/payments/preview?employee="+encodeURIComponent(id)+"&through="+date);
        if(n!==seq.current)return;
        if(preview.employeeId!==id || !Number.isSafeInteger(preview.cashCents))throw Error();
        const earlierCents=period ? preview.items.filter(item=>studioLocal(item.earnedAt).slice(0,10)<period.start)
          .reduce((sum,item)=>sum+item.outstandingCents,0) : 0;
        list.push({...preview,earlierCents,name:employees.find(e=>e.id===id)?.name??id});
      }
      setResult({cycle,date,rows:list,at:tick});
    } catch {setError("Could not verify every balance. Refresh Payouts and try again.");}
    finally {setBusy(false);}
  }
  function download(){
    if(!rows||outdated)return;
    const url=URL.createObjectURL(new Blob([worksheet(rows.map(r=>({...r,reviewCount:hold(r)?1:0})),date)],{type:"text/csv"}));
    const link=document.createElement("a");link.href=url;link.download="contractor-review-"+date+".csv";link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="panel contractor-run">
    <div className="run-row"><h2>Contractor pay</h2>{home?<Button variant="outline" onClick={open}>Open Payouts</Button>:<PayrollReminderSettings token={token}/>}</div>
    {failed?<p role="status">Payroll dates unavailable. Reopen Payroll reminders to check.</p>:!settings?<p>Checking payroll dates…</p>:next?
      <div className="run-dates"><div><small>Team pay period</small><b>{periodLabel(next.nominal,settings)}</b><span>{settings?.firstWorkDate && next.nominal === settings.anchor ? "First period" : "Two weeks of work"}</span></div><div><small>{next.status === "Upcoming" ? "Submit in Gusto" : next.status}</small><b>{payrollDateLabel(next.submit)}</b><span>{now >= next.submit + "T19:00" ? "Estimated cutoff passed" : "Noon ET reminder · Est. cutoff 7 PM ET"}</span></div>
      <div><small>Team gets paid</small><b>{payrollDateLabel(next.payday)}</b><span>{next.nominal!==next.payday?"Adjusted for a bank holiday":"Every two weeks"}</span></div></div>
      :<p>Reminders are off. Choose a payday and your Gusto processing speed in Payouts → Payroll reminders.</p>}
    {next?.early&&<p role="status">The bank holiday moves submission before this period ends. Check Gusto for an alternate deposit date or review remaining work separately after Sunday.</p>}
    {!home&&<>
      {next&&!failed&&<details><summary>Next three paydays</summary>
        {runs.map(r=><p key={r.nominal}><b>{periodLabel(r.nominal,settings)}</b><br/>Submit {payrollDateLabel(r.submit)} → Pay {payrollDateLabel(r.payday)}{r.early&&" · Before the period closes, check Gusto"}</p>)}
        <p>Planning estimates based on your settings. Confirm the actual deadline and deposit date in Gusto.</p></details>}
      {period&&<div className="run-row"><span>{period.end>today?"Period still open. Review earnings to date.":"Use the same cutoff for every contractor."}</span>
        <Button variant="outline" disabled={busy||period.end>today||date===period.end} onClick={()=>setThrough(period.end)}>Use period end</Button></div>}
      <p>Include all unpaid work through the date below, including older balances. Future earnings stay out.</p>
      <div className="run-row"><label>Work completed through <input type="date" max={today} value={date} disabled={busy} onChange={e=>setThrough(e.target.value)}/></label>
      <Button disabled={busy||stale||!date||date>today||!payroll?.accounts?.length} onClick={prepare}>{busy?"Checking balances…":rows?"Refresh balances":"Review team pay"}</Button></div>
      {error&&<p role="alert">{error}</p>}
      {rows&&<>{outdated?<p role="status">Refresh balances before using this worksheet.</p>:<>
        <div className="run-row"><b>Ready for review · {dollars(rows.reduce((sum,r)=>sum+(hold(r)?0:r.cashCents),0),true)}</b><Button variant="outline" onClick={download}>Export worksheet</Button></div>
        {rows.map(r=><div key={r.employeeId} className="run-row"><span><b>{r.name}</b> · {dollars(r.cashCents,true)}
          <small>Unpaid {dollars(r.grossCents,true)} · Deduct {dollars(r.deductionCents,true)}</small>
          {r.earlierCents>0&&<small>Includes {dollars(r.earlierCents,true)} from earlier work. Check prior payments.</small>}</span>
          {hold(r)?<strong>Review required</strong>:r.grossCents>0?<Button variant="outline" onClick={()=>review?.(r.employeeId,date)}>Review payment</Button>:<small>Nothing due</small>}</div>)}
        <p>Held balances are excluded from the total. The worksheet is for review only. Confirm the amounts in <a target="_blank" rel="noreferrer" href="https://app.gusto.com/">Gusto</a>, then record each completed payment here.</p>
      </>}</>}
      <GustoReview through={today}/>
    </>}
  </section>;
}
