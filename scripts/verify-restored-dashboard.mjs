import { readRentalPayRates } from "./lib/rental-pay-rates.mjs";
import { rentalPayAt } from "../lib/rental-pay-rates.mjs";
// Read-only deployment checks. No alerts or assignments are sent.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { decryptPayload } from './lib/dashboard-data.mjs';
import { readTeamSettings, resolveEmployees, teamPasswords } from './lib/team-settings.mjs';
import { teamToken } from '../lib/team-auth.mjs';
import { TEAM_API_URL } from '../lib/team-schedule.mjs';
import { isStudioRentalTitle } from '../lib/appointment-categories.mjs';
import { verifyRentalDeductions } from './lib/verify-rental-deductions.mjs';

const root = new URL('..', import.meta.url).pathname;
const config = JSON.parse(await readFile(new URL('../config/studio.config.json', import.meta.url), 'utf8'));
const settings = await readTeamSettings(root, config, process.env.DASHBOARD_PASSWORD_OWNER);
const passwords = teamPasswords(config, settings);
const { profiles } = JSON.parse(await readFile(new URL('../public/data/access.json', import.meta.url), 'utf8'));
const ownerPayload = decryptPayload(JSON.parse(await readFile(new URL('../public/data/owner.json', import.meta.url), 'utf8')), passwords.owner);
const expectedRentals = new Map(ownerPayload.rentals.map(rental => [rental.id, rental]));
// An optional release trailer verifies a reported slot through the owner's
// normal schedule endpoint. Only a count is written to the deployment log.
const releaseEvent = process.env.GITHUB_EVENT_PATH
  ? JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8')) : {};
const slotCheck = releaseEvent.head_commit?.message?.match(/^Schedule-Slot-Check: ([a-f0-9]{64})$/m)?.[1];

// Read-only proof that both the live balance and encrypted snapshot use the new policy.
const ownerProof = await teamToken(passwords.owner, 'owner');
const payrollResponse = await fetch(`${TEAM_API_URL}/payroll`, { cache: 'no-store', redirect: 'error',
  headers: { authorization: `Bearer ${ownerProof}` }, signal: AbortSignal.timeout(20_000) });
if (!payrollResponse.ok) throw new Error('Could not verify live rental deductions.');
const livePayroll = await payrollResponse.json();
for (const payroll of [ownerPayload.payroll, livePayroll]) {
  verifyRentalDeductions(payroll, ownerPayload.rentals, ownerPayload.generatedAt);
}
console.log('Verified rental rates, booking credits and current balances in live and encrypted accounts.');
const waiverCheck = releaseEvent.head_commit?.message?.match(/^Rental-Waiver-Check: ([a-f0-9]{64})$/m)?.[1];
if (waiverCheck) {
  const booking = ownerPayload.rentals.find(r => r.teamRenterId &&
    createHash('sha256').update(r.teamRenterId + '/' + r.id).digest('hex') === waiverCheck);
  if (!booking?.rentalDeductionWaived) throw new Error('Could not verify the selected rental waiver.');
  for (const payroll of [ownerPayload.payroll, livePayroll]) {
    if (payroll.rentalCharges.some(c => c.employeeId === booking.teamRenterId && c.rentalId === booking.id))
      throw new Error('Check the waived rental for a previous deduction.');
  }
  console.log('Verified the waived rental has no payroll deduction in either account view.');
}
const effectiveConfig = { ...config, employees: resolveEmployees(config, settings, passwords) };
effectiveConfig.employees = await readRentalPayRates(effectiveConfig, passwords.owner);
const ratePeople = effectiveConfig.employees;
let checkedRateRentals = 0;
for (const person of ratePeople) {
  const actual = ownerPayload.employees.find(employee => employee.id === person.id)?.compensation;
  if (JSON.stringify(actual) !== JSON.stringify(rentalPayAt(person, effectiveConfig, ownerPayload.generatedAt))) throw new Error('A saved rental rate is missing from the synced dashboard.');
  for (const rental of ownerPayload.rentals.filter(rental => rental.employeePayouts?.[person.id])) {
    const correction = Object.hasOwn(person.rentalPayCorrections ?? {}, rental.id) && person.rentalPayCorrections[rental.id];
    if (!correction && !isStudioRentalTitle(rental.title)) continue;
    const pay = rental.employeePayouts[person.id];
    const policy = correction?.compensation ?? rentalPayAt(person, effectiveConfig, rental.start);
    if (policy.type === 'pending') continue;
    const expected = policy.type === 'hourly' ? Math.round((Date.parse(rental.end) - Date.parse(rental.start)) / 3600000 * policy.hourlyCents) : Math.round(rental.priceCents * policy.rate);
    if ((!correction && rental.categoryId !== 'studio-rentals') || !pay.compensationConfigured || pay.amountCents !== expected) throw new Error('An appointment is missing its configured earnings.');
    checkedRateRentals++;
  }
}
let checkedDetails = 0, checkedRoomRentals = 0, unpricedBookings = 0;
for (const { id, role } of profiles) {
  const password = passwords[id];
  if (!password) throw new Error('A restored account is missing its current credential.');
  const envelope = JSON.parse(await readFile(new URL(`../public/data/${id}.json`, import.meta.url), 'utf8'));
  const payload = decryptPayload(envelope, password);
  if (payload.user?.id !== id || payload.role !== role || payload.history?.deferred || !Array.isArray(payload.rentals)) throw new Error('Restored account data is invalid.');
  const proof = await teamToken(password, id);
  const profileResponse = await fetch(`${TEAM_API_URL}/team-profiles`, { cache: 'no-store', redirect: 'error',
    headers: { authorization: `Bearer ${proof}` }, signal: AbortSignal.timeout(20_000) });
  if (!profileResponse.ok || !Array.isArray((await profileResponse.json()).profiles)) throw new Error('Team profile storage is unavailable for a current account.');
  const response = await fetch(`${TEAM_API_URL}/schedule`, { cache: 'no-store', redirect: 'error',
    headers: { authorization: `Bearer ${proof}` }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Restored scheduling access failed (${response.status}).`);
  const schedule = await response.json();
  if (!Array.isArray(schedule.appointments) || !Array.isArray(schedule.assignments)) throw new Error('Restored schedule is incomplete.');
  if (id === 'owner' && slotCheck) {
    const matches = schedule.appointments.filter(appointment => {
      const slot = [appointment.start, appointment.end, appointment.title];
      return createHash('sha256').update(JSON.stringify(slot)).digest('hex') === slotCheck;
    });
    console.log(`Reported slot on live owner schedule: ${matches.length} matching booking(s), ${matches.filter(a => a.priceCents === null).length} without a listed price.`);
  }
  for (const appointment of schedule.appointments) {
    const expected = expectedRentals.get(appointment.id);
    if (!expected && appointment.priceCents === null) {
      if (!appointment.customer || appointment.fullyPaid !== undefined) throw new Error('Invalid schedule-only booking.');
      if (id === 'owner') unpricedBookings++;
      continue;
    }
    if (!expected || appointment.rentalDetails !== expected.rentalDetails ||
        appointment.fullyPaid !== expected.fullyPaid || appointment.paidOnlineCents !== expected.paidOnlineCents) {
      throw new Error('Live appointment details or customer balance do not match the imported Calendar data.');
    }
    if (/\bstudio\b.*\brental\b|\brental\b.*\bstudio\b/i.test(appointment.title) && !appointment.rentalDetails) {
      throw new Error('A studio rental is missing its imported booking details.');
    }
    if (appointment.rentalDetails) checkedDetails++;
    if (/\bstudio\s+[ab]\s+rental\b/i.test(appointment.title)) checkedRoomRentals++;
  }
  if (id !== 'owner' && (schedule.assignments.some(item => item.employeeId !== id) ||
      schedule.appointments.some(item => item.acceptedEmployeeIds.some(person => person !== id)))) throw new Error('Restored schedule account isolation failed.');
}
console.log(`Verified encrypted sign-in data and live scheduling access for ${profiles.length} current accounts.`);
console.log(`Verified team profile access and ${ratePeople.length} saved rental pay policies in the synced dashboard.`);
console.log(`Verified rate-based rental pay on ${checkedRateRentals} accepted rental assignments, including named Studio A/B rentals.`);
console.log(`Verified live booking details and customer balances on ${checkedDetails} visible rental records, including ${checkedRoomRentals} Studio A/B records across those accounts.`);
console.log(`Verified ${unpricedBookings} bookings without a listed price on the live owner schedule.`);
