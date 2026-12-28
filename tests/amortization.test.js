
import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateAmortization
} from "../src/core/amortization.js";

function createMortgage(overrides = {}) {
  return calculateAmortization({
    principal: 300000,
    annualRatePercent: 5,
    loanStartDate: "2025-01-01",
    firstPaymentDate: "2025-01-15",
    frequency: "monthly",
    amortizationYears: 30,
    ...overrides
  });
}

test("calculates a monthly mortgage payment", () => {
  const result = createMortgage();

  assert.ok(result.regularPayment > 0);
  assert.ok(Number.isFinite(result.regularPayment));
});

test("generates the correct number of monthly payments", () => {
  const result = createMortgage();

  assert.equal(result.scheduledPaymentCount, 360);
  assert.equal(result.actualPaymentCount, 360);
});

test("calculates interest and principal for each payment", () => {
  const result = createMortgage();
  const firstPayment = result.schedule[0];

  assert.ok(firstPayment.interest > 0);
  assert.ok(firstPayment.principalPaid > 0);
  assert.ok(firstPayment.payment > firstPayment.interest);
});

test("reduces the mortgage balance after payments", () => {
  const result = createMortgage();

  assert.ok(
    result.schedule[1].closingBalance <
    result.schedule[0].closingBalance
  );
});

test("fully pays off the mortgage", () => {
  const result = createMortgage();
  const finalPayment = result.schedule.at(-1);

  assert.equal(finalPayment.closingBalance, 0);
  assert.equal(result.payoffDate, finalPayment.date);
});

test("does not allow a negative closing balance", () => {
  const result = createMortgage();

  for (const payment of result.schedule) {
    assert.ok(payment.closingBalance >= 0);
  }
});

test("zero interest divides principal across payments", () => {
  const result = createMortgage({
    principal: 12000,
    annualRatePercent: 0,
    amortizationYears: 1
  });

  assert.equal(result.regularPayment, 1000);
  assert.equal(result.totalInterest, 0);
  assert.equal(result.actualPaymentCount, 12);
  assert.equal(result.schedule.at(-1).closingBalance, 0);
});

test("generates the correct number of biweekly payments", () => {
  const result = createMortgage({
    frequency: "biweekly",
    amortizationYears: 1
  });

  assert.equal(result.scheduledPaymentCount, 26);
  assert.equal(result.actualPaymentCount, 26);
});

test("generates the correct number of weekly payments", () => {
  const result = createMortgage({
    frequency: "weekly",
    amortizationYears: 1
  });

  assert.equal(result.scheduledPaymentCount, 52);
  assert.equal(result.actualPaymentCount, 52);
});

test("records the actual days between payments", () => {
  const result = createMortgage();

  assert.equal(result.schedule[0].daysSincePreviousPayment, 14);
  assert.equal(result.schedule[1].daysSincePreviousPayment, 31);
});

test("rejects a negative principal", () => {
  assert.throws(
    () => createMortgage({ principal: -1000 }),
    RangeError
  );
});

test("rejects a negative interest rate", () => {
  assert.throws(
    () => createMortgage({ annualRatePercent: -1 }),
    RangeError
  );
});

test("rejects an invalid amortization period", () => {
  assert.throws(
    () => createMortgage({ amortizationYears: 0 }),
    RangeError
  );
});

test("rejects an unsupported payment frequency", () => {
  assert.throws(
    () => createMortgage({ frequency: "daily" }),
    RangeError
  );
});
