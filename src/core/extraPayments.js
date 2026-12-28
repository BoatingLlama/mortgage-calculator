
const DAY_MS = 24 * 60 * 60 * 1000;

const FREQUENCIES = ["weekly", "biweekly", "monthly"];
const TREATMENTS = ["regular", "principal-only"];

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

  return date.getTime();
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
  const day = Math.min(anchor.day, daysInMonth(year, monthIndex));

  return formatDate(makeUTCDate(year, monthIndex, day).getTime());
}

function getMonthlyAnchor(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return { year, month, day };
}

function validateAmount(amount) {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new RangeError("Extra payment amount must be greater than zero.");
  }
}

function validateTreatment(treatment) {
  if (!TREATMENTS.includes(treatment)) {
    throw new RangeError(
      'Treatment must be "regular" or "principal-only".'
    );
  }
}

function generateRecurringDates(payment, fromDate, throughDate) {
  const startTimestamp = parseDate(payment.startDate, "startDate");

  const endTimestamp = payment.endDate
    ? parseDate(payment.endDate, "endDate")
    : throughDate;

  if (endTimestamp < startTimestamp) {
    throw new RangeError("Recurring payment end date cannot precede start date.");
  }

  const effectiveEnd = Math.min(endTimestamp, throughDate);
  const dates = [];

  if (payment.frequency === "weekly" || payment.frequency === "biweekly") {
    const intervalDays = payment.frequency === "weekly" ? 7 : 14;
    const interval = intervalDays * DAY_MS;

    let timestamp = startTimestamp;

    if (timestamp < fromDate) {
      const skippedIntervals = Math.ceil(
        (fromDate - timestamp) / interval
      );
      timestamp += skippedIntervals * interval;
    }

    while (timestamp <= effectiveEnd) {
      dates.push(formatDate(timestamp));
      timestamp += interval;
    }

    return dates;
  }

  const anchor = getMonthlyAnchor(payment.startDate);
  let offset = 0;

  while (true) {
    const date = monthlyDate(anchor, offset);
    const timestamp = parseDate(date, "generatedDate");

    if (timestamp > effectiveEnd) break;

    if (timestamp >= fromDate) {
      dates.push(date);
    }

    offset++;

    if (offset > 12000) {
      throw new RangeError("Recurring payment schedule is too large.");
    }
  }

  return dates;
}

export function generateExtraPaymentEvents({
  extraPayments,
  fromDate,
  throughDate
}) {
  if (!Array.isArray(extraPayments)) {
    throw new TypeError("extraPayments must be an array.");
  }

  const fromTimestamp = parseDate(fromDate, "fromDate");
  const throughTimestamp = parseDate(throughDate, "throughDate");

  if (throughTimestamp < fromTimestamp) {
    throw new RangeError("throughDate cannot be before fromDate.");
  }

  const events = [];

  for (const payment of extraPayments) {
    if (!payment || typeof payment !== "object") {
      throw new TypeError("Each extra payment must be an object.");
    }

    validateAmount(payment.amount);
    validateTreatment(payment.treatment);

    if (payment.type === "one-time") {
      const timestamp = parseDate(payment.date, "date");

      if (timestamp >= fromTimestamp && timestamp <= throughTimestamp) {
        events.push({
          sourceId: payment.id ?? null,
          type: payment.type,
          date: payment.date,
          amount: payment.amount,
          treatment: payment.treatment
        });
      }

      continue;
    }

    if (payment.type === "recurring") {
      if (!FREQUENCIES.includes(payment.frequency)) {
        throw new RangeError("Unsupported recurring payment frequency.");
      }

      const startTimestamp = parseDate(payment.startDate, "startDate");

      if (payment.endDate) {
        const endTimestamp = parseDate(payment.endDate, "endDate");

        if (endTimestamp < startTimestamp) {
          throw new RangeError(
            "Recurring payment end date cannot precede start date."
          );
        }
      }

      const dates = generateRecurringDates(
        payment,
        fromTimestamp,
        throughTimestamp
      );

      for (const date of dates) {
        events.push({
          sourceId: payment.id ?? null,
          type: payment.type,
          date,
          amount: payment.amount,
          treatment: payment.treatment
        });
      }

      continue;
    }

    throw new RangeError(
      'Extra payment type must be "one-time" or "recurring".'
    );
  }

const treatmentOrder = {
  regular: 0,
  "principal-only": 1
};

events.sort((a, b) =>
  a.date.localeCompare(b.date) ||
  treatmentOrder[a.treatment] - treatmentOrder[b.treatment]
);

  return events;
}
