
const PAYMENTS_PER_YEAR = {
  weekly: 52,
  biweekly: 26,
  monthly: 12
};

export function getPaymentsPerYear(frequency) {
  const payments = PAYMENTS_PER_YEAR[frequency];

  if (!payments) {
    throw new RangeError("Unsupported payment frequency.");
  }

  return payments;
}

export function getPeriodicRate({
  annualRatePercent,
  frequency,
  compoundingPeriodsPerYear = 2
}) {
  if (
    typeof annualRatePercent !== "number" ||
    !Number.isFinite(annualRatePercent) ||
    annualRatePercent < 0
  ) {
    throw new RangeError("Annual rate must be a non-negative number.");
  }

  if (
    !Number.isInteger(compoundingPeriodsPerYear) ||
    compoundingPeriodsPerYear < 1
  ) {
    throw new RangeError(
      "Compounding periods per year must be a positive integer."
    );
  }

  const paymentsPerYear = getPaymentsPerYear(frequency);
  const annualRate = annualRatePercent / 100;

  if (annualRate === 0) {
    return 0;
  }

  return (
    Math.pow(
      1 + annualRate / compoundingPeriodsPerYear,
      compoundingPeriodsPerYear / paymentsPerYear
    ) - 1
  );
}
