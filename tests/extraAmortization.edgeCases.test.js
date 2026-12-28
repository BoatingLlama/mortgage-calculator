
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

test("principal can reach zero while accrued interest remains outstanding", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2025-01-10",
      amount: 300000,
      treatment: "principal-only"
    }]
  });

  const event = result.schedule.find(entry => entry.date === "2025-01-10");

  assert.equal(event.closingBalance, 0);
  assert.ok(event.accruedInterestRemaining > 0);
  assert.equal(result.paidOff, true);
  assert.equal(result.payoffDate, "2025-01-15");
});

test("extra payment on the final scheduled date does not create an extra payment", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "one-time",
      date: "2049-12-15",
      amount: 5000,
      treatment: "principal-only"
    }]
  });

  const finalEntry = result.schedule[result.schedule.length - 1];

  assert.equal(finalEntry.date, result.baseline.payoffDate);
  assert.equal(finalEntry.totalExtraApplied, 0);
  assert.equal(result.totalExtraPayments, 0);
  assert.equal(result.paidOff, true);
});

test("recurring payments stop after the mortgage is paid off", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [{
      type: "recurring",
      startDate: "2025-02-15",
      frequency: "monthly",
      amount: 100000,
      treatment: "principal-only"
    }]
  });

  assert.equal(result.paidOff, true);

  assert.ok(
    result.schedule.every(entry => entry.date <= result.payoffDate)
  );

  assert.ok(
    result.totalExtraPayments <= 100000 * 300
  );
});

test("multiple excess extra payments cannot overpay the mortgage", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    extraPayments: [
      {
        type: "one-time",
        date: "2025-01-15",
        amount: 250000,
        treatment: "regular"
      },
      {
        type: "one-time",
        date: "2025-01-15",
        amount: 250000,
        treatment: "principal-only"
      },
      {
        type: "one-time",
        date: "2025-01-15",
        amount: 250000,
        treatment: "regular"
      }
    ]
  });

  assert.equal(result.paidOff, true);
  assert.ok(result.totalExtraPayments <= 750000);

  assert.ok(
    result.schedule.every(entry =>
      entry.closingBalance >= 0 &&
      entry.accruedInterestRemaining >= 0
    )
  );
});

test("zero-interest mortgages handle extra principal payments correctly", () => {
  const result = calculateAmortizationWithExtras({
    ...mortgage,
    annualRatePercent: 0,
    extraPayments: [{
      type: "one-time",
      date: "2025-02-15",
      amount: 1000,
      treatment: "principal-only"
    }]
  });

  assert.equal(result.totalInterest, 0);
  assert.equal(result.interestSaved, 0);
  assert.equal(result.totalExtraPayments, 1000);
  assert.equal(result.paidOff, true);
  assert.ok(result.payoffDate < result.baseline.payoffDate);
});
