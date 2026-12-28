
import { calculateAccruedInterest as calculateInterest } from "./interest.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDate(value, fieldName) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError(`${fieldName} must use YYYY-MM-DD format.`);
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);

  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);

  if (
    year < 1 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new RangeError(`${fieldName} is not a valid calendar date.`);
  }

  return date.getTime();
}

export function calculateInterestBetweenDates({
  principal,
  annualRatePercent,
  startDate,
  endDate,
  compounding = "semiannually"
}) {
  const start = parseDate(startDate, "startDate");
  const end = parseDate(endDate, "endDate");

  if (end < start) {
    throw new RangeError("endDate cannot be before startDate.");
  }

  const elapsedDays = (end - start) / DAY_MS;

  return calculateInterest(
    principal,
    annualRatePercent,
    elapsedDays,
    compounding
  );
}
