
import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateAmortization
} from "../src/core/amortization.js";

import {
  calculateAmortizationWithExtras
} from "../src/core/extraAmortization.js";

const mortgage = {
  principal: 300000,
  annualRatePercent: 5,
  loanStartDate: "2025-01-01",
  firstPaymentDate: "2025-01-15",
  frequency: "monthly",
  amortizationYears: 25,
  compounding: "semiannually"
};

function assertMoney(actual, expected, tolerance = 0.01) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `Expected $${expected.toFixed(2)}, received $${actual.toFixed(2)}`
  );
}

test("benchmark: calculates the expected regular mortgage payment", () => {
  const result = calculateAmortization(mortgage);

  assertMoney(result.regularPayment, 1741.28);
  assert.equal(result.actualPaymentCount, 300);
  assert.equal(result.payoffDate, "2049-12-15");
});

test("benchmark: calculates expected total mortgage interest", () => {
  const result = calculateAmortization(mortgage);

  assertMoney(result.totalInterest, 222382.65);
  assertMoney(result.totalPayments, 522382.65);
});

test("benchmark: calculates the effect of a $1,000 principal-only payment", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-02-15",
      amount: 1000,
      treatment: "principal-only"
    }]
  });

  assertMoney(result.totalInterest, 219978.25);
  assertMoney(result.interestSaved, 2404.39);
  assertMoney(result.totalExtraPayments, 1000);

  assert.equal(result.payoffDate, "2049-11-15");
  assert.equal(result.daysSaved, 30);
});

test("benchmark: calculates recurring $100 monthly principal-only payments", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "recurring",
      startDate: "2025-02-15",
      frequency: "monthly",
      amount: 100,
      treatment: "principal-only"
    }]
  });

  assertMoney(result.totalInterest, 196946.82);
  assertMoney(result.interestSaved, 25435.83);
  assertMoney(result.totalExtraPayments, 26801.22);

  assert.equal(result.payoffDate, "2047-06-15");
  assert.equal(result.daysSaved, 914);
});

test("benchmark: final payment is adjusted to clear the remaining balance", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-02-15",
      amount: 1000,
      treatment: "principal-only"
    }]
  });

  const finalEntry = result.schedule[result.schedule.length - 1];

  assert.ok(finalEntry.regularPayment < result.regularPayment);
  assertMoney(finalEntry.totalRemaining, 0, 0.000001);
  assert.equal(result.paidOff, true);
});
