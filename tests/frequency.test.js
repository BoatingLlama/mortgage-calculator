
import test from "node:test";
import assert from "node:assert/strict";

import {
  getPaymentsPerYear,
  getPeriodicRate
} from "../src/core/frequency.js";

test("returns 52 weekly payments per year", () => {
  assert.equal(getPaymentsPerYear("weekly"), 52);
});

test("returns 26 biweekly payments per year", () => {
  assert.equal(getPaymentsPerYear("biweekly"), 26);
});

test("returns 12 monthly payments per year", () => {
  assert.equal(getPaymentsPerYear("monthly"), 12);
});

test("rejects unsupported payment frequencies", () => {
  assert.throws(
    () => getPaymentsPerYear("daily"),
    RangeError
  );
});

test("converts a 5% Canadian mortgage rate to a monthly rate", () => {
  const rate = getPeriodicRate({
    annualRatePercent: 5,
    frequency: "monthly"
  });

  const expected = Math.pow(1 + 0.05 / 2, 2 / 12) - 1;

  assert.ok(Math.abs(rate - expected) < 1e-12);
});

test("converts a 5% Canadian mortgage rate to a biweekly rate", () => {
  const rate = getPeriodicRate({
    annualRatePercent: 5,
    frequency: "biweekly"
  });

  const expected = Math.pow(1 + 0.05 / 2, 2 / 26) - 1;

  assert.ok(Math.abs(rate - expected) < 1e-12);
});

test("zero interest produces a zero periodic rate", () => {
  assert.equal(
    getPeriodicRate({
      annualRatePercent: 0,
      frequency: "monthly"
    }),
    0
  );
});

test("supports monthly compounding when explicitly selected", () => {
  const rate = getPeriodicRate({
    annualRatePercent: 5,
    frequency: "monthly",
    compoundingPeriodsPerYear: 12
  });

  const expected = Math.pow(1 + 0.05 / 12, 12 / 12) - 1;

  assert.ok(Math.abs(rate - expected) < 1e-12);
});

test("rejects invalid interest rates", () => {
  assert.throws(
    () => getPeriodicRate({
      annualRatePercent: -5,
      frequency: "monthly"
    }),
    RangeError
  );
});
