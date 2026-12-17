import { teamPeriod, periodLabel, payrollDateLabel, suggestedPayday, upcomingPayroll, validPayday, validFirstWorkDate } from "../lib/team-payroll-calendar.mjs";
import { studioLocal } from "../lib/team-schedule.mjs";

async function settings(db) {
  const row = await db.prepare("SELECT enabled, anchor, lead, revision, first_work_date AS firstWorkDate FROM payroll_reminder_settings WHERE id=1").first();
  return { ...row, enabled: Boolean(row.enabled), anchor: row.anchor ?? suggestedPayday() };
}

export async function payrollReminderRoute({ request, db, user, body, fail }) {
  if (user !== "owner") fail(403, "Only the owner can manage payroll reminders.");
  if (request.method === "GET") return settings(db);
  if (request.method !== "PUT") fail(405, "Unsupported payroll reminder action.");
  const input = await body(request);
  if (typeof input.enabled !== "boolean" || !validPayday(input.anchor) || ![1,2,4].includes(input.lead) || !Number.isSafeInteger(input.revision)) {
    fail(400, "Choose a weekday payday and a supported Gusto processing speed.");
  }
  const currentSettings = await settings(db);
  const first = Object.hasOwn(input, "firstWorkDate") ? input.firstWorkDate :
    (input.anchor === currentSettings.anchor ? currentSettings.firstWorkDate : null);
  if (!validFirstWorkDate(first, input.anchor)) fail(400, "The first unpaid day must be on or before the period ends.");
  const result = await db.prepare("UPDATE payroll_reminder_settings SET enabled=?,anchor=?,lead=?,first_work_date=?,revision=revision+1 WHERE id=1 AND revision=?")
    .bind(Number(input.enabled), input.anchor, input.lead, first, input.revision).run();
  const current = await settings(db);
  if (!result.meta.changes && (current.enabled !== input.enabled || current.anchor !== input.anchor || current.lead !== input.lead || current.firstWorkDate !== first)) {
    fail(409, "Payroll reminders changed on another device. Reopen to review the saved settings.");
  }
  return current;
}

export async function queuePayrollReminder(env, now = Date.now()) {
  const row = await env.DB.prepare("SELECT anchor,lead,revision,first_work_date AS firstWorkDate FROM payroll_reminder_settings WHERE id=1 AND enabled=1").first();
  if (!row) return 0;
  const local = studioLocal(now), today = local.slice(0, 10), time = local.slice(11);
  if (time < "12:00" || time >= "19:00") return 0;
  const run = upcomingPayroll(row.anchor, row.lead, today);
  if (!run || run.submit !== today) return 0;
  const payload = {
    title: run.submit<=teamPeriod(run.nominal).end ? "Check early Gusto deadline before period closes" : "Submit contractor pay in Gusto today",
    body: "Work " + periodLabel(run.nominal, row) + ". Estimated cutoff 7 PM ET for " + payrollDateLabel(run.payday) + ". Confirm the deposit date in Gusto.",
    target: "payouts", personId: "owner",
  };
  const result = await env.DB.prepare(`INSERT OR IGNORE INTO payroll_reminder_receipts(nominal,payload,due_at)
    SELECT ?,?,? FROM payroll_reminder_settings WHERE id=1 AND enabled=1 AND revision=?`)
    .bind(run.nominal, JSON.stringify(payload), now, row.revision).run();
  return Number(result.meta.changes);
}
