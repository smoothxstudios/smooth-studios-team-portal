import { studioLocal } from './team-schedule.mjs';

export const TEAM_RENTAL_DEDUCTION_START = '2026-09-25';

export function validRentalDeductionStart(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
}

// Both cutoffs use the booking's start date in studio time, including overnight rentals.
/** @param {string} start @param {string | null} [teamStart] */
export function rentalDeductionDateEligible(start, teamStart = null) {
  if (!Number.isFinite(Date.parse(start)) || (teamStart !== null && !validRentalDeductionStart(teamStart))) return false;
  const date = studioLocal(start).slice(0, 10);
  return date >= TEAM_RENTAL_DEDUCTION_START && (teamStart === null || date >= teamStart);
}

// Use the local start of each rental, including rentals that cross midnight.
// Previously recorded work and the original Acuity price stay unchanged.
export const TEAM_RATE_START = '2026-12-20';
export const TEAM_RATE_DISCOUNT_CENTS = 1500;

export function usesTeamRate(booking) {
  return Boolean(booking?.teamRenterId && !booking.cancelled &&
    rentalDeductionDateEligible(booking.start, TEAM_RATE_START));
}

export function rentalChargeTerms(booking) {
  const price = Math.max(0, booking.priceCents ?? 0);
  const teamRate = usesTeamRate(booking);
  const discountCents = teamRate ? Math.min(price, TEAM_RATE_DISCOUNT_CENTS) : 0;
  const rate = price - discountCents;
  // Only count money already collected once. Acuity's original quote remains
  // separate from the staff discount and prior payroll deductions.
  const creditCents = teamRate
    ? Math.min(rate, booking.fullyPaid === true ? price : Math.max(0, booking.paidOnlineCents ?? 0))
    : 0;
  const amountCents = booking.rentalDeductionWaived ? 0 : rate - creditCents;
  return { discountCents, creditCents, amountCents };
}
