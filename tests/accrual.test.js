
import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateInterestBetweenDates
} from "../src/core/accrual.js";

test("calculates interest over 30 calendar days", () => {
  const result = calculateInterestBetweenDates({
    principal: 100000,
    annualRatePercent: 5,
    startDate: "2025-01-01",
    endDate: "2025-01-31"
  });

  assert.ok(Math.abs(result - 406.73) < 0.01);
});

test("calculates interest over 28 calendar days", () => {
  const result = calculateInterestBetweenDates({
    principal: 100000,
    annualRatePercent: 5,
    startDate: "2025-02-01",
    endDate: "2025-03-01"
  });

  assert.ok(result > 0);
});

test("handles leap-year date intervals", () => {
  const result = calculateInterestBetweenDates({
    principal: 100000,
    annualRatePercent: 5,
    startDate: "2024-02-01",
    endDate: "2024-03-01"
  });

  assert.ok(result > 0);
});

test("supports zero-day intervals", () => {
  assert.equal(
    calculateInterestBetweenDates({
      principal: 100000,
      annualRatePercent: 5,
      startDate: "2025-01-01",
      endDate: "2025-01-01"
    }),
    0
  );
});

test("supports monthly compounding", () => {
  const result = calculateInterestBetweenDates({
    principal: 100000,
    annualRatePercent: 5,
    startDate: "2025-01-01",
    endDate: "2025-01-31",
    compounding: "monthly"
  });

  assert.ok(result > 0);
});

test("rejects an end date before the start date", () => {
  assert.throws(() => calculateInterestBetweenDates({
    principal: 100000,
    annualRatePercent: 5,
    startDate: "2025-02-01",
    endDate: "2025-01-01"
  }), RangeError);
});

test("rejects invalid calendar dates", () => {
  assert.throws(() => calculateInterestBetweenDates({
    principal: 100000,
    annualRatePercent: 5,
    startDate: "2025-02-29",
    endDate: "2025-03-01"
  }), RangeError);
});

test("rejects unsupported compounding conventions", () => {
  assert.throws(() => calculateInterestBetweenDates({
    principal: 100000,
    annualRatePercent: 5,
    startDate: "2025-01-01",
    endDate: "2025-02-01",
    compounding: "daily"
  }), RangeError);
});

test("rejects unsupported frequencies and invalid inputs when frequency is set", () => {
  assert.throws(() => calculateInterestBetweenDates({
    principal: 100000,
    annualRatePercent: 5,
    startDate: "2025-01-01",
    endDate: "2025-01-15",
    frequency: "daily"
  }), RangeError);

  assert.throws(() => calculateInterestBetweenDates({
    principal: -100000,
    annualRatePercent: 5,
    startDate: "2025-01-01",
    endDate: "2025-01-15",
    frequency: "biweekly"
  }), RangeError);

  assert.throws(() => calculateInterestBetweenDates({
    principal: 100000,
    annualRatePercent: -5,
    startDate: "2025-01-01",
    endDate: "2025-01-15",
    frequency: "biweekly"
  }), RangeError);

  assert.throws(() => calculateInterestBetweenDates({
    principal: 100000,
    annualRatePercent: 5,
    startDate: "2025-01-01",
    endDate: "2025-02-01",
    frequency: "monthly"
  }), TypeError);
});

test("returns zero for zero interest with frequency", () => {
  assert.equal(
    calculateInterestBetweenDates({
      principal: 350000,
      annualRatePercent: 0,
      startDate: "2025-01-01",
      endDate: "2025-02-01",
      frequency: "monthly",
      firstPaymentDate: "2025-02-01"
    }),
    0
  );
});
