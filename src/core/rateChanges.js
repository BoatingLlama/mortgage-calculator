import { calculateInterestBetweenDates } from "./accrual.js";

const DAY_MS = 86400000;

function timestamp(date, fieldName) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new TypeError(`${fieldName} must use YYYY-MM-DD format.`);
  }
  const value = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(value) || new Date(value).toISOString().slice(0, 10) !== date) {
    throw new RangeError(`${fieldName} is not a valid calendar date.`);
  }
  return value;
}

export function validateRateChanges({ rateChanges = [], loanStartDate, throughDate }) {
  if (!Array.isArray(rateChanges)) throw new TypeError("rateChanges must be an array.");
  const start = timestamp(loanStartDate, "loanStartDate");
  const end = timestamp(throughDate, "throughDate");
  if (end < start) throw new RangeError("throughDate cannot be before loanStartDate.");
  const ids = new Set();
  const dates = new Set();
  return rateChanges.map((change) => {
    if (!change || typeof change !== "object" || Array.isArray(change)) {
      throw new TypeError("Each rate change must be an object.");
    }
    if (typeof change.id !== "string" || !change.id.trim()) {
      throw new TypeError("Each rate change must have a non-empty ID.");
    }
    if (ids.has(change.id)) throw new RangeError(`Duplicate rate change ID: ${change.id}`);
    ids.add(change.id);
    const dateValue = timestamp(change.date, "rateChange.date");
    if (dateValue < start || dateValue > end) {
      throw new RangeError(`Rate change ${change.id} is outside the allowed date range.`);
    }
    if (dates.has(change.date)) throw new RangeError("Only one interest rate change can be entered per date.");
    dates.add(change.date);
    if (!Number.isFinite(change.annualRatePercent) || change.annualRatePercent < 0) {
      throw new RangeError("Interest rate must be a non-negative number.");
    }
    return { id: change.id, date: change.date, annualRatePercent: change.annualRatePercent, timestamp: dateValue };
  }).sort((a, b) => a.timestamp - b.timestamp).map(({ timestamp: ignored, ...change }) => change);
}

export function getRateForDate({ date, initialRatePercent, rateChanges = [] }) {
  let rate = initialRatePercent;
  for (const change of rateChanges) {
    if (change.date > date) break;
    rate = change.annualRatePercent;
  }
  return rate;
}

export function calculateInterestAcrossRateChanges({ principal, initialRatePercent, startDate, endDate, rateChanges = [], compounding = "semiannually", frequency, firstPaymentDate }) {
  const start = timestamp(startDate, "startDate");
  const end = timestamp(endDate, "endDate");
  if (end < start) throw new RangeError("endDate cannot be before startDate.");
  if (end === start || principal === 0) return 0;

  const boundaries = rateChanges
    .filter(change => change.date > startDate && change.date < endDate)
    .map(change => change.date);
  const dates = [startDate, ...boundaries, endDate];
  let interest = 0;
  for (let index = 0; index < dates.length - 1; index += 1) {
    const segmentStart = dates[index];
    const segmentEnd = dates[index + 1];
    const rate = getRateForDate({ date: segmentStart, initialRatePercent, rateChanges });
    interest += calculateInterestBetweenDates({
      principal: principal + interest,
      annualRatePercent: rate,
      startDate: segmentStart,
      endDate: segmentEnd,
      compounding,
      frequency,
      firstPaymentDate
    });
  }
  return interest;
}
