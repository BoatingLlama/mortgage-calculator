import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateAccruedInterest,
  getDailyInterestRate,
} from "../src/core/interest.js";

test("Canadian semiannual convention: $100,000 at 5% for 30 days", () => {
  const interest = calculateAccruedInterest(100_000, 5, 30, "semiannually");
  assert.ok(Math.abs(interest - 406.7308743804565) < 1e-9);
});

test("monthly and annual compounding produce their expected 30-day accrual", () => {
  assert.ok(Math.abs(calculateAccruedInterest(100_000, 5, 30, "monthly") - 410.94719230823085) < 1e-9);
  assert.ok(Math.abs(calculateAccruedInterest(100_000, 5, 30, "annually") - 401.8201891974993) < 1e-9);
});

test("splitting an accrual period preserves the same compounded result", () => {
  const firstHalf = calculateAccruedInterest(100_000, 5, 15, "semiannually");
  const balanceAfterFirstHalf = 100_000 + firstHalf;
  const secondHalf = calculateAccruedInterest(balanceAfterFirstHalf, 5, 15, "semiannually");
  const wholePeriod = calculateAccruedInterest(100_000, 5, 30, "semiannually");
  assert.ok(Math.abs(firstHalf + secondHalf - wholePeriod) < 1e-9);
});

test("zero days, zero principal, and zero rate accrue no interest", () => {
  assert.equal(calculateAccruedInterest(100_000, 5, 0), 0);
  assert.equal(calculateAccruedInterest(0, 5, 30), 0);
  assert.equal(calculateAccruedInterest(100_000, 0, 30), 0);
});

test("daily rate is returned as a decimal", () => {
  const dailyRate = getDailyInterestRate(5, "semiannually");
  assert.ok(dailyRate > 0 && dailyRate < 1);
  assert.ok(Math.abs(dailyRate - (Math.pow(1 + 0.05 / 2, 2 / 365) - 1)) < 1e-15);
});

test("invalid inputs are rejected", () => {
  assert.throws(() => calculateAccruedInterest(-1, 5, 30), RangeError);
  assert.throws(() => calculateAccruedInterest(100_000, -1, 30), RangeError);
  assert.throws(() => calculateAccruedInterest(100_000, 5, 1.5), RangeError);
  assert.throws(() => calculateAccruedInterest(100_000, 5, 30, "weekly"), RangeError);
});
