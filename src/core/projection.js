
import { calculateAmortization } from "./amortization.js";
import { calculateHistoricalPosition } from "./historicalReplay.js";
import { generatePaymentDates } from "./dates.js";
import { getPaymentsPerYear } from "./frequency.js";
import { generateExtraPaymentEvents } from "./extraPayments.js";
import { calculateInterestAcrossRateChanges, validateRateChanges } from "./rateChanges.js";

const EPSILON = 0.0000001;
const DAY_MS = 86400000;
const MAX_EXTENSION_YEARS = 100;

function addOneDay(dateString) {
  const timestamp = Date.parse(`${dateString}T00:00:00Z`) + DAY_MS;
  return new Date(timestamp).toISOString().slice(0, 10);
}

function daysBetween(startDate, endDate) {
  return (
    Date.parse(`${endDate}T00:00:00Z`) -
    Date.parse(`${startDate}T00:00:00Z`)
  ) / DAY_MS;
}

function applyPayment(amount, balance, accruedInterest) {
  const interestPaid = Math.min(amount, accruedInterest);

  const principalPaid = Math.min(
    amount - interestPaid,
    balance
  );

  return {
    interestPaid,
    principalPaid,
    appliedAmount: interestPaid + principalPaid,
    remainingBalance: Math.max(0, balance - principalPaid),
    remainingInterest: Math.max(0, accruedInterest - interestPaid)
  };
}


function calculateRenewalPayment({
  balance,
  accruedInterest,
  effectiveDate,
  paymentDates,
  annualRatePercent,
  rateChanges,
  compounding,
  period
}) {
  const remainingDates = paymentDates.filter(date => date > effectiveDate);
  if (remainingDates.length === 0) return null;

  const remainingAmount = balance + accruedInterest;
  if (remainingAmount <= EPSILON) return 0;

  function remainingAfterPayments(paymentAmount) {
    let currentBalance = balance;
    let currentInterest = accruedInterest;
    let previousDate = effectiveDate;

    for (const date of remainingDates) {
      currentInterest += calculateInterestAcrossRateChanges({
        ...period,
        principal: currentBalance > EPSILON ? currentBalance + currentInterest : 0,
        initialRatePercent: annualRatePercent,
        startDate: previousDate,
        endDate: date,
        rateChanges,
        compounding
      });

      const amountDue = currentBalance + currentInterest;
      const applied = Math.min(paymentAmount, amountDue);
      const interestPaid = Math.min(applied, currentInterest);
      currentInterest -= interestPaid;
      currentBalance = Math.max(0, currentBalance - (applied - interestPaid));
      previousDate = date;

      if (currentBalance <= EPSILON && currentInterest <= EPSILON) return 0;
    }

    return currentBalance + currentInterest;
  }

  let low = 0;
  let high = remainingAmount;
  while (remainingAfterPayments(high) > EPSILON) {
    high *= 2;
    if (!Number.isFinite(high)) {
      throw new RangeError("Unable to calculate the renewed mortgage payment.");
    }
  }

  for (let iteration = 0; iteration < 100; iteration += 1) {
    const middle = (low + high) / 2;
    if (remainingAfterPayments(middle) > EPSILON) low = middle;
    else high = middle;
  }

  return Math.ceil(high * 100 - 1e-6) / 100;
}

function simulateFuturePayments({
  startingBalance,
  startingAccruedInterest,
  startDate,
  paymentDates,
  renewalPaymentDates = paymentDates,
  regularPayment,
  annualRatePercent,
  compounding,
  extraEvents,
  rateChanges = [],
  period
}) {
  const scheduledDates = new Set(paymentDates);
  let currentRegularPayment = regularPayment;
  const paymentAdjustments = [];
  const eventsByDate = new Map();

  for (const event of extraEvents) {
    if (!eventsByDate.has(event.date)) {
      eventsByDate.set(event.date, []);
    }

    eventsByDate.get(event.date).push(event);
  }

  const allDates = [
    ...new Set([
      ...scheduledDates,
      ...eventsByDate.keys(),
      ...rateChanges.filter(change => change.date >= startDate).map(change => change.date)
    ])
  ].sort();

  let balance = startingBalance;
  let accruedInterest = startingAccruedInterest;
  let previousDate = startDate;

  let totalInterest = 0;
  let totalRegularPayments = 0;
  let totalExtraPayments = 0;
  let totalExtraPrincipal = 0;

  const schedule = [];

  for (const date of allDates) {
    if (balance <= EPSILON && accruedInterest <= EPSILON) {
      break;
    }

    const openingBalance = balance;
    const openingAccruedInterest = accruedInterest;

    const interest = calculateInterestAcrossRateChanges({
      ...period,
      principal: balance > EPSILON ? balance + accruedInterest : 0,
      initialRatePercent: annualRatePercent,
      startDate: previousDate, endDate: date, rateChanges, compounding
    });

    accruedInterest += interest;
    totalInterest += interest;

    let regularPaymentApplied = 0;
    let regularInterestPaid = 0;
    let regularPrincipalPaid = 0;

    if (scheduledDates.has(date)) {
      const amountDue = balance + accruedInterest;

      const result = applyPayment(
        Math.min(currentRegularPayment, amountDue),
        balance,
        accruedInterest
      );

      balance = result.remainingBalance;
      accruedInterest = result.remainingInterest;

      regularPaymentApplied = result.appliedAmount;
      regularInterestPaid = result.interestPaid;
      regularPrincipalPaid = result.principalPaid;

      totalRegularPayments += regularPaymentApplied;
    }

    const appliedExtras = [];

    for (const extra of eventsByDate.get(date) ?? []) {
      if (balance <= EPSILON && accruedInterest <= EPSILON) {
        break;
      }

      let result;

      if (extra.treatment === "principal-only") {
        const principalPaid = Math.min(extra.amount, balance);

        result = {
          interestPaid: 0,
          principalPaid,
          appliedAmount: principalPaid,
          remainingBalance: Math.max(0, balance - principalPaid),
          remainingInterest: accruedInterest
        };
      } else {
        result = applyPayment(
          extra.amount,
          balance,
          accruedInterest
        );
      }

      balance = result.remainingBalance;
      accruedInterest = result.remainingInterest;

      totalExtraPayments += result.appliedAmount;
      totalExtraPrincipal += result.principalPaid;

      appliedExtras.push({
        sourceId: extra.sourceId,
        requestedAmount: extra.amount,
        appliedAmount: result.appliedAmount,
        interestPaid: result.interestPaid,
        principalPaid: result.principalPaid,
        treatment: extra.treatment
      });
    }

    if (balance <= EPSILON) balance = 0;
    if (accruedInterest <= EPSILON) accruedInterest = 0;

    const rateChange = rateChanges.find(change => change.date === date) ?? null;
    let newRegularPayment = null;
    const remainingRenewalDates = renewalPaymentDates.filter(paymentDate => paymentDate > date);
    if (rateChange && balance + accruedInterest > EPSILON && remainingRenewalDates.length > 0) {
      newRegularPayment = calculateRenewalPayment({
        period,
        balance,
        accruedInterest,
        effectiveDate: date,
        paymentDates: remainingRenewalDates,
        annualRatePercent,
        rateChanges: rateChanges.filter(change => change.date <= date),
        compounding
      });
      if (newRegularPayment !== null) {
        const previousPayment = currentRegularPayment;
        currentRegularPayment = newRegularPayment;
        paymentAdjustments.push({
          date,
          annualRatePercent: rateChange.annualRatePercent,
          previousPayment,
          newPayment: newRegularPayment
        });
      }
    }

    schedule.push({
      date,
      rateChange,
      newRegularPayment,
      daysSincePreviousEvent: daysBetween(previousDate, date),
      openingBalance,
      openingAccruedInterest,
      interestAccrued: interest,
      regularPayment: regularPaymentApplied,
      regularInterestPaid,
      regularPrincipalPaid,
      extraPayments: appliedExtras,
      totalExtraApplied: appliedExtras.reduce(
        (sum, entry) => sum + entry.appliedAmount,
        0
      ),
      closingBalance: balance,
      accruedInterestRemaining: accruedInterest,
      totalRemaining: balance + accruedInterest
    });

    previousDate = date;
  }

  const paidOff = balance <= EPSILON && accruedInterest <= EPSILON;

  return {
    schedule,
    balance,
    accruedInterest,
    totalRemaining: balance + accruedInterest,
    totalInterest,
    totalRegularPayments,
    finalRegularPayment: currentRegularPayment,
    paymentAdjustments,
    totalExtraPayments,
    totalExtraPrincipal,
    totalPayments: totalRegularPayments + totalExtraPayments,
    payoffDate: paidOff && schedule.length
      ? schedule[schedule.length - 1].date
      : null,
    paidOff
  };
}

export function calculateMortgageProjection({
  principal,
  annualRatePercent,
  loanStartDate,
  firstPaymentDate,
  frequency,
  amortizationYears,
  asOfDate,
  historicalPayments = [],
  futureExtraPayments = [],
  rateChanges = [],
  compounding = "semiannually",
  assumeScheduledPayments = false
}) {
  const originalMortgage = calculateAmortization({
    principal,
    annualRatePercent,
    loanStartDate,
    firstPaymentDate,
    frequency,
    amortizationYears,
    compounding
  });

  const rateValidationEnd = `${Number(asOfDate.slice(0, 4)) + amortizationYears + MAX_EXTENSION_YEARS}-12-31`;
  const validatedRates = validateRateChanges({ rateChanges, loanStartDate, throughDate: rateValidationEnd });

  const paymentsPerYear = getPaymentsPerYear(frequency);

  const maximumPaymentCount =
    (amortizationYears + MAX_EXTENSION_YEARS) * paymentsPerYear;

  const allPaymentDates = generatePaymentDates({
    loanStartDate,
    firstPaymentDate,
    frequency,
    count: maximumPaymentCount
  });

  const futurePaymentDates = allPaymentDates.filter(
    date => date > asOfDate
  );

  if (futurePaymentDates.length === 0) {
    throw new RangeError(
      "No future scheduled payment dates are available."
    );
  }

  const lastProjectionDate =
    futurePaymentDates[futurePaymentDates.length - 1];
  const originalAmortizationEndDate =
    allPaymentDates[amortizationYears * paymentsPerYear - 1];
  const renewalPaymentDates = futurePaymentDates.filter(
    date => date <= originalAmortizationEndDate
  );

  const period = { frequency, firstPaymentDate };

  // Replay the contract from the start so past rate changes reset the payment.
  const contract = simulateFuturePayments({
    period, startingBalance: principal, startingAccruedInterest: 0, startDate: loanStartDate,
    paymentDates: allPaymentDates,
    renewalPaymentDates: allPaymentDates.filter(date => date <= originalAmortizationEndDate),
    regularPayment: originalMortgage.regularPayment, annualRatePercent, compounding,
    extraEvents: [], rateChanges: validatedRates.filter(change => change.date < asOfDate)
  });
  const currentPayment = contract.paymentAdjustments.at(-1)?.newPayment ?? originalMortgage.regularPayment;

  let payments = historicalPayments;
  if (assumeScheduledPayments) {
    const due = contract.schedule.filter(row => row.date <= asOfDate && row.regularPayment > 0);
    // Entered regular payments on the same date (e.g. split/partial) replace a single closest due date.
    const enteredScheduledDates = new Set(
      historicalPayments.filter(p => p.type === "scheduled").map(p => p.date)
    );
    for (const entryDate of enteredScheduledDates) {
      const gap = row => Math.abs(daysBetween(row.date, entryDate));
      if (!due.length) continue;
      const nearestIndex = due.reduce(
        (best, row, i) => gap(row) < gap(due[best]) ? i : best,
        0
      );
      // Allow a small posting-date shift, but don't suppress an assumed payment
      // when the entered payment is clearly for a different due date.
      if (gap(due[nearestIndex]) <= 7) due.splice(nearestIndex, 1);
    }
    payments = [...due.map(row => ({ id: `auto-${row.date}`, date: row.date, amount: row.regularPayment, type: "scheduled" })), ...historicalPayments];
  }

  const historicalPosition = calculateHistoricalPosition({
    principal, annualRatePercent, loanStartDate, asOfDate, payments,
    rateChanges: validatedRates, compounding, frequency, firstPaymentDate
  });

  if (historicalPosition.paidOff) {
    throw new RangeError(
      "The mortgage is already paid off as of the selected date."
    );
  }

  const futureEvents = generateExtraPaymentEvents({
    extraPayments: futureExtraPayments,
    fromDate: addOneDay(asOfDate),
    throughDate: lastProjectionDate
  });

  const startingPosition = {
    startingBalance: historicalPosition.balance,
    startingAccruedInterest: historicalPosition.accruedInterest,
    startDate: asOfDate
  };

  const baselineProjection = simulateFuturePayments({
    ...startingPosition,
    paymentDates: futurePaymentDates,
    renewalPaymentDates,
    period,
    regularPayment: currentPayment,
    annualRatePercent,
    compounding,
    extraEvents: [],
    rateChanges: validatedRates
  });

  const projection = simulateFuturePayments({
    ...startingPosition,
    paymentDates: futurePaymentDates,
    renewalPaymentDates,
    period,
    regularPayment: currentPayment,
    annualRatePercent,
    compounding,
    extraEvents: futureEvents,
    rateChanges: validatedRates
  });

  return {
    originalMortgage,
    historicalPosition,
    regularPayment: currentPayment,
    startingBalance: historicalPosition.balance,
    startingAccruedInterest: historicalPosition.accruedInterest,
    asOfDate,
    baselineProjection,
    projection,
    futureInterestSaved:
      baselineProjection.totalInterest - projection.totalInterest,
    futureDaysSaved:
      baselineProjection.payoffDate && projection.payoffDate
        ? daysBetween(
            projection.payoffDate,
            baselineProjection.payoffDate
          )
        : null
  };
}
