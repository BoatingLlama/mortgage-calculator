
const DAY_MS = 24 * 60 * 60 * 1000;

function makeUTCDate(year, month, day) {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month, day);
  return date;
}

function parseDate(value, fieldName) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError(`${fieldName} must use YYYY-MM-DD format.`);
  }

  const [year, month, day] = value.split("-").map(Number);

  if (year < 1 || month < 1 || month > 12) {
    throw new RangeError(`${fieldName} is invalid.`);
  }

  const date = makeUTCDate(year, month - 1, day);

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new RangeError(`${fieldName} is not a valid calendar date.`);
  }

  return { year, month, day, timestamp: date.getTime() };
}

function formatDate(timestamp) {
  const date = new Date(timestamp);

  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function daysInMonth(year, monthIndex) {
  return makeUTCDate(year, monthIndex + 1, 0).getUTCDate();
}

function monthlyDate(anchor, offset) {
  const absoluteMonth = anchor.year * 12 + anchor.month - 1 + offset;

  const year = Math.floor(absoluteMonth / 12);
  const monthIndex = absoluteMonth % 12;

  const day = Math.min(
    anchor.day,
    daysInMonth(year, monthIndex)
  );

  return formatDate(
    makeUTCDate(year, monthIndex, day).getTime()
  );
}

/**
 * Generates scheduled loan payment dates.
 *
 * All dates use YYYY-MM-DD strings.
 *
 * @param {Object} options
 * @param {string} options.loanStartDate
 * @param {string} options.firstPaymentDate
 * @param {"weekly"|"biweekly"|"monthly"} options.frequency
 * @param {number} options.count
 */
export function generatePaymentDates({
  loanStartDate,
  firstPaymentDate,
  frequency,
  count
}) {
  const start = parseDate(loanStartDate, "loanStartDate");
  const first = parseDate(firstPaymentDate, "firstPaymentDate");

  if (first.timestamp <= start.timestamp) {
    throw new RangeError(
      "First payment date must be after the loan start date."
    );
  }

  if (!["weekly", "biweekly", "monthly"].includes(frequency)) {
    throw new RangeError("Unsupported payment frequency.");
  }

  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError("Count must be a positive integer.");
  }

  const dates = [];

  for (let i = 0; i < count; i++) {
    if (frequency === "weekly") {
      dates.push(formatDate(first.timestamp + i * 7 * DAY_MS));
    } else if (frequency === "biweekly") {
      dates.push(formatDate(first.timestamp + i * 14 * DAY_MS));
    } else {
      dates.push(monthlyDate(first, i));
    }
  }

  return dates;
}
