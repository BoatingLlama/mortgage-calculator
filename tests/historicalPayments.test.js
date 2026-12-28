
import test from "node:test";
import assert from "node:assert/strict";

import {
  validateHistoricalPayments
} from "../src/core/historicalPayments.js";

const dateRange = {
  loanStartDate: "2025-01-01",
  throughDate: "2025-12-31"
};

test("accepts a valid scheduled payment", () => {
  const payments = validateHistoricalPayments({
    ...dateRange,
    payments: [{
      id: "payment-001",
      date: "2025-02-15",
      amount: 1500,
      type: "scheduled"
    }]
  });

  assert.equal(payments.length, 1);
  assert.equal(payments[0].amount, 1500);
});

test("accepts a regular extra payment", () => {
  const payments = validateHistoricalPayments({
    ...dateRange,
    payments: [{
      id: "payment-002",
      date: "2025-02-20",
      amount: 500,
      type: "extra",
      treatment: "regular"
    }]
  });

  assert.equal(payments[0].treatment, "regular");
});

test("accepts a principal-only extra payment", () => {
  const payments = validateHistoricalPayments({
    ...dateRange,
    payments: [{
      id: "payment-003",
      date: "2025-02-20",
      amount: 500,
      type: "extra",
      treatment: "principal-only"
    }]
  });

  assert.equal(payments[0].treatment, "principal-only");
});

test("sorts payments chronologically", () => {
  const payments = validateHistoricalPayments({
    ...dateRange,
    payments: [
      {
        id: "later",
        date: "2025-03-15",
        amount: 1000,
        type: "scheduled"
      },
      {
        id: "earlier",
        date: "2025-02-15",
        amount: 1000,
        type: "scheduled"
      }
    ]
  });

  assert.equal(payments[0].id, "earlier");
  assert.equal(payments[1].id, "later");
});

test("processes same-day payments in the defined order", () => {
  const payments = validateHistoricalPayments({
    ...dateRange,
    payments: [
      {
        id: "principal",
        date: "2025-02-15",
        amount: 300,
        type: "extra",
        treatment: "principal-only"
      },
      {
        id: "regular",
        date: "2025-02-15",
        amount: 200,
        type: "extra",
        treatment: "regular"
      },
      {
        id: "scheduled",
        date: "2025-02-15",
        amount: 1500,
        type: "scheduled"
      }
    ]
  });

  assert.deepEqual(
    payments.map(payment => payment.id),
    ["scheduled", "regular", "principal"]
  );
});

test("allows multiple payments on the same date", () => {
  const payments = validateHistoricalPayments({
    ...dateRange,
    payments: [
      {
        id: "scheduled",
        date: "2025-02-15",
        amount: 1500,
        type: "scheduled"
      },
      {
        id: "extra",
        date: "2025-02-15",
        amount: 500,
        type: "extra",
        treatment: "principal-only"
      }
    ]
  });

  assert.equal(payments.length, 2);
});

test("rejects duplicate payment IDs", () => {
  assert.throws(() => validateHistoricalPayments({
    ...dateRange,
    payments: [
      {
        id: "duplicate",
        date: "2025-02-15",
        amount: 1500,
        type: "scheduled"
      },
      {
        id: "duplicate",
        date: "2025-03-15",
        amount: 1500,
        type: "scheduled"
      }
    ]
  }), /Duplicate historical payment ID/);
});

test("rejects payments before the loan start date", () => {
  assert.throws(() => validateHistoricalPayments({
    ...dateRange,
    payments: [{
      id: "early",
      date: "2024-12-31",
      amount: 1500,
      type: "scheduled"
    }]
  }), /outside the allowed date range/);
});

test("rejects payments after the historical cutoff date", () => {
  assert.throws(() => validateHistoricalPayments({
    ...dateRange,
    payments: [{
      id: "future",
      date: "2026-01-01",
      amount: 1500,
      type: "scheduled"
    }]
  }), /outside the allowed date range/);
});

test("rejects invalid payment amounts", () => {
  assert.throws(() => validateHistoricalPayments({
    ...dateRange,
    payments: [{
      id: "invalid",
      date: "2025-02-15",
      amount: 0,
      type: "scheduled"
    }]
  }), /greater than zero/);
});

test("rejects invalid payment types", () => {
  assert.throws(() => validateHistoricalPayments({
    ...dateRange,
    payments: [{
      id: "invalid",
      date: "2025-02-15",
      amount: 1500,
      type: "refund"
    }]
  }), /Payment type/);
});

test("rejects invalid extra payment treatments", () => {
  assert.throws(() => validateHistoricalPayments({
    ...dateRange,
    payments: [{
      id: "invalid",
      date: "2025-02-15",
      amount: 500,
      type: "extra",
      treatment: "whatever"
    }]
  }), /treatment/);
});

test("rejects invalid calendar dates", () => {
  assert.throws(() => validateHistoricalPayments({
    ...dateRange,
    payments: [{
      id: "invalid",
      date: "2025-02-30",
      amount: 1500,
      type: "scheduled"
    }]
  }), /valid calendar date/);
});

test("does not modify the original payment records", () => {
  const original = [{
    id: "payment-001",
    date: "2025-02-15",
    amount: 1500,
    type: "scheduled"
  }];

  validateHistoricalPayments({
    ...dateRange,
    payments: original
  });

  assert.equal(original[0].date, "2025-02-15");
  assert.equal(original[0].amount, 1500);
});
