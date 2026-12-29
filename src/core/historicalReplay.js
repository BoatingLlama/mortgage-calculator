
import { validateHistoricalPayments } from "./historicalPayments.js";
import { calculateInterestAcrossRateChanges, validateRateChanges } from "./rateChanges.js";

const EPSILON = 0.0000001;

function validateInputs({
  principal,
  annualRatePercent,
  loanStartDate,
  asOfDate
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
    typeof loanStartDate !== "string" ||
    typeof asOfDate !== "string"
  ) {
    throw new TypeError("Loan dates must be strings.");
  }
}

function applyPayment(amount, balance, accruedInterest) {
  const interestPaid = Math.min(amount, accruedInterest);
  const remainingPayment = amount - interestPaid;
  const principalPaid = Math.min(remainingPayment, balance);

  const appliedAmount = interestPaid + principalPaid;

  return {
    interestPaid,
    principalPaid,
    appliedAmount,
    unappliedAmount: Math.max(0, amount - appliedAmount),
    remainingBalance: Math.max(0, balance - principalPaid),
    remainingInterest: Math.max(0, accruedInterest - interestPaid)
  };
}

export function calculateHistoricalPosition({
  principal,
  annualRatePercent,
  loanStartDate,
  asOfDate,
  payments = [],
  rateChanges = [],
  compounding = "semiannually",
  frequency,
  firstPaymentDate
}) {
  validateInputs({
    principal,
    annualRatePercent,
    loanStartDate,
    asOfDate
  });

  const validatedRates = validateRateChanges({ rateChanges: rateChanges.filter(change => change.date <= asOfDate), loanStartDate, throughDate: asOfDate });
  const validatedPayments = validateHistoricalPayments({
    payments,
    loanStartDate,
    throughDate: asOfDate
  });

  let balance = principal;
  let accruedInterest = 0;
  let previousDate = loanStartDate;

  let totalInterestAccrued = 0;
  let totalInterestPaid = 0;
  let totalPrincipalPaid = 0;
  let totalPaymentsReceived = 0;
  let totalAppliedPayments = 0;
  let totalUnappliedPayments = 0;

  const history = [];

  for (const payment of validatedPayments) {
    const interest = calculateInterestAcrossRateChanges({
      principal: balance > EPSILON ? balance + accruedInterest : 0,
      initialRatePercent: annualRatePercent,
      startDate: previousDate, endDate: payment.date,
      rateChanges: validatedRates, compounding, frequency, firstPaymentDate
    });

    accruedInterest += interest;
    totalInterestAccrued += interest;

    let result;

    if (
      payment.type === "extra" &&
      payment.treatment === "principal-only"
    ) {
      const principalPaid = Math.min(payment.amount, balance);

      result = {
        interestPaid: 0,
        principalPaid,
        appliedAmount: principalPaid,
        unappliedAmount: Math.max(0, payment.amount - principalPaid),
        remainingBalance: Math.max(0, balance - principalPaid),
        remainingInterest: accruedInterest
      };
    } else {
      result = applyPayment(
        payment.amount,
        balance,
        accruedInterest
      );
    }

    balance = result.remainingBalance;
    accruedInterest = result.remainingInterest;

    totalInterestPaid += result.interestPaid;
    totalPrincipalPaid += result.principalPaid;
    totalPaymentsReceived += payment.amount;
    totalAppliedPayments += result.appliedAmount;
    totalUnappliedPayments += result.unappliedAmount;

    history.push({
      id: payment.id,
      date: payment.date,
      type: payment.type,
      amountReceived: payment.amount,
      interestAccrued: interest,
      interestPaid: result.interestPaid,
      principalPaid: result.principalPaid,
      appliedAmount: result.appliedAmount,
      unappliedAmount: result.unappliedAmount,
      closingBalance: balance,
      accruedInterestRemaining: accruedInterest,
      totalRemaining: balance + accruedInterest
    });

    if (balance <= EPSILON) {
      balance = 0;
    }

    if (accruedInterest <= EPSILON) {
      accruedInterest = 0;
    }

    previousDate = payment.date;
  }

  const interestSinceLastPayment = calculateInterestAcrossRateChanges({
    principal: balance > EPSILON ? balance + accruedInterest : 0,
    initialRatePercent: annualRatePercent,
    startDate: previousDate, endDate: asOfDate,
    rateChanges: validatedRates, compounding, frequency, firstPaymentDate
  });

  accruedInterest += interestSinceLastPayment;
  totalInterestAccrued += interestSinceLastPayment;

  return {
    principal,
    annualRatePercent,
    loanStartDate,
    asOfDate,
    compounding,
    balance,
    accruedInterest,
    totalRemaining: balance + accruedInterest,
    interestSinceLastPayment,
    totalInterestAccrued,
    totalInterestPaid,
    totalPrincipalPaid,
    totalPaymentsReceived,
    totalAppliedPayments,
    totalUnappliedPayments,
    lastPaymentDate: history.length
      ? history[history.length - 1].date
      : null,
    paymentCount: history.length,
    paidOff: balance <= EPSILON && accruedInterest <= EPSILON,
    history
  };
}
