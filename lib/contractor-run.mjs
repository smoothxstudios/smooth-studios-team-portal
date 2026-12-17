import { teamPeriod, upcomingPayroll } from "./team-payroll-calendar.mjs";

export function payTimeline(settings, local) {
  if (!settings?.enabled) return [];
  const cycle = upcomingPayroll(settings.anchor, settings.lead, local.slice(0, 10));
  if (!cycle) return [];
  return [0, 14, 28].map(offset => {
    const date = new Date(cycle.nominal + "T12:00Z");
    date.setUTCDate(date.getUTCDate() + offset);
    const anchor = date.toISOString().slice(0,10);
    const run = upcomingPayroll(anchor, settings.lead, anchor < local.slice(0,10) ? anchor : local.slice(0,10));
    const status = local >= run.submit + "T19:00" ? "Check deposit date in Gusto" :
      local.slice(0,10) === run.submit ? "Submit today" : "Upcoming";
    return { ...run, status, early:run.submit<=teamPeriod(run.nominal).end };
  });
}

export function readGusto(report) {
  const groups = report?.ok && report.data?.contractor_payments;
  if (!Array.isArray(groups) || report.next) throw Error("Choose a complete Gusto contractor payment report.");
  const seen = new Set();
  return groups.flatMap(group => (group.payments ?? [group]).map(payment => {
    const contractor = payment.contractor_uuid || group.contractor_uuid;
    const cents = Math.round(Number(payment.wage_total) * 100);
    if (typeof contractor !== "string" || !contractor || typeof payment.uuid !== "string" || !payment.uuid ||
        seen.has(payment.uuid) || !/^\d{4}-\d{2}-\d{2}$/.test(payment.date) ||
        !/^\d+(\.\d{1,2})?$/.test(String(payment.wage_total)) || !Number.isSafeInteger(cents)) {
      throw Error("The report has duplicate or incomplete payments. Export it again.");
    }
    seen.add(payment.uuid);
    return { name:typeof payment.name==="string"?payment.name:undefined, id: payment.uuid, contractor, cents, date: String(payment.date), status: String(payment.status || "Verify in Gusto") };
  }));
}

export function worksheet(rows, through) {
  const quote = value => '"' + String(value).replace(/^([\s]*[=+@-])/, "'$1").replaceAll('"','""') + '"';
  return [["Contractor","Work through","Earned unpaid USD","Included prior unpaid USD","Rental deduction USD","Payable USD","Review"],
    ...rows.map(r => [r.name,through,...[r.grossCents,r.earlierCents??0,r.deductionCents,r.cashCents].map(c => (c/100).toFixed(2)),
      r.reviewCount ? "Hold for review" : "Verify in Gusto"])]
    .map(row => row.map(quote).join(",")).join("\r\n");
}
