import { studioLocal } from "./team-schedule.mjs";

const dayMs = 86_400_000;
const utcDay = day => new Date(day + "T12:00:00Z");
const move = (day, days) => new Date(utcDay(day).getTime() + days * dayMs).toISOString().slice(0, 10);
const fixedHolidays = new Set(["01-01", "06-19", "07-04", "11-11", "12-25"]);

export function validPayday(day) {
  if (typeof day !== "string" || !/^20\d\d-\d\d-\d\d$/.test(day)) return false;
  const date = utcDay(day);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(day) &&
    date.getUTCDay() >= 1 && date.getUTCDay() <= 5;
}

// Federal Reserve Banks observe Sunday holidays on Monday and operate on Fridays
// preceding Saturday holidays. Count settlement days using civil dates across DST.
export function bankingDay(day) {
  const date = utcDay(day), weekday = date.getUTCDay(), month = date.getUTCMonth() + 1, n = date.getUTCDate();
  if (weekday === 0 || weekday === 6 || fixedHolidays.has(day.slice(5))) return false;
  if (weekday === 1) {
    if (fixedHolidays.has(move(day, -1).slice(5))) return false;
    if ((month === 1 || month === 2) && n >= 15 && n <= 21) return false;
    if (month === 5 && n >= 25 || month === 9 && n <= 7 || month === 10 && n >= 8 && n <= 14) return false;
  }
  return !(weekday === 4 && month === 11 && n >= 22 && n <= 28);
}

function cycle(nominal, lead) {
  let payday = nominal;
  while (!bankingDay(payday)) payday = move(payday, -1);
  let submit = payday;
  for (let left = lead; left > 0;) {
    submit = move(submit, -1);
    if (bankingDay(submit)) left--;
  }
  return { nominal, payday, submit };
}

export function upcomingPayroll(anchor, lead, today) {
  if (!validPayday(anchor) || ![1, 2, 4].includes(lead)) return null;
  const elapsed = utcDay(today).getTime() - utcDay(anchor).getTime();
  const nominal = move(anchor, 14 * Math.max(0, Math.floor(elapsed / (14 * dayMs))));
  const current = cycle(nominal, lead);
  return current.payday >= today ? current : cycle(move(nominal, 14), lead);
}

export function suggestedPayday(now = Date.now()) {
  const local = studioLocal(now), today = local.slice(0, 10);
  let monday = move(today, (1 - utcDay(today).getUTCDay() + 7) % 7);
  while (cycle(monday, 4).submit + "T12:00" <= local) monday = move(monday, 7);
  return monday;
}

export const payrollDateLabel = day => utcDay(day).toLocaleDateString("en-US", {
  timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric",
});

// Use the nominal payday so bank holidays never move work between periods.
/** @param {string} nominal @param {{anchor:string, firstWorkDate?:string|null}} [settings] */
export function teamPeriod(nominal, settings) {
  const monday = move(nominal, -((utcDay(nominal).getUTCDay() + 6) % 7));
  const first = settings?.anchor === nominal && settings.firstWorkDate;
  return { start: first || move(monday, -21), end: move(monday, -8) };
}
/** @param {string} nominal @param {{anchor:string, firstWorkDate?:string|null}} [settings] */
export function periodLabel(nominal, settings) {
  const {start,end}=teamPeriod(nominal, settings);
  const label = day => utcDay(day).toLocaleDateString("en-US",{timeZone:"UTC",month:"short",day:"numeric",year:"numeric"});
  return label(start)+" – "+label(end);
}


export function validFirstWorkDate(day, anchor) {
  if (day == null) return true;
  if (!validPayday(anchor) || typeof day !== "string" || !/^20\d\d-\d\d-\d\d$/.test(day)) return false;
  return Number.isFinite(utcDay(day).getTime()) && utcDay(day).toISOString().startsWith(day) &&
    day <= teamPeriod(anchor).end;
}

// Keep holiday Mondays as anchors. Only the bank deposit moves.
export function mondayOptions(now = Date.now()) {
  const first = suggestedPayday(now);
  return Array.from({length: 8}, (_, i) => move(first, 7 * i));
}
