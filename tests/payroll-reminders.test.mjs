import test from "node:test";
import assert from "node:assert/strict";
import { bankingDay, mondayOptions, teamPeriod, suggestedPayday, upcomingPayroll, validPayday } from "../lib/team-payroll-calendar.mjs";
import { queuePayrollReminder } from "../team-api/payroll-reminders.mjs";
import { fixture } from "./helpers/notification-fixture.mjs";

const anchor = "2026-12-11";
test("biweekly payroll counts settlement days, moves holiday paydays earlier and retains Friday cadence", () => {
  assert.equal(suggestedPayday(Date.parse("2026-12-05T18:00Z")), "2026-12-14");
  for (const [lead, expected] of [[4,"2026-12-07"],[2,"2026-12-09"],[1,"2026-12-10"]]) {
    assert.equal(upcomingPayroll(anchor, lead, "2026-12-05").submit, expected);
  }
  assert.deepEqual(upcomingPayroll(anchor, 4, "2026-12-12"), { nominal:"2026-12-25", payday:"2026-12-24", submit:"2026-12-18" });
  assert.equal(upcomingPayroll(anchor, 4, "2026-12-25").payday, "2027-01-08");
  assert.equal(upcomingPayroll("2026-11-27", 4, "2026-11-20").submit, "2026-11-20");
  assert.equal(bankingDay("2026-07-03"), true);
  assert.equal(bankingDay("2027-07-05"), false);
  for (const day of ["2026-02-30", "2026-12-05", "", null]) assert.equal(validPayday(day), false);
});

test("only the owner can configure alerts and only one notice is queued per payroll cycle", async t => {
  const f = await fixture(); t.after(f.close);
  const now = Date.parse("2026-12-07T17:00:00Z"), path = "/payroll-reminders";
  const read = await f.call("owner", path);
  assert.equal(read.data.enabled, false);
  assert.equal(await queuePayrollReminder(f.env, now), 0);
  const input = { enabled:true, anchor, lead:4, revision:0 };
  for (const person of ["sync", "jordyn"]) {
    assert.equal((await f.call(person, path)).status, 403);
    assert.equal((await f.call(person, path, input, "PUT")).status, 403);
  }
  assert.equal((await f.call("owner", path, {...input, lead:3}, "PUT")).status, 400);
  const save = await f.call("owner", path, input, "PUT");
  assert.equal(save.status, 200);
  assert.equal((await f.call("owner", path, input, "PUT")).status, 200);
  assert.equal((await f.call("owner", path, {...input, lead:2}, "PUT")).status, 409);
  assert.equal(await queuePayrollReminder(f.env, now - 60000), 0);
  const results = await Promise.all([queuePayrollReminder(f.env, now), queuePayrollReminder(f.env, now)]);
  assert.deepEqual(results.sort(), [0,1]);
  const alert = f.DB.sqlite.prepare("SELECT user_id, body, target FROM team_inbox WHERE id LIKE 'payroll_reminder_%'").get();
  assert.equal(alert.user_id, "owner");
  assert.match(alert.body, /Fri, Dec 11/);
  assert.equal(alert.target, "payouts");
  assert.equal(await queuePayrollReminder(f.env, Date.parse("2026-12-18T17:01Z")), 1);
  const off = await f.call("owner", path, {...save.data, enabled:false}, "PUT");
  assert.equal(off.data.enabled,false);
  assert.equal(await queuePayrollReminder(f.env, Date.parse("2027-01-04T17:00Z")), 0);
});

test("a short first period ends Sunday, then every two weeks even across bank holidays", async t => {
  const f=await fixture(); t.after(f.close);
  const options=mondayOptions(Date.parse("2026-12-17T18:00Z"));
  assert.deepEqual(options.slice(0,2),["2026-12-28","2027-01-04"]);
  assert.ok(options.every(d=>new Date(d).getUTCDay()===1));
  const input={anchor:options[1],enabled:true,revision:0,lead:4,firstWorkDate:"2026-12-17"};
  const path="/payroll-reminders";
  for (const firstWorkDate of ["2026-12-28","2026-11-31"]) {
    assert.equal((await f.call("owner",path,{...input,firstWorkDate},"PUT")).status,400);
  }
  assert.equal((await f.call("owner",path,input,"PUT")).status,200);
  const saved=(await f.call("owner",path)).data;
  assert.deepEqual(teamPeriod(saved.anchor,saved),{start:"2026-12-17",end:"2026-12-27"});
  assert.deepEqual(teamPeriod("2027-01-18",saved),{start:"2026-12-28",end:"2027-01-10"});
  assert.deepEqual(upcomingPayroll(saved.anchor,saved.lead,"2027-01-05"),{nominal:"2027-01-18",payday:"2027-01-15",submit:"2027-01-11"});
  assert.equal(await queuePayrollReminder(f.env,Date.parse("2026-12-18T17:00Z")),0);
  assert.equal(await queuePayrollReminder(f.env,Date.parse("2026-12-28T17:00Z")),1);
  const alert=f.DB.sqlite.prepare("SELECT body FROM team_inbox WHERE id LIKE 'payroll_reminder_%'").get();
  assert.match(alert.body,/Dec 17, 2026 – Dec 27, 2026.*Mon, Jan 4, 2027/);
});
