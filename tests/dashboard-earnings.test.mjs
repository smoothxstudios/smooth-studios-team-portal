import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { loadDashboardModule } from "./helpers/load-dashboard-module.mjs";

const { dashboardRentals, dashboardEarnings, annualEarnings, earningsYears } = loadDashboardModule("lib/dashboard-earnings.ts");
mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-03T16:00:00Z") });
test.after(() => mock.timers.reset());

// This booking and creative work both belong to December in Tallahassee.
const booking = {
  id: "one", start: "2027-01-01T01:00:00Z", end: "2027-01-01T02:00:00Z",
  priceCents: 10000, paidOnlineCents: 10400, fullyPaid: true, assignedEmployeeIds: ["a", "b"],
  employeePayouts: {
    a: { amountCents: 3000, paidAmountCents: 1000, outstandingCents: 2000, paid: false },
    b: { amountCents: 1200, paid: true },
  },
};
const upcoming = {
  ...booking, id: "two", start: "2027-01-06T12:00:00Z", end: "2027-01-06T13:00:00Z",
  paidOnlineCents: 5000, fullyPaid: false, employeePayouts: { a: { amountCents: 1800 }, b: { amountCents: 1200 } },
};
const work = {
  status: "approved", employeeId: "a", amountCents: 900, approvedAt: booking.end, payments: [{ amountCents: 300 }],
};

test("home and reporting agree on tips, partial payouts, team shares and creative work", () => {
  const { metrics, monthly, upcomingCount } = dashboardEarnings([booking, upcoming], [work]);
  assert.deepEqual(metrics, { revenue: 10400, paid: 2500, owed: 2600, projected: 3000 });
  assert.deepEqual(monthly[11], { month: "Dec", revenue: 10400, paid: 2500, owed: 2600, payroll: 5100 });
  assert.deepEqual(monthly[0], { month: "Jan", revenue: 0, paid: 0, owed: 0, payroll: 3000 });
  assert.equal(upcomingCount, 1);
  assert.equal(monthly.length, 12);
});

test("cancellations, missing assignments and open client balances add no earned pay", () => {
  const unpaid = { ...upcoming, start: booking.start, end: booking.end };
  const rentals = [unpaid, { ...unpaid, fullyPaid: true, assignedEmployeeIds: [] },
    { ...upcoming, canceled: true }, { ...unpaid, fullyPaid: true, cancelled: true }];
  const { metrics, upcomingCount } = dashboardEarnings(rentals, []);
  assert.deepEqual(metrics, { revenue: 0, paid: 0, owed: 0, projected: 0 });
  assert.equal(upcomingCount, 0);
  assert.equal(annualEarnings(rentals, [], "a", 2026).metrics.owed, 0);
});

test("synced account balances replace the estimate without changing the monthly breakdown", () => {
  const accounts = [{ employeeId: "a", payableCents: 0 }, { employeeId: "b", payableCents: 520 }];
  const employee = dashboardEarnings([booking, upcoming], [work], "a", accounts);
  assert.deepEqual(employee.metrics, { revenue: 10400, paid: 1300, owed: 0, projected: 1800 });
  assert.equal(employee.monthly[11].owed, 2600);
  assert.equal(dashboardEarnings([booking], [work], undefined, accounts).metrics.owed, 520);
  assert.equal(dashboardEarnings([booking], [work], undefined, []).metrics.owed, 0);
  assert.equal(dashboardEarnings([booking], [work], "a").metrics.owed, 2600);
  assert.equal(dashboardEarnings([booking], [], "unassigned").metrics.paid, 0);
});

test("year picker uses studio dates and keeps the current net balance on prior years", () => {
  const rentals = [upcoming, booking];
  const older = { ...work, earnedAt: "2024-07-02T14:00:00Z" };
  assert.deepEqual(earningsYears(rentals, [work, older], 2027), [2027, 2026, 2024]);
  const result = annualEarnings(rentals, [work, older], "a", 2026, { employeeId: "a", payableCents: 0 });
  assert.deepEqual(result.rentals, [booking]);
  assert.deepEqual(result.metrics, { revenue: 0, paid: 1300, owed: 0, projected: 0 });
  assert.deepEqual(result.monthly[11], { month: "Dec", paid: 1300, owed: 2600 });
  assert.equal(annualEarnings(rentals, [work], "a", 2027).metrics.projected, 1800);
});

test("ordering before and after payroll sync never mutates the source appointments", () => {
  const rentals = Object.freeze([booking, upcoming]);
  const before = structuredClone(rentals);
  assert.equal(dashboardRentals(rentals)[0].id, "two");
  const adjusted = dashboardRentals(rentals, {
    allocations: [{ kind: "rental", sourceId: "one", employeeId: "a", amountCents: 500, cashFloorCents: 1000 }],
  });
  assert.equal(adjusted[1].employeePayouts.a.paidAmountCents, 1500);
  assert.deepEqual(rentals, before);
});
