/**
 * Interest accrual using an Actual/365 Fixed day-count convention.
 *
 * annualRatePercent is a nominal annual rate expressed as a percentage
 * (for example, 5 means 5%). The nominal rate is compounded at the selected
 * frequency, then converted to an equivalent daily rate for the exact number
 * of elapsed calendar days.
 *
 * This is a documented calculation convention, not a promise to reproduce
 * every lender's contract or mortgage statement.
 */

const COMPOUNDING_PERIODS_PER_YEAR = Object.freeze({
  annually: 1,
  semiannually: 2,
  monthly: 12,
});

function validateInputs(principal, annualRatePercent, days, compounding) {
  if (!Number.isFinite(principal) || principal < 0) {
    throw new RangeError("principal must be a finite number greater than or equal to zero");
  }

  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0) {
    throw new RangeError("annualRatePercent must be a finite percentage greater than or equal to zero");
  }

  if (!Number.isInteger(days) || days < 0) {
    throw new RangeError("days must be a non-negative integer");
  }

  if (!Object.hasOwn(COMPOUNDING_PERIODS_PER_YEAR, compounding)) {
    throw new RangeError("compounding must be annually, semiannually, or monthly");
  }
}

/** Returns the equivalent daily interest rate as a decimal, not a percent. */
export function getDailyInterestRate(annualRatePercent, compounding = "semiannually") {
  validateInputs(0, annualRatePercent, 0, compounding);

  const periodsPerYear = COMPOUNDING_PERIODS_PER_YEAR[compounding];
  const nominalAnnualRate = annualRatePercent / 100;
  return Math.pow(1 + nominalAnnualRate / periodsPerYear, periodsPerYear / 365) - 1;
}

/**
 * Calculates interest accrued on a constant principal balance over an exact
 * number of elapsed calendar days. Returns an unrounded dollar amount.
 */
export function calculateAccruedInterest(
  principal,
  annualRatePercent,
  days,
  compounding = "semiannually",
) {
  validateInputs(principal, annualRatePercent, days, compounding);

  if (principal === 0 || annualRatePercent === 0 || days === 0) return 0;

  const periodsPerYear = COMPOUNDING_PERIODS_PER_YEAR[compounding];
  const nominalAnnualRate = annualRatePercent / 100;
  const growthFactor = Math.pow(
    1 + nominalAnnualRate / periodsPerYear,
    (periodsPerYear * days) / 365,
  );

  return principal * (growthFactor - 1);
}
