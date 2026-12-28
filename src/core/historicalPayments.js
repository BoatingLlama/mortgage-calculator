
const PAYMENT_TYPES = ["scheduled", "extra"];
const EXTRA_TREATMENTS = ["regular", "principal-only"];

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDate(value, fieldName) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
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

function validatePayment(payment) {
  if (!payment || typeof payment !== "object" || Array.isArray(payment)) {
    throw new TypeError("Each historical payment must be an object.");
  }

  if (
    typeof payment.id !== "string" ||
    payment.id.trim().length === 0
  ) {
    throw new TypeError("Each historical payment must have a non-empty ID.");
  }

  if (!Number.isFinite(payment.amount) || payment.amount <= 0) {
    throw new RangeError(
      "Historical payment amount must be greater than zero."
    );
  }

  if (!PAYMENT_TYPES.includes(payment.type)) {
    throw new RangeError(
      'Payment type must be "scheduled" or "extra".'
    );
  }

  if (payment.type === "scheduled" && payment.treatment !== undefined) {
    throw new RangeError(
      "Scheduled payments cannot have an extra payment treatment."
    );
  }

  if (payment.type === "extra") {
    if (!EXTRA_TREATMENTS.includes(payment.treatment)) {
      throw new RangeError(
        'Extra payment treatment must be "regular" or "principal-only".'
      );
    }
  }

  parseDate(payment.date, "payment.date");
}

export function validateHistoricalPayments({
  payments,
  loanStartDate,
  throughDate
}) {
  if (!Array.isArray(payments)) {
    throw new TypeError("payments must be an array.");
  }

  const startTimestamp = parseDate(loanStartDate, "loanStartDate");
  const endTimestamp = parseDate(throughDate, "throughDate");

  if (endTimestamp < startTimestamp) {
    throw new RangeError(
      "throughDate cannot be before loanStartDate."
    );
  }

  const ids = new Set();

  const validated = payments.map((payment, index) => {
    validatePayment(payment);

    if (ids.has(payment.id)) {
      throw new RangeError(
        `Duplicate historical payment ID: ${payment.id}`
      );
    }

    ids.add(payment.id);

    const timestamp = parseDate(payment.date, "payment.date");

    if (timestamp < startTimestamp || timestamp > endTimestamp) {
      throw new RangeError(
        `Historical payment ${payment.id} is outside the allowed date range.`
      );
    }

    return {
      ...payment,
      dateTimestamp: timestamp,
      originalIndex: index
    };
  });

  const priority = {
    scheduled: 0,
    regular: 1,
    "principal-only": 2
  };

  validated.sort((a, b) =>
    a.dateTimestamp - b.dateTimestamp ||
    priority[a.type === "scheduled" ? "scheduled" : a.treatment] -
      priority[b.type === "scheduled" ? "scheduled" : b.treatment] ||
    a.originalIndex - b.originalIndex
  );

  return validated.map(({ dateTimestamp, originalIndex, ...payment }) => ({
    ...payment
  }));
}
