
import test from "node:test";
import assert from "node:assert/strict";
import { generatePaymentDates } from "../src/core/dates.js";

const generate = (
  firstPaymentDate,
  frequency,
  count,
  loanStartDate = "2025-01-01"
) => generatePaymentDates({
  loanStartDate,
  firstPaymentDate,
  frequency,
  count
});

test("generates weekly payment dates", () => {
  assert.deepEqual(generate("2025-01-10", "weekly", 4), [
    "2025-01-10",
    "2025-01-17",
    "2025-01-24",
    "2025-01-31"
  ]);
});

test("generates biweekly payment dates", () => {
  assert.deepEqual(generate("2025-01-10", "biweekly", 4), [
    "2025-01-10",
    "2025-01-24",
    "2025-02-07",
    "2025-02-21"
  ]);
});

test("generates monthly payment dates", () => {
  assert.deepEqual(generate("2025-01-15", "monthly", 4), [
    "2025-01-15",
    "2025-02-15",
    "2025-03-15",
    "2025-04-15"
  ]);
});

test("handles January 31 without permanent date drift", () => {
  assert.deepEqual(generate("2025-01-31", "monthly", 4), [
    "2025-01-31",
    "2025-02-28",
    "2025-03-31",
    "2025-04-30"
  ]);
});

test("handles leap-year February", () => {
  assert.deepEqual(
    generate("2024-01-29", "monthly", 3, "2024-01-01"),
    [
      "2024-01-29",
      "2024-02-29",
      "2024-03-29"
    ]
  );
});

test("handles non-leap-year February", () => {
  assert.deepEqual(generate("2025-01-30", "monthly", 3), [
    "2025-01-30",
    "2025-02-28",
    "2025-03-30"
  ]);
});

test("handles year transitions", () => {
  assert.deepEqual(generate("2025-12-31", "monthly", 3), [
    "2025-12-31",
    "2026-01-31",
    "2026-02-28"
  ]);
});

test("rejects invalid calendar dates", () => {
  assert.throws(
    () => generate("2025-02-29", "monthly", 2),
    RangeError
  );
});

test("rejects incorrectly formatted dates", () => {
  assert.throws(
    () => generate("2025/01/10", "weekly", 2),
    TypeError
  );
});

test("rejects unsupported frequencies", () => {
  assert.throws(
    () => generate("2025-01-10", "daily", 2),
    RangeError
  );
});

test("rejects invalid payment counts", () => {
  assert.throws(
    () => generate("2025-01-10", "weekly", 0),
    RangeError
  );
});

test("requires first payment after loan start", () => {
  assert.throws(
    () => generate("2025-01-10", "weekly", 2, "2025-01-10"),
    RangeError
  );
});

test("preserves original monthly date after short months", () => {
  assert.deepEqual(generate("2025-01-30", "monthly", 5), [
    "2025-01-30",
    "2025-02-28",
    "2025-03-30",
    "2025-04-30",
    "2025-05-30"
  ]);
});
