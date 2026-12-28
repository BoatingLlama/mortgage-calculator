
import test from "node:test";
import assert from "node:assert/strict";

import {
  generateExtraPaymentEvents
} from "../src/core/extraPayments.js";

const window = {
  fromDate: "2025-01-01",
  throughDate: "2025-12-31"
};

test("generates a one-time extra payment", () => {
  const events = generateExtraPaymentEvents({
    ...window,
    extraPayments: [{
      id: "extra-1",
      type: "one-time",
      date: "2025-03-15",
      amount: 500,
      treatment: "regular"
    }]
  });

  assert.equal(events.length, 1);
  assert.equal(events[0].date, "2025-03-15");
  assert.equal(events[0].amount, 500);
});

test("generates recurring weekly payments", () => {
  const events = generateExtraPaymentEvents({
    ...window,
    extraPayments: [{
      id: "weekly-1",
      type: "recurring",
      startDate: "2025-01-03",
      frequency: "weekly",
      amount: 100,
      treatment: "principal-only"
    }]
  });

  assert.equal(events.length, 52);
  assert.equal(events[0].date, "2025-01-03");
  assert.equal(events[1].date, "2025-01-10");
});

test("generates recurring biweekly payments", () => {
  const events = generateExtraPaymentEvents({
    ...window,
    extraPayments: [{
      type: "recurring",
      startDate: "2025-01-03",
      frequency: "biweekly",
      amount: 100,
      treatment: "regular"
    }]
  });

  assert.equal(events.length, 26);
  assert.equal(events[1].date, "2025-01-17");
});

test("generates recurring monthly payments", () => {
  const events = generateExtraPaymentEvents({
    ...window,
    extraPayments: [{
      type: "recurring",
      startDate: "2025-01-31",
      frequency: "monthly",
      amount: 200,
      treatment: "principal-only"
    }]
  });

  assert.deepEqual(
    events.slice(0, 4).map(event => event.date),
    [
      "2025-01-31",
      "2025-02-28",
      "2025-03-31",
      "2025-04-30"
    ]
  );
});

test("respects a recurring payment end date", () => {
  const events = generateExtraPaymentEvents({
    ...window,
    extraPayments: [{
      type: "recurring",
      startDate: "2025-01-01",
      endDate: "2025-03-01",
      frequency: "monthly",
      amount: 100,
      treatment: "regular"
    }]
  });

  assert.deepEqual(
    events.map(event => event.date),
    ["2025-01-01", "2025-02-01", "2025-03-01"]
  );
});

test("only generates events inside the requested date window", () => {
  const events = generateExtraPaymentEvents({
    fromDate: "2025-03-01",
    throughDate: "2025-05-31",
    extraPayments: [{
      type: "recurring",
      startDate: "2025-01-01",
      frequency: "monthly",
      amount: 100,
      treatment: "regular"
    }]
  });

  assert.deepEqual(
    events.map(event => event.date),
    ["2025-03-01", "2025-04-01", "2025-05-01"]
  );
});

test("sorts multiple extra payments chronologically", () => {
  const events = generateExtraPaymentEvents({
    ...window,
    extraPayments: [
      {
        type: "one-time",
        date: "2025-06-01",
        amount: 500,
        treatment: "regular"
      },
      {
        type: "one-time",
        date: "2025-02-01",
        amount: 300,
        treatment: "principal-only"
      }
    ]
  });

  assert.deepEqual(
    events.map(event => event.date),
    ["2025-02-01", "2025-06-01"]
  );
});

test("preserves multiple extra payments on the same date", () => {
  const events = generateExtraPaymentEvents({
    ...window,
    extraPayments: [
      {
        id: "a",
        type: "one-time",
        date: "2025-04-01",
        amount: 100,
        treatment: "regular"
      },
      {
        id: "b",
        type: "one-time",
        date: "2025-04-01",
        amount: 200,
        treatment: "principal-only"
      }
    ]
  });

  assert.equal(events.length, 2);
  assert.equal(events[0].date, events[1].date);
});

test("rejects invalid extra payment amounts", () => {
  assert.throws(() => generateExtraPaymentEvents({
    ...window,
    extraPayments: [{
      type: "one-time",
      date: "2025-03-01",
      amount: -100,
      treatment: "regular"
    }]
  }), RangeError);
});

test("rejects invalid payment treatments", () => {
  assert.throws(() => generateExtraPaymentEvents({
    ...window,
    extraPayments: [{
      type: "one-time",
      date: "2025-03-01",
      amount: 100,
      treatment: "incorrect"
    }]
  }), RangeError);
});

test("rejects unsupported recurring frequencies", () => {
  assert.throws(() => generateExtraPaymentEvents({
    ...window,
    extraPayments: [{
      type: "recurring",
      startDate: "2025-01-01",
      frequency: "daily",
      amount: 100,
      treatment: "regular"
    }]
  }), RangeError);
});

test("rejects invalid calendar dates", () => {
  assert.throws(() => generateExtraPaymentEvents({
    ...window,
    extraPayments: [{
      type: "one-time",
      date: "2025-02-29",
      amount: 100,
      treatment: "regular"
    }]
  }), RangeError);
});

test("rejects a date window that runs backwards", () => {
  assert.throws(() => generateExtraPaymentEvents({
    fromDate: "2025-12-31",
    throughDate: "2025-01-01",
    extraPayments: []
  }), RangeError);
});
test("processes regular extras before principal-only extras on the same date", () => {
  const events = generateExtraPaymentEvents({
    ...window,
    extraPayments: [
      {
        id: "principal",
        type: "one-time",
        date: "2025-04-01",
        amount: 200,
        treatment: "principal-only"
      },
      {
        id: "regular",
        type: "one-time",
        date: "2025-04-01",
        amount: 100,
        treatment: "regular"
      }
    ]
  });

  assert.deepEqual(
    events.map(event => event.sourceId),
    ["regular", "principal"]
  );
});