import test from "node:test";
import assert from "node:assert/strict";
import { canUploadContent, vaultUploadUrl } from "../lib/vault-upload.mjs";
import { searchHelp } from "../lib/dashboard-help.mjs";

import { appointmentCancelled, withAppointmentLifecycle } from "../lib/appointment-lifecycle.mjs";
import { contentAppointments } from "../team-api/content-appointments.mjs";
import { loadDashboardModule } from "./helpers/load-dashboard-module.mjs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const booking = { id: "booking-test", start: "2026-12-17T21:00:00Z", end: "2026-12-17T22:00:00Z" };
test("vault prompts follow actual booking times and only allow appointment uploads from the start onward", () => {
  const start = Date.parse(booking.start), end = Date.parse(booking.end);
  assert.equal(canUploadContent(undefined, start), false);
  assert.equal(canUploadContent(booking, start - 1), false);
  for(const now of [start,end-1,end,end+86400000]) assert.equal(canUploadContent(booking, now), true);
  for(const extra of [{cancelled:true},{canceled:true},{status:"cancelled"},{title:"Canceled: Photoshoot"},{id:""},{end:booking.start}]){
    assert.equal(canUploadContent({...booking,...extra}, end),false);
  }
});
test("appointment links match the vault, use the studio day, and distinguish overlapping bookings", async () => {
  const url = await vaultUploadUrl(booking.id, booking.start);
  assert.equal(url, "https://content.smoothstudios.co/#upload=f44a8e26cc9caac17fea3f2e25cbeace59ef3b28e55e967701dc6822ce408834&day=2026-12-17");
  assert.notEqual(url, await vaultUploadUrl("other", booking.start));
  assert.equal(url, await vaultUploadUrl(booking.id, "2026-12-18T01:00:00Z"));
  assert.doesNotMatch(url, /booking-test/);
  for (const role of [true, false]) assert.ok(searchHelp("upload content", role).some(a => a.id === "vault-upload"));
});

test("past unstaffed appointments allow uploads with no pay or staffing change", () => {
  const now = Date.parse(booking.end) + 1;
  const raw = { ...booking, title: "Headshots", acceptedEmployeeIds: [] };
  const unstaffed = withAppointmentLifecycle(raw, [], now);
  assert.equal(appointmentCancelled(unstaffed, [], now), true);
  assert.equal(canUploadContent(unstaffed, now), true);
  assert.deepEqual(unstaffed.acceptedEmployeeIds, []);
  assert.equal(appointmentCancelled(unstaffed, [], now), true);
  const canceled = withAppointmentLifecycle({...raw, id:"cancelled", cancelled:true}, [], now);
  assert.equal(canUploadContent(canceled, now), false);
  const overnight = {...raw, id:"overnight", start:"2026-12-18T04:30Z", end:"2026-12-18T06:00Z"};
  const snapshot={appointments:[raw, canceled, overnight]};
  assert.deepEqual(contentAppointments(snapshot,"2026-12-17",now).map(a=>a.id),[booking.id]);
  assert.deepEqual(contentAppointments(snapshot,"2026-12-18",Date.parse("2026-12-18T05:15Z")).map(a=>a.id),["overnight"]);
});

test("owner day and team week show a separate Upload Content action for each eligible booking", () => {
  const {OwnerScheduleDay} = loadDashboardModule("components/owner-schedule-day.tsx");
  const {EmployeeScheduleWeek} = loadDashboardModule("components/scheduling/employee-schedule.tsx");
  const ended={...booking,start:"2024-12-17T21:00:00Z",end:"2024-12-17T22:00:00Z"};
  const now=Date.parse(ended.end)+1;
  const items=[ended, {...ended,id:"second"}, {...ended,id:"canceled",cancelled:true}].map(b=>({
    ...b,title:"Studio rental",customer:"Client",acceptedEmployeeIds:["jordyn"],calendarInvitations:[]
  }));
  const entries=items.map(appointment=>({...appointment,kind:"work",status:"confirmed",employeeIds:["jordyn"],appointment}));
  const day="2024-12-17";
  const renderDay=at=>renderToStaticMarkup(createElement(OwnerScheduleDay,{day,today:day,now:at,entries}));
  assert.doesNotMatch(renderDay(Date.parse(ended.start)-1),/Upload Content/);
  assert.equal((renderDay(now).match(/Upload Content/g)??[]).length,2);
  const week=renderToStaticMarkup(createElement(EmployeeScheduleWeek,{userId:"jordyn",week:day,schedule:{appointments:items,assignments:[],blocks:[]}}));
  assert.equal((week.match(/Upload Content/g)??[]).length,2);
});
