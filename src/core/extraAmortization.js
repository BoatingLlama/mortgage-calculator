
import { calculateAmortization } from "./amortization.js";
import { calculateInterestBetweenDates } from "./accrual.js";
import { generateExtraPaymentEvents } from "./extraPayments.js";

const EPSILON = 0.0000001;
const DAY_MS = 24 * 60 * 60 * 1000;

function daysBetween(startDate, endDate) {
  return (
    Date.parse(`${endDate}T00:00:00Z`) -
    Date.parse(`${startDate}T00:00:00Z`)
  ) / DAY_MS;
}

function roundMoney(amount) {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

function applyPayment(amount, balance, accruedInterest) {
  const interestPaid = Math.min(amount, accruedInterest);
  const remainingPayment = amount - interestPaid;
  const principalPaid = Math.min(remainingPayment, balance);

  return {
    interestPaid,
    principalPaid,
    remainingBalance: Math.max(0, balance - principalPaid),
    remainingInterest: Math.max(0, accruedInterest - interestPaid),
    appliedAmount: interestPaid + principalPaid
  };
}

export function calculateAmortizationWithExtras({
  principal,
  annualRatePercent,
  loanStartDate,
  firstPaymentDate,
  frequency,
  amortizationYears,
  compounding = "semiannually",
  extraPayments = []
}) {
  const baseline = calculateAmortization({
    principal,
    annualRatePercent,
    loanStartDate,
    firstPaymentDate,
    frequency,
    amortizationYears,
    compounding
  });

  const events = generateExtraPaymentEvents({
    extraPayments,
    fromDate: loanStartDate,
    throughDate: baseline.payoffDate
  });

  const scheduledPayments = new Map(
    baseline.schedule.map(payment => [payment.date, payment])
  );

  const eventsByDate = new Map();

  for (const event of events) {
    if (!eventsByDate.has(event.date)) {
      eventsByDate.set(event.date, []);
    }

    eventsByDate.get(event.date).push(event);
  }

  const allDates = [
    ...new Set([
      ...scheduledPayments.keys(),
      ...eventsByDate.keys()
    ])
  ].sort();

  let balance = principal;
  let accruedInterest = 0;
  let previousDate = loanStartDate;

  let totalInterest = 0;
  let totalRegularPayments = 0;
  let totalExtraPayments = 0;
  let totalExtraPrincipal = 0;
  let totalExtraInterest = 0;

  const schedule = [];

  for (const date of allDates) {
    if (balance <= EPSILON && accruedInterest <= EPSILON) {
      break;
    }

    const openingBalance = balance;
    const openingAccruedInterest = accruedInterest;

    const interest = calculateInterestBetweenDates({
      frequency,
      firstPaymentDate,
      principal: balance,
      annualRatePercent,
      startDate: previousDate,
      endDate: date,
      compounding
    });

    accruedInterest += interest;
    totalInterest += interest;

    let regularPayment = 0;
    let regularInterestPaid = 0;
    let regularPrincipalPaid = 0;

    const scheduledPayment = scheduledPayments.get(date);

    // Scheduled payments are processed before extra payments on the same date.
    if (scheduledPayment) {
      const isFinalScheduledPayment =
        date === baseline.payoffDate;

      const amountDue = balance + accruedInterest;

      regularPayment = Math.min(
        isFinalScheduledPayment
          ? amountDue
          : baseline.regularPayment,
        amountDue
      );

      const result = applyPayment(
        regularPayment,
        balance,
        accruedInterest
      );

      balance = result.remainingBalance;
      accruedInterest = result.remainingInterest;

      regularInterestPaid = result.interestPaid;
      regularPrincipalPaid = result.principalPaid;

      regularPayment = result.appliedAmount;
      totalRegularPayments += regularPayment;
    }

    const appliedExtras = [];
    const dateExtras = eventsByDate.get(date) ?? [];

    for (const extra of dateExtras) {
      if (balance <= EPSILON && accruedInterest <= EPSILON) {
        break;
      }

      let appliedAmount = 0;
      let principalPaid = 0;
      let interestPaid = 0;

      if (extra.treatment === "regular") {
        const result = applyPayment(
          extra.amount,
          balance,
          accruedInterest
        );

        balance = result.remainingBalance;
        accruedInterest = result.remainingInterest;

        appliedAmount = result.appliedAmount;
        principalPaid = result.principalPaid;
        interestPaid = result.interestPaid;
      } else {
        // Principal-only extras never pay accrued interest.
        principalPaid = Math.min(extra.amount, balance);
        balance = Math.max(0, balance - principalPaid);
        appliedAmount = principalPaid;
      }

      totalExtraPayments += appliedAmount;
      totalExtraPrincipal += principalPaid;
      totalExtraInterest += interestPaid;

      appliedExtras.push({
        sourceId: extra.sourceId,
        requestedAmount: extra.amount,
        appliedAmount,
        principalPaid,
        interestPaid,
        treatment: extra.treatment
      });
    }

    const closingBalance = balance;
    const totalRemaining = balance + accruedInterest;

    schedule.push({
      date,
      daysSincePreviousEvent: daysBetween(previousDate, date),
      openingBalance,
      openingAccruedInterest,
      interestAccrued: interest,
      regularPayment,
      regularInterestPaid,
      regularPrincipalPaid,
      extraPayments: appliedExtras,
      totalExtraApplied: appliedExtras.reduce(
        (sum, extra) => sum + extra.appliedAmount,
        0
      ),
      closingBalance,
      accruedInterestRemaining: accruedInterest,
      totalRemaining
    });

    if (balance <= EPSILON) {
      balance = 0;
    }

    if (accruedInterest <= EPSILON) {
      accruedInterest = 0;
    }

    previousDate = date;
  }

  const payoffDate = schedule.length
    ? schedule[schedule.length - 1].date
    : loanStartDate;

  const totalPayments = totalRegularPayments + totalExtraPayments;
  const interestSaved = baseline.totalInterest - totalInterest;

  return {
    principal,
    annualRatePercent,
    frequency,
    amortizationYears,
    compounding,
    regularPayment: baseline.regularPayment,
    baseline,
    schedule,
    totalInterest,
    totalRegularPayments,
    totalExtraPayments,
    totalExtraPrincipal,
    totalExtraInterest,
    totalPayments,
    payoffDate,
    actualPaymentCount: schedule.filter(
      entry => entry.regularPayment > 0
    ).length,
    interestSaved,
    paymentsSaved: baseline.actualPaymentCount -
      schedule.filter(entry => entry.regularPayment > 0).length,
    daysSaved: daysBetween(payoffDate, baseline.payoffDate),
    paidOff: balance <= EPSILON && accruedInterest <= EPSILON
  };
}
