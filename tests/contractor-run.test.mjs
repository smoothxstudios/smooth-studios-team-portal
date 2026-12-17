import test from "node:test";
import assert from "node:assert/strict";
import { payTimeline, readGusto, worksheet } from "../lib/contractor-run.mjs";

test("biweekly deadlines preserve cadence through Christmas",()=>{
  const settings={anchor:"2026-12-11",lead:4,enabled:true};
  const runs=payTimeline(settings,"2026-12-18T12:00");
  assert.deepEqual(runs.map(r=>r.payday),["2026-12-24","2027-01-08","2027-01-22"]);
  assert.equal(runs[0].status,"Submit today");
  assert.match(payTimeline(settings,"2026-12-18T19:00")[0].status,/Check/);
  assert.deepEqual(payTimeline({...settings,enabled:false},"2026-12-18T12:00"),[]);
});
test("Gusto reports exclude reimbursements and reject duplicates and partial pages",()=>{
  const p={uuid:"p",date:"2026-11-10",wage_total:"14.01",reimbursement:"80.00"};
  const report={ok:true,data:{contractor_payments:[{contractor_uuid:"c",payments:[p]}]}};
  assert.equal(readGusto(report)[0].cents,1401);
  assert.throws(()=>readGusto({...report,next:"page"}));
  report.data.contractor_payments[0].payments.push(p);
  assert.throws(()=>readGusto(report));
});
test("worksheet protects spreadsheet cells and preserves cents",()=>{
  const csv=worksheet([{name:"=Bad",grossCents:2500,deductionCents:201,cashCents:2299,reviewCount:1}],"2026-12-15");
  assert.match(csv,/'=Bad/);assert.match(csv,/22.99/);assert.match(csv,/Hold for review/);
});
import {teamPeriod} from "../lib/team-payroll-calendar.mjs";
test("Monday periods stay contiguous over bank holidays, DST and New Year",()=>{
  assert.deepEqual(teamPeriod("2026-12-28"),{start:"2026-12-07",end:"2026-12-20"});
  for(const day of ["2027-01-18","2027-03-15","2027-11-08"]){
    const [first,second]=payTimeline({anchor:day,lead:4,enabled:true},"2026-12-01T00:00");
    assert.equal(Date.parse(teamPeriod(second.nominal).start)-Date.parse(teamPeriod(first.nominal).end),86400000);
    assert.ok(first.submit>teamPeriod(first.nominal).end);
  }
});

test("a double holiday flags the early deadline without shifting the work period",()=>{
  const [run]=payTimeline({enabled:true,anchor:"2029-01-01",lead:4},"2028-12-20T10:00");
  assert.equal(run.submit,"2028-12-22");
  assert.equal(run.early,true);
  assert.equal(teamPeriod(run.nominal).end,"2028-12-24");
});
