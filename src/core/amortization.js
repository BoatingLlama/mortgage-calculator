
import { generatePaymentDates } from "./dates.js";
import { getPaymentsPerYear } from "./frequency.js";
import { calculateInterestBetweenDates } from "./accrual.js";

const MONEY_PRECISION = 100;
const MAX_BINARY_SEARCH_ITERATIONS = 120;

function validateInputs({
  principal,
  annualRatePercent,
  amortizationYears
}) {
  if (!Number.isFinite(principal) || principal <= 0) {
    throw new RangeError("Principal must be greater than zero.");
  }

  if (
    !Number.isFinite(annualRatePercent) ||
    annualRatePercent < 0
  ) {
    throw new RangeError("Annual interest rate must be non-negative.");
  }

  if (
    !Number.isInteger(amortizationYears) ||
    amortizationYears < 1
  ) {
    throw new RangeError("Amortization years must be a positive integer.");
  }
}

function calculateIntervalInterest({
  balance,
  annualRatePercent,
  startDate,
  endDate,
  compounding,
  frequency,
  firstPaymentDate
}) {
  return calculateInterestBetweenDates({
    frequency,
    firstPaymentDate,
    principal: balance,
    annualRatePercent,
    startDate,
    endDate,
    compounding
  });
}

function remainingBalance({
  frequency,
  paymentAmount,
  principal,
  annualRatePercent,
  loanStartDate,
  paymentDates,
  compounding
}) {
  let balance = principal;
  let previousDate = loanStartDate;

  for (const paymentDate of paymentDates) {
    const interest = calculateIntervalInterest({
      frequency,
      firstPaymentDate: paymentDates[0],
      balance,
      annualRatePercent,
      startDate: previousDate,
      endDate: paymentDate,
      compounding
    });

    const amountDue = balance + interest;

    if (paymentAmount >= amountDue) {
      return 0;
    }

    balance = amountDue - paymentAmount;
    previousDate = paymentDate;
  }

  return balance;
}

function findRegularPayment({
  frequency,
  principal,
  annualRatePercent,
  loanStartDate,
  paymentDates,
  compounding
}) {
  let low = 0;
  let high = principal;

  while (
    remainingBalance({
      frequency,
      paymentAmount: high,
      principal,
      annualRatePercent,
      loanStartDate,
      paymentDates,
      compounding
    }) > 0
  ) {
    high *= 2;

    if (!Number.isFinite(high)) {
      throw new RangeError("Unable to calculate a valid payment amount.");
    }
  }

  for (let i = 0; i < MAX_BINARY_SEARCH_ITERATIONS; i++) {
    const middle = (low + high) / 2;

    const balance = remainingBalance({
      frequency,
      paymentAmount: middle,
      principal,
      annualRatePercent,
      loanStartDate,
      paymentDates,
      compounding
    });

    if (balance > 0) {
      low = middle;
    } else {
      high = middle;
    }
  }

  return Math.ceil(high * MONEY_PRECISION - 1e-6) / MONEY_PRECISION;
}

export function calculateAmortization({
  principal,
  annualRatePercent,
  loanStartDate,
  firstPaymentDate,
  frequency,
  amortizationYears,
  compounding = "semiannually"
}) {
  validateInputs({
    principal,
    annualRatePercent,
    amortizationYears
  });

  const paymentsPerYear = getPaymentsPerYear(frequency);
  const paymentCount = amortizationYears * paymentsPerYear;

  if (!Number.isSafeInteger(paymentCount)) {
    throw new RangeError("Payment count is too large.");
  }

  const paymentDates = generatePaymentDates({
    loanStartDate,
    firstPaymentDate,
    frequency,
    count: paymentCount
  });

  const regularPayment = findRegularPayment({
    frequency,
    principal,
    annualRatePercent,
    loanStartDate,
    paymentDates,
    compounding
  });

  const schedule = [];

  let balance = principal;
  let previousDate = loanStartDate;
  let totalInterest = 0;
  let totalPayments = 0;

  for (let i = 0; i < paymentDates.length; i++) {
    const paymentDate = paymentDates[i];

    const interest = calculateIntervalInterest({
      frequency,
      firstPaymentDate: paymentDates[0],
      balance,
      annualRatePercent,
      startDate: previousDate,
      endDate: paymentDate,
      compounding
    });

    const amountDue = balance + interest;
    const isFinalScheduledPayment = i === paymentDates.length - 1;

    let payment = Math.min(regularPayment, amountDue);

    // Adjust the final scheduled payment to clear any remaining balance.
    if (isFinalScheduledPayment) {
      payment = amountDue;
    }

    const principalPaid = payment - interest;
    let closingBalance = amountDue - payment;

    if (closingBalance < 0.0000001) {
      closingBalance = 0;
    }

    schedule.push({
      paymentNumber: i + 1,
      date: paymentDate,
      openingBalance: balance,
      daysSincePreviousPayment:
        (Date.parse(`${paymentDate}T00:00:00Z`) -
          Date.parse(`${previousDate}T00:00:00Z`)) /
        86400000,
      interest,
      payment,
      principalPaid,
      closingBalance
    });

    totalInterest += interest;
    totalPayments += payment;
    balance = closingBalance;
    previousDate = paymentDate;

    if (balance === 0) {
      break;
    }
  }

  return {
    principal,
    annualRatePercent,
    frequency,
    amortizationYears,
    compounding,
    regularPayment,
    paymentsPerYear,
    scheduledPaymentCount: paymentCount,
    actualPaymentCount: schedule.length,
    totalInterest,
    totalPayments,
    payoffDate: schedule[schedule.length - 1].date,
    schedule
  };
}
