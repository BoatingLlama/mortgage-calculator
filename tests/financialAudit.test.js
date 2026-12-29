
import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateAmortizationWithExtras
} from "../src/core/extraAmortization.js";

import {
  calculateInterestBetweenDates
} from "../src/core/accrual.js";

const mortgage = {
  principal: 300000,
  annualRatePercent: 5,
  loanStartDate: "2025-01-01",
  firstPaymentDate: "2025-01-15",
  frequency: "monthly",
  amortizationYears: 25
};

const EPSILON = 0.000001;

function approximatelyEqual(actual, expected) {
  assert.ok(
    Math.abs(actual - expected) < EPSILON,
    `Expected ${actual} to be approximately ${expected}`
  );
}

function daysBetween(startDate, endDate) {
  return (
    Date.parse(`${endDate}T00:00:00Z`) -
    Date.parse(`${startDate}T00:00:00Z`)
  ) / 86400000;
}

test("regular mortgage payment pays accrued interest before principal", () => {
  const result = calculateAmortizationWithExtras(mortgage);

  const firstPayment = result.schedule.find(
    entry => entry.date === "2025-01-15"
  );

  approximatelyEqual(
    firstPayment.regularPayment,
    firstPayment.regularInterestPaid +
      firstPayment.regularPrincipalPaid
  );

  approximatelyEqual(
    firstPayment.regularInterestPaid,
    firstPayment.interestAccrued
  );

  assert.ok(firstPayment.regularPrincipalPaid > 0);
});

test("regular extra payment pays accrued interest before principal", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-01-10",
      amount: 1000,
      treatment: "regular"
    }]
  });

  const event = result.schedule.find(
    entry => entry.date === "2025-01-10"
  );

  const extra = event.extraPayments[0];

  approximatelyEqual(
    extra.appliedAmount,
    extra.interestPaid + extra.principalPaid
  );

  approximatelyEqual(
    extra.interestPaid,
    event.interestAccrued
  );

  approximatelyEqual(
    extra.principalPaid,
    1000 - event.interestAccrued
  );
});

test("principal-only extra payment reduces the balance used for future interest", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-01-10",
      amount: 1000,
      treatment: "principal-only"
    }]
  });

  const extraDate = result.schedule.find(
    entry => entry.date === "2025-01-10"
  );

  const nextPaymentDate = result.schedule.find(
    entry => entry.date === "2025-01-15"
  );

  const expectedInterest = calculateInterestBetweenDates({
    principal: mortgage.principal - 1000 + extraDate.accruedInterestRemaining,
    annualRatePercent: mortgage.annualRatePercent,
    startDate: "2025-01-10",
    endDate: "2025-01-15",
    frequency: mortgage.frequency,
    firstPaymentDate: mortgage.firstPaymentDate,
    compounding: "semiannually"
  });

  approximatelyEqual(extraDate.closingBalance, 299000);
  approximatelyEqual(
    nextPaymentDate.interestAccrued,
    expectedInterest
  );
});

test("interest savings equal baseline interest minus actual interest", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-01-15",
      amount: 10000,
      treatment: "principal-only"
    }]
  });

  approximatelyEqual(
    result.interestSaved,
    result.baseline.totalInterest - result.totalInterest
  );

  assert.ok(result.interestSaved >= 0);
});

test("days saved match the difference between payoff dates", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "recurring",
      startDate: "2025-02-15",
      frequency: "monthly",
      amount: 500,
      treatment: "principal-only"
    }]
  });

  assert.equal(
    result.daysSaved,
    daysBetween(result.payoffDate, result.baseline.payoffDate)
  );

  assert.ok(result.daysSaved > 0);
});

test("total payments equal applied regular and extra payments", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "recurring",
      startDate: "2025-02-15",
      frequency: "monthly",
      amount: 250,
      treatment: "regular"
    }]
  });

  approximatelyEqual(
    result.totalPayments,
    result.totalRegularPayments + result.totalExtraPayments
  );

  approximatelyEqual(
    result.totalPayments,
    result.totalInterest + mortgage.principal
  );
});

test("regular scheduled payment is rounded to cents", () => {
  const result = calculateAmortizationWithExtras(mortgage);

  approximatelyEqual(
    result.regularPayment * 100,
    Math.round(result.regularPayment * 100)
  );

  assert.ok(result.regularPayment > 0);
});

test("every recorded balance remains non-negative", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [
      {
        type: "one-time",
        date: "2025-01-15",
        amount: 100000,
        treatment: "regular"
      },
      {
        type: "recurring",
        startDate: "2025-02-15",
        frequency: "monthly",
        amount: 5000,
        treatment: "principal-only"
      }
    ]
  });

  for (const entry of result.schedule) {
    assert.ok(entry.openingBalance >= 0);
    assert.ok(entry.closingBalance >= 0);
    assert.ok(entry.accruedInterestRemaining >= 0);
    assert.ok(entry.totalRemaining >= 0);
  }
});
