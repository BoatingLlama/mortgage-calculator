
import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateMortgageProjection
} from "../src/core/projection.js";

import {
  calculateAmortization
} from "../src/core/amortization.js";

const mortgage = {
  principal: 300000,
  annualRatePercent: 5,
  loanStartDate: "2025-01-01",
  firstPaymentDate: "2025-01-15",
  frequency: "monthly",
  amortizationYears: 25,
  asOfDate: "2025-01-01"
};

const EPSILON = 0.000001;

function approximatelyEqual(actual, expected) {
  assert.ok(
    Math.abs(actual - expected) < EPSILON,
    `Expected ${actual} to be approximately ${expected}`
  );
}

test("projection preserves the original scheduled payment", () => {
  const result = calculateMortgageProjection(mortgage);
  const original = calculateAmortization(mortgage);

  approximatelyEqual(
    result.regularPayment,
    original.regularPayment
  );
});

test("projection without history matches the original amortization", () => {
  const result = calculateMortgageProjection(mortgage);

  approximatelyEqual(
    result.projection.totalInterest,
    result.originalMortgage.totalInterest
  );

  assert.equal(
    result.projection.payoffDate,
    result.originalMortgage.payoffDate
  );
});

test("historical scheduled payment is reflected in the future balance", () => {
  const original = calculateAmortization(mortgage);
  const firstPayment = original.schedule[0];

  const result = calculateMortgageProjection({
    ...mortgage,
    asOfDate: firstPayment.date,
    historicalPayments: [{
      id: "actual-001",
      date: firstPayment.date,
      amount: firstPayment.payment,
      type: "scheduled"
    }]
  });

  approximatelyEqual(
    result.startingBalance,
    firstPayment.closingBalance
  );

  approximatelyEqual(
    result.regularPayment,
    original.regularPayment
  );
});

test("irregular historical payments do not change the regular payment", () => {
  const result = calculateMortgageProjection({
    ...mortgage,
    asOfDate: "2025-03-15",
    historicalPayments: [
      {
        id: "actual-001",
        date: "2025-01-15",
        amount: 1200,
        type: "scheduled"
      },
      {
        id: "actual-002",
        date: "2025-02-15",
        amount: 1800,
        type: "scheduled"
      }
    ]
  });

  const original = calculateAmortization(mortgage);

  approximatelyEqual(
    result.regularPayment,
    original.regularPayment
  );
});

test("historical principal-only extras reduce the future starting balance", () => {
  const withoutExtra = calculateMortgageProjection({
    ...mortgage,
    asOfDate: "2025-02-15",
    historicalPayments: [{
      id: "actual-001",
      date: "2025-01-15",
      amount: 1500,
      type: "scheduled"
    }]
  });

  const withExtra = calculateMortgageProjection({
    ...mortgage,
    asOfDate: "2025-02-15",
    historicalPayments: [
      {
        id: "actual-001",
        date: "2025-01-15",
        amount: 1500,
        type: "scheduled"
      },
      {
        id: "actual-002",
        date: "2025-02-01",
        amount: 1000,
        type: "extra",
        treatment: "principal-only"
      }
    ]
  });

  assert.ok(
    withExtra.startingBalance < withoutExtra.startingBalance
  );
});

test("future recurring extras reduce future interest", () => {
  const result = calculateMortgageProjection({
    ...mortgage,
    futureExtraPayments: [{
      id: "future-001",
      type: "recurring",
      startDate: "2025-02-15",
      frequency: "monthly",
      amount: 200,
      treatment: "principal-only"
    }]
  });

  assert.ok(result.futureInterestSaved > 0);
  assert.ok(result.futureDaysSaved > 0);
});

test("future extra payments do not change historical records", () => {
  const historicalPayments = [{
    id: "actual-001",
    date: "2025-01-15",
    amount: 1500,
    type: "scheduled"
  }];

  const original = structuredClone(historicalPayments);

  calculateMortgageProjection({
    ...mortgage,
    asOfDate: "2025-02-15",
    historicalPayments,
    futureExtraPayments: [{
      id: "future-001",
      type: "one-time",
      date: "2025-03-01",
      amount: 500,
      treatment: "principal-only"
    }]
  });

  assert.deepEqual(historicalPayments, original);
});

test("future projection carries unpaid historical interest forward", () => {
  const result = calculateMortgageProjection({
    ...mortgage,
    asOfDate: "2025-02-01",
    historicalPayments: [{
      id: "actual-001",
      date: "2025-01-15",
      amount: 1000,
      type: "extra",
      treatment: "principal-only"
    }]
  });

  assert.ok(result.startingAccruedInterest > 0);

  const firstFuturePayment = result.projection.schedule.find(
    entry => entry.regularPayment > 0
  );

  assert.ok(firstFuturePayment);
  assert.ok(firstFuturePayment.regularInterestPaid > 0);
});

test("projection reports a fully paid mortgage as an error", () => {
  assert.throws(() => calculateMortgageProjection({
    ...mortgage,
    asOfDate: "2025-02-01",
    historicalPayments: [{
      id: "payoff",
      date: "2025-01-15",
      amount: 500000,
      type: "scheduled"
    }]
  }), /already paid off/);
});

test("future projection does not include extra payments before the selected date", () => {
  const result = calculateMortgageProjection({
    ...mortgage,
    asOfDate: "2025-02-15",
    futureExtraPayments: [{
      id: "future-001",
      type: "one-time",
      date: "2025-02-01",
      amount: 500,
      treatment: "principal-only"
    }]
  });

  assert.equal(result.projection.totalExtraPayments, 0);
});

// NEW REAL-WORLD VALIDATION TESTS

test("multiple irregular historical payments produce the independently calculated balance", () => {
  const result = calculateMortgageProjection({
    ...mortgage,
    asOfDate: "2025-03-15",
    historicalPayments: [
      {
        id: "actual-001",
        date: "2025-01-15",
        amount: 1200,
        type: "scheduled"
      },
      {
        id: "actual-002",
        date: "2025-02-15",
        amount: 1800,
        type: "scheduled"
      }
    ]
  });

  approximatelyEqual(
    result.startingBalance,
    298792.62
  );

  approximatelyEqual(
    result.startingAccruedInterest,
    1232.20
  );

  approximatelyEqual(
    result.historicalPosition.totalRemaining,
    300024.82
  );
});

test("missed scheduled payments allow interest to accumulate", () => {
  const result = calculateMortgageProjection({
    ...mortgage,
    asOfDate: "2025-02-01",
    historicalPayments: []
  });

  approximatelyEqual(
    result.startingBalance,
    300000
  );

  approximatelyEqual(
    result.startingAccruedInterest,
    1237.17
  );

  approximatelyEqual(
    result.historicalPosition.totalRemaining,
    301237.17
  );
});

test("future lump-sum payment can pay off the mortgage early", () => {
  const result = calculateMortgageProjection({
    ...mortgage,
    futureExtraPayments: [{
      id: "future-payoff",
      type: "one-time",
      date: "2025-01-02",
      amount: 400000,
      treatment: "regular"
    }]
  });

  assert.equal(result.projection.paidOff, true);

  assert.equal(
    result.projection.payoffDate,
    "2025-01-02"
  );

  approximatelyEqual(
    result.projection.totalRemaining,
    0
  );

  assert.equal(
    result.projection.schedule.length,
    1
  );
});

test("oversized principal-only extra payment never creates a negative balance", () => {
  const result = calculateMortgageProjection({
    ...mortgage,
    futureExtraPayments: [{
      id: "future-oversized",
      type: "one-time",
      date: "2025-01-02",
      amount: 500000,
      treatment: "principal-only"
    }]
  });

  const extraPaymentDate = result.projection.schedule.find(
    entry => entry.date === "2025-01-02"
  );

  assert.ok(extraPaymentDate);

  approximatelyEqual(
    extraPaymentDate.closingBalance,
    0
  );

  assert.ok(
    extraPaymentDate.accruedInterestRemaining > 0
  );

  for (const entry of result.projection.schedule) {
    assert.ok(entry.closingBalance >= 0);
    assert.ok(entry.accruedInterestRemaining >= 0);
    assert.ok(entry.totalRemaining >= 0);
  }

  assert.equal(result.projection.paidOff, true);
});

test("historical same-day payments are processed in the correct order", () => {
  const result = calculateMortgageProjection({
    ...mortgage,
    asOfDate: "2025-01-15",
    historicalPayments: [
      {
        id: "principal-extra",
        date: "2025-01-15",
        amount: 300,
        type: "extra",
        treatment: "principal-only"
      },
      {
        id: "regular-extra",
        date: "2025-01-15",
        amount: 200,
        type: "extra",
        treatment: "regular"
      },
      {
        id: "scheduled",
        date: "2025-01-15",
        amount: 1000,
        type: "scheduled"
      }
    ]
  });

  const history = result.historicalPosition.history;

  assert.deepEqual(
    history.map(payment => payment.id),
    [
      "scheduled",
      "regular-extra",
      "principal-extra"
    ]
  );

  assert.ok(history[0].interestAccrued > 0);

  approximatelyEqual(history[1].interestAccrued, 0);
  approximatelyEqual(history[2].interestAccrued, 0);
});

test("future scheduled payments are processed before same-day extras", () => {
  const result = calculateMortgageProjection({
    ...mortgage,
    futureExtraPayments: [
      {
        id: "principal-extra",
        type: "one-time",
        date: "2025-01-15",
        amount: 300,
        treatment: "principal-only"
      },
      {
        id: "regular-extra",
        type: "one-time",
        date: "2025-01-15",
        amount: 200,
        treatment: "regular"
      }
    ]
  });

  const payment = result.projection.schedule.find(
    entry => entry.date === "2025-01-15"
  );

  assert.ok(payment);

  assert.ok(payment.regularPayment > 0);

  assert.deepEqual(
    payment.extraPayments.map(extra => extra.sourceId),
    [
      "regular-extra",
      "principal-extra"
    ]
  );

  assert.equal(payment.extraPayments[0].treatment, "regular");
  assert.equal(payment.extraPayments[1].treatment, "principal-only");
});

test("multiple same-day extras preserve their original order when treatments match", () => {
  const result = calculateMortgageProjection({
    ...mortgage,
    futureExtraPayments: [
      {
        id: "principal-first",
        type: "one-time",
        date: "2025-01-15",
        amount: 100,
        treatment: "principal-only"
      },
      {
        id: "regular-first",
        type: "one-time",
        date: "2025-01-15",
        amount: 100,
        treatment: "regular"
      },
      {
        id: "regular-second",
        type: "one-time",
        date: "2025-01-15",
        amount: 150,
        treatment: "regular"
      },
      {
        id: "principal-second",
        type: "one-time",
        date: "2025-01-15",
        amount: 200,
        treatment: "principal-only"
      }
    ]
  });

  const payment = result.projection.schedule.find(
    entry => entry.date === "2025-01-15"
  );

  assert.ok(payment);

  assert.deepEqual(
    payment.extraPayments.map(extra => extra.sourceId),
    [
      "regular-first",
      "regular-second",
      "principal-first",
      "principal-second"
    ]
  );
});

test("future rate changes increase projected interest from their effective date", () => {
  const inputs = {
    principal: 250000,
    annualRatePercent: 4,
    loanStartDate: "2026-01-01",
    firstPaymentDate: "2026-02-01",
    frequency: "monthly",
    amortizationYears: 25,
    asOfDate: "2026-01-15",
    historicalPayments: [],
    futureExtraPayments: [],
    compounding: "semiannually"
  };
  const baseline = calculateMortgageProjection(inputs);
  const changed = calculateMortgageProjection({
    ...inputs,
    rateChanges: [{ id: "renewal", date: "2027-01-01", annualRatePercent: 7 }]
  });
  assert.ok(changed.projection.totalInterest > baseline.projection.totalInterest);
});

test("rate change effective on the projection date applies to future interest", () => {
  const inputs = {
    principal: 250000,
    annualRatePercent: 4,
    loanStartDate: "2026-01-01",
    firstPaymentDate: "2026-02-01",
    frequency: "monthly",
    amortizationYears: 25,
    asOfDate: "2026-01-15",
    historicalPayments: [],
    futureExtraPayments: [],
    compounding: "semiannually"
  };
  const baseline = calculateMortgageProjection(inputs);
  const changed = calculateMortgageProjection({
    ...inputs,
    rateChanges: [{ id: "renewal", date: inputs.asOfDate, annualRatePercent: 7 }]
  });
  assert.ok(changed.projection.totalInterest > baseline.projection.totalInterest);
});


test("future renewal recalculates the scheduled payment to preserve the original amortization end date", () => {
  const inputs = {
    principal: 250000,
    annualRatePercent: 4,
    loanStartDate: "2026-01-01",
    firstPaymentDate: "2026-02-01",
    frequency: "monthly",
    amortizationYears: 25,
    asOfDate: "2026-01-15",
    historicalPayments: [],
    futureExtraPayments: [],
    compounding: "semiannually"
  };

  const baseline = calculateMortgageProjection(inputs);
  const renewed = calculateMortgageProjection({
    ...inputs,
    rateChanges: [{ id: "renewal-1", date: "2031-01-01", annualRatePercent: 7 }]
  });

  assert.equal(renewed.projection.paymentAdjustments.length, 1);
  const adjustment = renewed.projection.paymentAdjustments[0];
  assert.ok(adjustment.newPayment > adjustment.previousPayment);
  assert.equal(adjustment.date, "2031-01-01");
  assert.equal(renewed.projection.payoffDate, baseline.projection.payoffDate);

  const firstPaymentAfterRenewal = renewed.projection.schedule.find(
    row => row.date > adjustment.date && row.regularPayment > 0
  );
  assert.ok(firstPaymentAfterRenewal);
  approximatelyEqual(firstPaymentAfterRenewal.regularPayment, adjustment.newPayment);
});

test("renewal effective on the calculation date recalculates the payment immediately", () => {
  const inputs = {
    principal: 250000,
    annualRatePercent: 4,
    loanStartDate: "2026-01-01",
    firstPaymentDate: "2026-02-01",
    frequency: "monthly",
    amortizationYears: 25,
    asOfDate: "2026-01-15",
    historicalPayments: [],
    futureExtraPayments: [],
    compounding: "semiannually",
    rateChanges: [{ id: "renewal-today", date: "2026-01-15", annualRatePercent: 7 }]
  };

  const result = calculateMortgageProjection(inputs);
  assert.equal(result.projection.paymentAdjustments.length, 1);
  assert.ok(result.projection.paymentAdjustments[0].newPayment > result.regularPayment);
});

test("a past rate change stays in effect for future payments", () => {
  const inputs = { principal: 350000, annualRatePercent: 4.5, loanStartDate: "2024-01-01",
    firstPaymentDate: "2024-02-01", frequency: "monthly", amortizationYears: 25,
    asOfDate: "2026-12-28", assumeScheduledPayments: true };
  const result = calculateMortgageProjection({ ...inputs,
    rateChanges: [{ id: "r", date: "2025-01-01", annualRatePercent: 6.5 }] });
  assert.ok(result.regularPayment > 2300);
  assert.equal(result.projection.finalRegularPayment, result.regularPayment);
  assert.equal(result.projection.payoffDate, "2049-01-01");
});

test("earlier renewal payment does not look ahead at later future rate changes", () => {
  const baseInputs = {
    principal: 350000,
    annualRatePercent: 4.5,
    loanStartDate: "2025-01-01",
    firstPaymentDate: "2025-02-01",
    frequency: "monthly",
    amortizationYears: 25,
    asOfDate: "2025-06-01",
    assumeScheduledPayments: true
  };
  const oneChange = calculateMortgageProjection({
    ...baseInputs,
    rateChanges: [{ id: "r1", date: "2026-01-01", annualRatePercent: 5 }]
  });
  const twoChanges = calculateMortgageProjection({
    ...baseInputs,
    rateChanges: [
      { id: "r1", date: "2026-01-01", annualRatePercent: 5 },
      { id: "r2", date: "2030-01-01", annualRatePercent: 9 }
    ]
  });
  assert.equal(
    twoChanges.projection.paymentAdjustments[0].newPayment,
    oneChange.projection.paymentAdjustments[0].newPayment
  );
});

test("rate change past original amortization end does not stretch payment over 100 extra years", () => {
  const result = calculateMortgageProjection({
    principal: 100000,
    annualRatePercent: 5,
    loanStartDate: "2020-01-01",
    firstPaymentDate: "2020-02-01",
    frequency: "monthly",
    amortizationYears: 5,
    asOfDate: "2024-06-01",
    assumeScheduledPayments: false,
    rateChanges: [{ id: "r1", date: "2026-01-01", annualRatePercent: 6 }]
  });
  assert.equal(result.projection.paymentAdjustments.length, 0);
  assert.equal(result.projection.finalRegularPayment, result.regularPayment);
});

test("two partial scheduled payments on the same date replace only one due date", () => {
  const result = calculateMortgageProjection({
    principal: 350000,
    annualRatePercent: 4.5,
    loanStartDate: "2025-01-01",
    firstPaymentDate: "2025-02-01",
    frequency: "monthly",
    amortizationYears: 25,
    asOfDate: "2025-05-01",
    assumeScheduledPayments: true,
    historicalPayments: [
      { id: "h1", date: "2025-03-01", amount: 900, type: "scheduled" },
      { id: "h2", date: "2025-03-01", amount: 1037, type: "scheduled" }
    ]
  });
  assert.deepEqual(
    result.historicalPosition.history.filter(p => p.id.startsWith("auto-")).map(p => p.date),
    ["2025-02-01", "2025-04-01", "2025-05-01"]
  );
});
