
import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateHistoricalPosition
} from "../src/core/historicalReplay.js";

const mortgage = {
  principal: 100000,
  annualRatePercent: 5,
  loanStartDate: "2025-01-01",
  asOfDate: "2025-03-01"
};

const EPSILON = 0.000001;

function approximatelyEqual(actual, expected) {
  assert.ok(
    Math.abs(actual - expected) < EPSILON,
    `Expected ${actual} to be approximately ${expected}`
  );
}

test("calculates the balance when no historical payments exist", () => {
  const result = calculateHistoricalPosition(mortgage);

  assert.equal(result.balance, 100000);
  assert.equal(result.paymentCount, 0);
  assert.ok(result.accruedInterest > 0);
  assert.equal(result.paidOff, false);
});

test("applies a scheduled payment to interest before principal", () => {
  const result = calculateHistoricalPosition({
    ...mortgage,
    payments: [{
      id: "payment-001",
      date: "2025-02-01",
      amount: 2000,
      type: "scheduled"
    }]
  });

  const payment = result.history[0];

  approximatelyEqual(
    payment.interestPaid,
    payment.interestAccrued
  );

  approximatelyEqual(
    payment.appliedAmount,
    payment.interestPaid + payment.principalPaid
  );

  assert.ok(payment.principalPaid > 0);
  assert.ok(result.balance < mortgage.principal);
});

test("regular extra payments pay interest before principal", () => {
  const result = calculateHistoricalPosition({
    ...mortgage,
    payments: [{
      id: "extra-001",
      date: "2025-02-01",
      amount: 1000,
      type: "extra",
      treatment: "regular"
    }]
  });

  const payment = result.history[0];

  approximatelyEqual(
    payment.interestPaid,
    payment.interestAccrued
  );

  approximatelyEqual(
    payment.principalPaid,
    1000 - payment.interestAccrued
  );
});

test("principal-only extras reduce principal without paying interest", () => {
  const result = calculateHistoricalPosition({
    ...mortgage,
    payments: [{
      id: "extra-001",
      date: "2025-02-01",
      amount: 1000,
      type: "extra",
      treatment: "principal-only"
    }]
  });

  const payment = result.history[0];

  assert.equal(payment.interestPaid, 0);
  assert.equal(payment.principalPaid, 1000);
  approximatelyEqual(payment.closingBalance, 99000);
  assert.ok(payment.accruedInterestRemaining > 0);
});

test("accrues interest after the most recent payment", () => {
  const result = calculateHistoricalPosition({
    ...mortgage,
    payments: [{
      id: "payment-001",
      date: "2025-02-01",
      amount: 2000,
      type: "scheduled"
    }]
  });

  assert.ok(result.interestSinceLastPayment > 0);

  approximatelyEqual(
    result.totalRemaining,
    result.balance + result.accruedInterest
  );
});

test("handles multiple payments in chronological order", () => {
  const result = calculateHistoricalPosition({
    ...mortgage,
    payments: [
      {
        id: "payment-002",
        date: "2025-03-01",
        amount: 1000,
        type: "scheduled"
      },
      {
        id: "payment-001",
        date: "2025-02-01",
        amount: 1000,
        type: "scheduled"
      }
    ]
  });

  assert.equal(result.history[0].id, "payment-001");
  assert.equal(result.history[1].id, "payment-002");
});

test("does not allow payments to create negative balances", () => {
  const result = calculateHistoricalPosition({
    ...mortgage,
    payments: [{
      id: "payment-001",
      date: "2025-02-01",
      amount: 200000,
      type: "scheduled"
    }]
  });

  assert.equal(result.balance, 0);
  assert.ok(result.accruedInterest >= 0);
  assert.ok(result.totalUnappliedPayments > 0);
});

test("tracks excess payment amounts separately", () => {
  const result = calculateHistoricalPosition({
    ...mortgage,
    payments: [{
      id: "payment-001",
      date: "2025-02-01",
      amount: 200000,
      type: "scheduled"
    }]
  });

  approximatelyEqual(
    result.totalPaymentsReceived,
    result.totalAppliedPayments + result.totalUnappliedPayments
  );
});

test("rejects historical payments after the selected date", () => {
  assert.throws(() => calculateHistoricalPosition({
    ...mortgage,
    asOfDate: "2025-02-01",
    payments: [{
      id: "future",
      date: "2025-02-15",
      amount: 1000,
      type: "scheduled"
    }]
  }), /outside the allowed date range/);
});

test("zero-interest mortgages accrue no interest", () => {
  const result = calculateHistoricalPosition({
    ...mortgage,
    annualRatePercent: 0,
    payments: [{
      id: "payment-001",
      date: "2025-02-01",
      amount: 1000,
      type: "scheduled"
    }]
  });

  assert.equal(result.totalInterestAccrued, 0);
  assert.equal(result.accruedInterest, 0);
  assert.equal(result.balance, 99000);
});

test("does not modify original historical payment records", () => {
  const payments = [{
    id: "payment-001",
    date: "2025-02-01",
    amount: 1000,
    type: "scheduled"
  }];

  calculateHistoricalPosition({
    ...mortgage,
    payments
  });

  assert.equal(payments[0].amount, 1000);
  assert.equal(payments[0].date, "2025-02-01");
});

test("handles a mortgage paid off before the selected date", () => {
  const result = calculateHistoricalPosition({
    ...mortgage,
    payments: [{
      id: "payoff",
      date: "2025-02-01",
      amount: 200000,
      type: "scheduled"
    }]
  });

  assert.equal(result.balance, 0);
  assert.equal(result.accruedInterest, 0);
  assert.equal(result.paidOff, true);
});
