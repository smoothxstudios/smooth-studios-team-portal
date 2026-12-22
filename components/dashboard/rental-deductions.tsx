import { ChevronDown } from "lucide-react";
import { dollars, formatDate } from "@/lib/dashboard-presentation";
import type { Employee, PayrollState, Rental } from "@/lib/dashboard-types";
import { rentalDeductionDateEligible, TEAM_RATE_DISCOUNT_CENTS } from "@/lib/team-rental-policy.mjs";

export function RentalBreakdown({ charge }: { charge: {
  priceCents: number; discountCents?: number; creditCents?: number; appliedCents: number;
} }) {
  if (!charge.discountCents) return null;
  return <small>{dollars(charge.priceCents, true)} rental − {dollars(charge.discountCents, true)} team discount
    {!!charge.creditCents && ` − ${dollars(charge.creditCents, true)} already paid`}
    {charge.appliedCents > 0 && ` · ${dollars(charge.appliedCents, true)} already deducted`}
  </small>;
}

export function RentalDeductions({ charges, employees, rentals, isOwner, policies = [] }: {
  charges: NonNullable<PayrollState["rentalCharges"]>;
  employees: Employee[];
  rentals: Rental[];
  isOwner: boolean;
  policies?: PayrollState["rentalPolicies"];
}) {
  const bookingDates = new Map(rentals.map(rental => [rental.id, rental.start]));
  const eligible = charges.filter(charge => {
    if (charge.needsReview) return true;
    const start = charge.startAt ?? bookingDates.get(charge.rentalId);
    const teamStart = policies.find(policy => policy.employeeId === charge.employeeId)?.startDate ?? null;
    return start ? rentalDeductionDateEligible(start, teamStart) : false;
  }).sort((a, b) => Date.parse(b.startAt ?? b.earnedAt) - Date.parse(a.startAt ?? a.earnedAt));
  if (!eligible.length) return null;
  return <details className="panel rental-deductions">
    <summary><h2>Rental deductions</h2><span className="rental-deductions-count">{eligible.length}</span><ChevronDown size={18} aria-hidden="true" /></summary>
    <div className="rental-deductions-content">
      <p>For rentals from Dec 20, 2026, we subtract {dollars(TEAM_RATE_DISCOUNT_CENTS)} once from the regular price, then credit money already paid. A $0 checkout through Rent Studio A leaves the discounted rental due from pay after it ends.</p>
      <ul>{eligible.map(charge => <li key={`${charge.employeeId}:${charge.rentalId}`}>
        <div className="rental-deduction-description">
          <strong>{isOwner ? `${employees.find(person => person.id === charge.employeeId)?.name ?? charge.employeeId} · ` : ""}{charge.title}</strong>
          <span>{formatDate(charge.startAt ?? bookingDates.get(charge.rentalId) ?? charge.earnedAt)}{charge.appliedCents > 0 && !charge.needsReview ? charge.outstandingCents === 0 ? " · Applied" : " · Partly applied" : ""}</span>
          <RentalBreakdown charge={charge} />
        </div>
        <strong className="rental-deduction-amount">{charge.needsReview ? "Review" : `−${dollars(charge.amountCents, true)}`}</strong>
        {charge.needsReview && <p className="rental-deduction-review" role="alert">This rental changed after a deduction. Review its saved payment.</p>}
      </li>)}</ul>
    </div>
  </details>;
}
