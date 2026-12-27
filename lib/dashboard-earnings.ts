import { creativeEarningDate, creativeEarnings } from "@/lib/creative-work.mjs";
import { paidEarnings, rentalState, unpaidEarnings } from "@/lib/dashboard-presentation";
import type { PayrollAccount, PayrollState, Rental } from "@/lib/dashboard-types";
import { employeeEarningsForYear } from "@/lib/employee-home.mjs";
import { recognizedRevenue } from "@/lib/owner-finances.mjs";
import { applyRentalAdvances } from "@/lib/payroll-advances.mjs";
import { studioLocal } from "@/lib/team-schedule.mjs";
import type { CreativeAssignment } from "@/lib/use-creative-work";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function dashboardRentals(rentals: Rental[], payroll?: PayrollState) {
  // The advance helper returns its input until the first payroll sync.
  return [...applyRentalAdvances(rentals, payroll)].sort((a, b) => Date.parse(b.start) - Date.parse(a.start));
}

/** The home balance spans all years. Monthly reports use the same rental and payout decisions. */
export function dashboardEarnings(
  rentals: Rental[],
  items: CreativeAssignment[],
  employeeId?: string,
  accounts?: PayrollAccount[],
) {
  const work = creativeEarnings(items);
  const metrics = { revenue: 0, ...work.metrics };
  const monthly = MONTHS.map((month, index) => {
    const { paid, owed } = work.monthly[index];
    return { month, revenue: 0, payroll: paid + owed, paid, owed };
  });
  let upcomingCount = 0;

  for (const rental of rentals) {
    const month = monthly[Number(studioLocal(rental.start).slice(5, 7)) - 1];
    const revenue = recognizedRevenue(rental);
    metrics.revenue += revenue;
    month.revenue += revenue;

    const state = rentalState(rental, employeeId);
    if (state === "upcoming") upcomingCount++;
    const payouts = employeeId ? [rental.employeePayouts[employeeId]] : Object.values(rental.employeePayouts);
    for (const payout of payouts) {
      if (!payout) continue;
      const paid = paidEarnings(payout);
      const owed = state === "earned" ? unpaidEarnings(payout) : 0;
      metrics.paid += paid;
      metrics.owed += owed;
      if (state === "upcoming") metrics.projected += payout.amountCents;
      month.payroll += payout.amountCents;
      month.paid += paid;
      month.owed += owed;
    }
  }

  // Synced balances already include deductions. Even an empty account list is authoritative.
  if (accounts) {
    metrics.owed = accounts.reduce(
      (sum, account) => (!employeeId || account.employeeId === employeeId ? sum + account.payableCents : sum),
      0,
    );
  }
  return { metrics, monthly, upcomingCount };
}

export function earningsYears(rentals: Rental[], items: CreativeAssignment[], currentYear: number) {
  const years = new Set([currentYear]);
  for (const rental of rentals) years.add(Number(studioLocal(rental.start).slice(0, 4)));
  for (const item of items) years.add(Number(studioLocal(creativeEarningDate(item)).slice(0, 4)));
  return [...years].sort((a, b) => b - a);
}

/** The year picker narrows the chart and appointment list, while the payable balance stays current. */
export function annualEarnings(
  rentals: Rental[],
  items: CreativeAssignment[],
  employeeId: string,
  year: number,
  account?: PayrollAccount,
) {
  const rental = employeeEarningsForYear(rentals, employeeId, year);
  const work = creativeEarnings(items, year);
  return {
    rentals: rental.rentals,
    metrics: {
      ...rental.metrics,
      paid: rental.metrics.paid + work.metrics.paid,
      owed: account?.payableCents ?? rental.metrics.owed + work.metrics.owed,
      projected: rental.metrics.projected + work.metrics.projected,
    },
    monthly: rental.monthly.map((month, index) => ({
      ...month,
      paid: month.paid + work.monthly[index].paid,
      owed: month.owed + work.monthly[index].owed,
    })),
  };
}
