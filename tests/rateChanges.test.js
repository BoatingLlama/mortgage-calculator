import test from "node:test";
import assert from "node:assert/strict";
import { calculateInterestAcrossRateChanges, validateRateChanges } from "../src/core/rateChanges.js";
import { calculateHistoricalPosition } from "../src/core/historicalReplay.js";

test("rate change applies only from its effective date", () => {
  const changed = calculateInterestAcrossRateChanges({
    principal: 100000,
    initialRatePercent: 4,
    startDate: "2026-01-01",
    endDate: "2026-03-02",
    rateChanges: [{ id: "r1", date: "2026-02-01", annualRatePercent: 8 }]
  });
  const unchanged = calculateInterestAcrossRateChanges({
    principal: 100000,
    initialRatePercent: 4,
    startDate: "2026-01-01",
    endDate: "2026-03-02"
  });
  assert.ok(changed > unchanged);
});

test("same-day rate change uses the new rate after that date", () => {
  const result = calculateInterestAcrossRateChanges({
    principal: 100000,
    initialRatePercent: 4,
    startDate: "2026-02-01",
    endDate: "2026-03-01",
    rateChanges: [{ id: "r1", date: "2026-02-01", annualRatePercent: 8 }]
  });
  const expected = calculateInterestAcrossRateChanges({
    principal: 100000,
    initialRatePercent: 8,
    startDate: "2026-02-01",
    endDate: "2026-03-01"
  });
  assert.equal(result, expected);
});

test("validates and sorts rate changes", () => {
  const result = validateRateChanges({
    loanStartDate: "2026-01-01",
    throughDate: "2026-12-31",
    rateChanges: [
      { id: "b", date: "2026-06-01", annualRatePercent: 5 },
      { id: "a", date: "2026-03-01", annualRatePercent: 4.5 }
    ]
  });
  assert.deepEqual(result.map(item => item.id), ["a", "b"]);
});

test("rejects duplicate rate change dates", () => {
  assert.throws(() => validateRateChanges({
    loanStartDate: "2026-01-01", throughDate: "2026-12-31",
    rateChanges: [
      { id: "a", date: "2026-03-01", annualRatePercent: 4 },
      { id: "b", date: "2026-03-01", annualRatePercent: 5 }
    ]
  }), /one interest rate change/);
});

test("historical replay uses the rate in effect for each payment period", () => {
  const result = calculateHistoricalPosition({
    principal: 100000,
    annualRatePercent: 4,
    loanStartDate: "2026-01-01",
    asOfDate: "2026-03-01",
    rateChanges: [{ id: "r1", date: "2026-02-01", annualRatePercent: 8 }],
    payments: []
  });
  const expected = calculateInterestAcrossRateChanges({
    principal: 100000,
    initialRatePercent: 4,
    startDate: "2026-01-01",
    endDate: "2026-03-01",
    rateChanges: [{ id: "r1", date: "2026-02-01", annualRatePercent: 8 }]
  });
  assert.equal(result.accruedInterest, expected);
});

test("splitting a period at an unchanged rate preserves compounding", () => {
  const split = calculateInterestAcrossRateChanges({
    principal: 350000,
    initialRatePercent: 4.5,
    startDate: "2025-01-01",
    endDate: "2025-01-15",
    frequency: "biweekly",
    rateChanges: [{ id: "r1", date: "2025-01-08", annualRatePercent: 4.5 }]
  });
  const whole = calculateInterestAcrossRateChanges({
    principal: 350000,
    initialRatePercent: 4.5,
    startDate: "2025-01-01",
    endDate: "2025-01-15",
    frequency: "biweekly",
    rateChanges: []
  });
  assert.ok(Math.abs(split - whole) <= 0.01, `Expected ${split} to match ${whole}`);
});
