import { studioCalendarDay } from './studio-calendar.mjs';
import { TEAM_RATE_DISCOUNT_CENTS } from './team-rental-policy.mjs';

// Studio A's active Acuity types and Add Time options. Lock this quote when
// requested, so a later catalogue change cannot reprice an approved rental.
export const PERSONAL_RENTAL_MINUTES = [30, 60, 90, 120, 150, 180];
export function personalRentalQuote(minutes) {
  if (!PERSONAL_RENTAL_MINUTES.includes(minutes)) return null;
  const priceCents = minutes === 30 ? 3500 : 5000 + (minutes - 60) / 30 * 2500;
  const discountCents = Math.min(priceCents, TEAM_RATE_DISCOUNT_CENTS);
  return { priceCents, discountCents, deductionCents: priceCents - discountCents };
}

export function personalRentalStarts(bookings, day, minutes, now) {
  if (!personalRentalQuote(minutes)) return [];
  const { rooms } = studioCalendarDay(bookings, day);
  const slots = [];
  const step = 30 * 60000;
  for (const gap of rooms.find(room => room.room === 'A').gaps) {
    for (let t = Math.ceil(Date.parse(gap.start) / step) * step; t + minutes * 60000 <= Date.parse(gap.end); t += step) {
      if (t > now) slots.push(new Date(t).toISOString());
    }
  }
  return slots;
}
