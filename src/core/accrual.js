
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
  compounding = "semiannually",
  frequency,
  firstPaymentDate
}) {
  const start = parseDate(startDate, "startDate");
  const end = parseDate(endDate, "endDate");

  if (end < start) {
    throw new RangeError("endDate cannot be before startDate.");
  }

  const elapsedDays = (end - start) / DAY_MS;

  if (frequency !== undefined) {
    // Validate base financial inputs before computing periodic-rate accrual.
    calculateInterest(principal, annualRatePercent, elapsedDays, compounding);

    // Each full payment period earns one equivalent periodic rate; partial periods are prorated by days.
    const perYear = { weekly: 52, biweekly: 26, monthly: 12 }[frequency];
    if (!perYear) {
      throw new RangeError("Unsupported payment frequency.");
    }
    const m = { annually: 1, semiannually: 2, monthly: 12 }[compounding];
    if (principal === 0 || annualRatePercent === 0 || elapsedDays === 0) return 0;

    let periods;
    if (frequency === "monthly") {
      parseDate(firstPaymentDate, "firstPaymentDate");
      periods = monthPosition(end, firstPaymentDate) - monthPosition(start, firstPaymentDate);
    } else {
      periods = elapsedDays / (frequency === "weekly" ? 7 : 14);
    }
    const growth = Math.pow(1 + annualRatePercent / 100 / m, m * periods / perYear);
    return Math.round(principal * (growth - 1) * 100) / 100;
  }

  return calculateInterest(
    principal,
    annualRatePercent,
    elapsedDays,
    compounding
  );
}

function monthPosition(time, anchor) {
  const [y, m, d] = anchor.split("-").map(Number);
  const boundary = k => Date.UTC(y, m - 1 + k, Math.min(d, new Date(Date.UTC(y, m + k, 0)).getUTCDate()));
  const date = new Date(time);
  let k = (date.getUTCFullYear() - y) * 12 + date.getUTCMonth() - (m - 1);
  if (boundary(k) > time) k -= 1;
  return k + (time - boundary(k)) / (boundary(k + 1) - boundary(k));
}
