
import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateAmortizationWithExtras
} from "../src/core/extraAmortization.js";

const mortgage = {
  principal: 300000,
  annualRatePercent: 5,
  loanStartDate: "2025-01-01",
  firstPaymentDate: "2025-01-15",
  frequency: "monthly",
  amortizationYears: 25
};

test("without extras, matches the baseline amortization", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: []
  });

  const tolerance = 0.000001;

  assert.ok(
    Math.abs(result.totalInterest - result.baseline.totalInterest) < tolerance
  );

  assert.ok(
    Math.abs(result.totalPayments - result.baseline.totalPayments) < tolerance
  );

  assert.equal(result.payoffDate, result.baseline.payoffDate);
  assert.equal(result.totalExtraPayments, 0);
});

test("regular extra payment reduces the mortgage balance", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-02-15",
      amount: 1000,
      treatment: "regular"
    }]
  });

  assert.ok(result.totalExtraPayments > 0);
  assert.ok(result.totalInterest < result.baseline.totalInterest);
  assert.ok(result.payoffDate <= result.baseline.payoffDate);
});

test("principal-only extra payment reduces principal", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-02-15",
      amount: 1000,
      treatment: "principal-only"
    }]
  });

  assert.equal(result.totalExtraPrincipal, 1000);
  assert.equal(result.totalExtraInterest, 0);
  assert.ok(result.totalInterest < result.baseline.totalInterest);
});

test("principal-only payment leaves accrued interest outstanding", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-01-10",
      amount: 1000,
      treatment: "principal-only"
    }]
  });

  const extraEvent = result.schedule.find(entry =>
    entry.extraPayments.length > 0
  );

  assert.ok(extraEvent);
  assert.ok(extraEvent.accruedInterestRemaining > 0);
  assert.equal(extraEvent.totalExtraApplied, 1000);
});

test("extra payment between scheduled payment dates is processed", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-01-20",
      amount: 500,
      treatment: "principal-only"
    }]
  });

  const event = result.schedule.find(entry => entry.date === "2025-01-20");

  assert.ok(event);
  assert.equal(event.totalExtraApplied, 500);
  assert.equal(event.regularPayment, 0);
});

test("scheduled payment is processed before same-day extra payment", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-02-15",
      amount: 500,
      treatment: "regular"
    }]
  });

  const event = result.schedule.find(entry => entry.date === "2025-02-15");

  assert.ok(event.regularPayment > 0);
  assert.equal(event.totalExtraApplied, 500);
});

test("recurring extra payments reduce interest", () => {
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

  assert.ok(result.totalExtraPayments > 0);
  assert.ok(result.interestSaved > 0);
});

test("extra payments can pay off the mortgage early", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-01-15",
      amount: 400000,
      treatment: "regular"
    }]
  });

  assert.equal(result.paidOff, true);
  assert.equal(result.payoffDate, "2025-01-15");
  assert.ok(result.totalExtraPayments <= 400000);
});

test("principal-only extra payments cannot create a negative balance", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-01-15",
      amount: 400000,
      treatment: "principal-only"
    }]
  });

  assert.equal(result.paidOff, true);
  assert.ok(
    result.schedule.every(entry => entry.closingBalance >= 0)
  );
});

test("multiple extra payments are processed", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [
      {
        type: "one-time",
        date: "2025-02-15",
        amount: 500,
        treatment: "regular"
      },
      {
        type: "one-time",
        date: "2025-03-15",
        amount: 700,
        treatment: "principal-only"
      }
    ]
  });

  assert.equal(result.totalExtraPayments, 1200);
  assert.equal(result.totalExtraPrincipal, 700 +
    result.schedule[1].extraPayments[0].principalPaid);
});

test("reports interest savings and time saved", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-02-15",
      amount: 5000,
      treatment: "principal-only"
    }]
  });

  assert.ok(result.interestSaved > 0);
  assert.ok(result.daysSaved >= 0);
});

test("does not report negative interest savings", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: []
  });

  assert.ok(Math.abs(result.interestSaved) < 0.000001);
});

test("extra payment totals do not exceed requested amounts", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-01-15",
      amount: 1000000,
      treatment: "regular"
    }]
  });

  assert.ok(result.totalExtraPayments <= 1000000);
});
