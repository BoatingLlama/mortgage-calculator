
import "./styles.css";
import { calculateAmortizationWithExtras } from "./core/extraAmortization.js";
import { calculateMortgageProjection } from "./core/projection.js";

const form = document.querySelector("#mortgage-form");
const extraForm = document.querySelector("#extra-form");
const historyForm = document.querySelector("#history-form");
const historyPanel = document.querySelector("#history-panel");
const historyPayments = [];
const rateChanges = [];
let nextRateChangeId = 1;
let nextHistoryId = 1;
let currentMode = "new";
let editingEntry = null;
let lastCalculationWindow = null;

const elements = {
  principal: document.querySelector("#principal"),
  rate: document.querySelector("#interest-rate"),
  amortization: document.querySelector("#amortization"),
  frequency: document.querySelector("#frequency"),
  compounding: document.querySelector("#compounding"),
  loanStart: document.querySelector("#loan-start"),
  firstPayment: document.querySelector("#first-payment"),

  emptyState: document.querySelector("#empty-state"),
  results: document.querySelector("#results"),
  scheduleSection: document.querySelector("#schedule-section"),
  scheduleBody: document.querySelector("#schedule-body"),

  regularPayment: document.querySelector("#regular-payment"),
  frequencyLabel: document.querySelector("#payment-frequency-label"),
  totalInterest: document.querySelector("#total-interest"),
  totalPayments: document.querySelector("#total-payments"),
  payoffDate: document.querySelector("#payoff-date"),
  paymentCount: document.querySelector("#payment-count"),

  summaryPrincipal: document.querySelector("#summary-principal"),
  summaryRate: document.querySelector("#summary-rate"),
  summaryAmortization: document.querySelector("#summary-amortization"),

  extraType: document.querySelector("#extra-type"),
  extraAmount: document.querySelector("#extra-amount"),
  extraTreatment: document.querySelector("#extra-treatment"),
  extraDate: document.querySelector("#extra-date"),
  recurringStart: document.querySelector("#recurring-start"),
  recurringEnd: document.querySelector("#recurring-end"),
  recurringFrequency: document.querySelector("#recurring-frequency"),
  oneTimeFields: document.querySelector("#one-time-fields"),
  recurringFields: document.querySelector("#recurring-fields"),
  extraList: document.querySelector("#extra-list"),
  extraCount: document.querySelector("#extra-count"),

  extraSummary: document.querySelector("#extra-summary"),
  interestSaved: document.querySelector("#interest-saved"),
  timeSaved: document.querySelector("#time-saved"),
  extraTotal: document.querySelector("#extra-total"),
  baselinePayoff: document.querySelector("#baseline-payoff"),
  renewalSummary: document.querySelector("#renewal-summary"),
  renewalSummaryList: document.querySelector("#renewal-summary-list"),
  currentPosition: document.querySelector("#current-position"),
  currentAccruedInterest: document.querySelector("#current-accrued-interest"),
  currentTotalRemaining: document.querySelector("#current-total-remaining"),
  asOfDate: document.querySelector("#as-of-date"),
  historyDate: document.querySelector("#history-date"),
  historyAmount: document.querySelector("#history-amount"),
  historyType: document.querySelector("#history-type"),
  historyTreatment: document.querySelector("#history-treatment"),
  historyTreatmentField: document.querySelector("#history-treatment-field"),
  historyList: document.querySelector("#history-list"),
  historyCount: document.querySelector("#history-count"),
  rateChangeForm: document.querySelector("#rate-change-form"),
  rateChangeDate: document.querySelector("#rate-change-date"),
  rateChangeRate: document.querySelector("#rate-change-rate"),
  rateChangeList: document.querySelector("#rate-change-list"),
  rateChangeCount: document.querySelector("#rate-change-count"),
  printSummary: document.querySelector("#print-summary"),
  printFull: document.querySelector("#print-full"),
  printSchedule: document.querySelector("#print-schedule")
};

const currencyFormatter = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD"
});

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC"
});

let extraPayments = [];
let nextExtraId = 1;

const editForms = {
  extra: { form: extraForm, submit: extraForm.querySelector('button[type="submit"]'), label: "Add extra payment" },
  history: { form: historyForm, submit: historyForm.querySelector('button[type="submit"]'), label: "Add payment to history" },
  rate: { form: elements.rateChangeForm, submit: elements.rateChangeForm.querySelector('button[type="submit"]'), label: "Add rate change" }
};

for (const [kind, controls] of Object.entries(editForms)) {
  controls.cancel = document.createElement("button");
  controls.cancel.type = "button";
  controls.cancel.className = "secondary-button edit-cancel";
  controls.cancel.textContent = "Cancel edit";
  controls.cancel.hidden = true;
  controls.cancel.addEventListener("click", () => cancelEditing(kind));
  controls.submit.insertAdjacentElement("afterend", controls.cancel);
}

function setEditing(kind, id) {
  if (editingEntry) cancelEditing(editingEntry.kind, false);
  clearError(editForms[kind].form);
  editingEntry = { kind, id };
  editForms[kind].submit.textContent = "Save changes";
  editForms[kind].cancel.hidden = false;
  editForms[kind].form.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function cancelEditing(kind = editingEntry?.kind, clearValues = true) {
  if (!kind) return;
  const controls = editForms[kind];
  if (!controls) return;
  if (editingEntry?.kind === kind) editingEntry = null;
  controls.submit.textContent = controls.label;
  controls.cancel.hidden = true;
  clearError(controls.form);
  if (!clearValues) return;
  if (kind === "extra") {
    elements.extraAmount.value = "";
    elements.extraType.value = "one-time";
    elements.extraTreatment.value = "principal-only";
    updateExtraFields();
  } else if (kind === "history") {
    elements.historyAmount.value = "";
    elements.historyType.value = "scheduled";
    elements.historyTreatmentField.hidden = true;
  } else {
    elements.rateChangeRate.value = "";
  }
}

function makeActionButton(label, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

function formatMoney(value) {
  return currencyFormatter.format(value);
}

function formatDate(value) {
  return dateFormatter.format(new Date(`${value}T12:00:00Z`));
}

function getLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function initializeDates() {
  const today = getLocalDateString(new Date());

  elements.loanStart.value = today;
  elements.firstPayment.value = addDays(today, 14);
  elements.extraDate.value = addDays(today, 14);
  elements.recurringStart.value = addDays(today, 14);
}

function showError(message, target = form) {
  let error = target.querySelector(".error-message");

  if (!error) {
    error = document.createElement("p");
    error.className = "error-message";
    target.appendChild(error);
  }

  error.textContent = message;
}

function clearError(target = form) {
  target.querySelector(".error-message")?.remove();
}

function getMortgageInputs() {
  return {
    principal: Number(elements.principal.value),
    annualRatePercent: Number(elements.rate.value),
    amortizationYears: Number(elements.amortization.value),
    frequency: elements.frequency.value,
    compounding: elements.compounding.value,
    loanStartDate: elements.loanStart.value,
    firstPaymentDate: elements.firstPayment.value
  };
}

function updateExtraFields() {
  const recurring = elements.extraType.value === "recurring";

  elements.oneTimeFields.hidden = recurring;
  elements.recurringFields.hidden = !recurring;
  elements.extraDate.required = !recurring;
  elements.recurringStart.required = recurring;
}

function renderExtraList() {
  elements.extraList.replaceChildren();

  elements.extraCount.textContent = extraPayments.length;

  if (extraPayments.length === 0) {
    const empty = document.createElement("p");
    empty.className = "extra-empty";
    empty.textContent = "No extra payments added.";
    elements.extraList.appendChild(empty);
    return;
  }

  for (const payment of extraPayments) {
    const item = document.createElement("div");
    item.className = "extra-item";

    const details = document.createElement("div");
    details.className = "extra-item-details";

    const title = document.createElement("strong");
    title.textContent =
      `${formatMoney(payment.amount)} · ` +
      (payment.type === "one-time" ? "One-time" : "Recurring");

    const description = document.createElement("span");

    const treatment =
      payment.treatment === "principal-only"
        ? "Principal only"
        : "Interest first";

    if (payment.type === "one-time") {
      let note = "";
      if (lastCalculationWindow) {
        if (lastCalculationWindow.mode === "existing" && lastCalculationWindow.asOfDate && payment.date <= lastCalculationWindow.asOfDate) {
          note = " · Ignored (on or before calculation date)";
        } else if (lastCalculationWindow.startDate && payment.date < lastCalculationWindow.startDate) {
          note = " · Ignored (before mortgage start)";
        } else if (lastCalculationWindow.payoffDate && payment.date > lastCalculationWindow.payoffDate) {
          note = " · Ignored (after payoff)";
        }
      }
      description.textContent =
        `${formatDate(payment.date)} · ${treatment}${note}`;
    } else {
      description.textContent =
        `${payment.frequency} from ${formatDate(payment.startDate)}` +
        (payment.endDate ? ` until ${formatDate(payment.endDate)}` : "") +
        ` · ${treatment}`;
    }

    details.append(title, description);

    const actions = document.createElement("div");
    actions.className = "entry-actions";
    const edit = makeActionButton("Edit", "edit-entry", () => {
      elements.extraType.value = payment.type;
      updateExtraFields();
      elements.extraAmount.value = payment.amount;
      elements.extraTreatment.value = payment.treatment;
      if (payment.type === "one-time") {
        elements.extraDate.value = payment.date;
      } else {
        elements.recurringStart.value = payment.startDate;
        elements.recurringEnd.value = payment.endDate || "";
        elements.recurringFrequency.value = payment.frequency;
      }
      setEditing("extra", payment.id);
    });
    const remove = makeActionButton("Remove", "remove-extra", () => {
      if (editingEntry?.kind === "extra" && editingEntry.id === payment.id) cancelEditing("extra");
      extraPayments = extraPayments.filter(entry => entry.id !== payment.id);
      renderExtraList();
      calculate();
      autosave();
    });
    remove.setAttribute("aria-label", "Remove extra payment");
    actions.append(edit, remove);
    item.append(details, actions);
    elements.extraList.appendChild(item);
  }
}

function addExtraPayment(event) {
  event.preventDefault();
  clearError(extraForm);

  const amount = Number(elements.extraAmount.value);
  const treatment = elements.extraTreatment.value;

  if (!Number.isFinite(amount) || amount <= 0) {
    showError("Enter an extra payment amount greater than zero.", extraForm);
    return;
  }

  const payment = {
    id: nextExtraId++,
    amount,
    treatment
  };

  if (elements.extraType.value === "one-time") {
    payment.type = "one-time";
    payment.date = elements.extraDate.value;

    if (!payment.date) {
      showError("Select the extra payment date.", extraForm);
      return;
    }
  } else {
    payment.type = "recurring";
    payment.startDate = elements.recurringStart.value;
    payment.endDate = elements.recurringEnd.value || undefined;
    payment.frequency = elements.recurringFrequency.value;

    if (!payment.startDate) {
      showError("Select the recurring payment start date.", extraForm);
      return;
    }

    if (
      payment.endDate &&
      payment.endDate < payment.startDate
    ) {
      showError("The end date cannot precede the start date.", extraForm);
      return;
    }
  }

  if (currentMode === "existing" && payment.type === "one-time" && payment.date <= elements.asOfDate.value) {
    showError("That date is in the past. Add it under Payment history instead.", extraForm);
    return;
  }

  if (editingEntry?.kind === "extra") {
    const index = extraPayments.findIndex(entry => entry.id === editingEntry.id);
    if (index !== -1) extraPayments[index] = { ...payment, id: editingEntry.id };
    cancelEditing("extra");
  } else {
    extraPayments.push(payment);
    elements.extraAmount.value = "";
  }

  renderExtraList();
  calculate();
}

function renderSchedule(schedule) {
  const fragment = document.createDocumentFragment();

  schedule.forEach((payment, index) => {
    const row = document.createElement("tr");
    const historical = payment.source === "historical";
    const regularPayment = historical
      ? (payment.type === "scheduled" ? payment.amountReceived : 0)
      : (payment.regularPayment ?? 0);
    const extraAmount = historical
      ? (payment.type === "extra" ? (payment.appliedAmount ?? 0) : 0)
      : (payment.totalExtraApplied ?? 0);
    const openingBalance = payment.openingBalance;
    const principalPaid = historical
      ? (payment.principalPaid ?? 0)
      : payment.regularPrincipalPaid;
    const remaining = payment.totalRemaining;
    const unappliedNote = historical && payment.unappliedAmount > 0
      ? ` · Unapplied ${formatMoney(payment.unappliedAmount)}`
      : "";

    const values = [
      index + 1,
      `${formatDate(payment.date)}${historical ? " (Actual)" : " (Projected)"}${payment.rateChange ? ` · Rate changed to ${payment.rateChange.annualRatePercent}%` : ""}${payment.newRegularPayment !== null && payment.newRegularPayment !== undefined ? ` · New payment ${formatMoney(payment.newRegularPayment)}` : ""}${unappliedNote}`,
      formatMoney(openingBalance ?? 0),
      formatMoney(regularPayment),
      formatMoney(payment.interestAccrued ?? 0),
      formatMoney(principalPaid ?? 0),
      formatMoney(extraAmount),
      formatMoney(remaining ?? 0)
    ];

    values.forEach((value, columnIndex) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      if (columnIndex === 0) cell.className = "payment-number";
      row.appendChild(cell);
    });
    if (historical) row.classList.add("historical-row");
    fragment.appendChild(row);
  });

  elements.scheduleBody.replaceChildren(fragment);
}

function renderResults(result, inputs) {
  elements.emptyState.hidden = true;
  elements.results.hidden = false;
  elements.scheduleSection.hidden = false;

  elements.regularPayment.textContent =
    formatMoney(result.regularPayment);

  elements.frequencyLabel.textContent =
    inputs.frequency.charAt(0).toUpperCase() +
    inputs.frequency.slice(1);

  elements.totalInterest.textContent =
    formatMoney(result.totalInterest);

  elements.totalPayments.textContent =
    formatMoney(result.totalPayments);

  elements.payoffDate.textContent =
    formatDate(result.payoffDate);

  elements.paymentCount.textContent =
    result.actualPaymentCount.toLocaleString("en-CA");

  elements.summaryPrincipal.textContent =
    formatMoney(inputs.principal);

  elements.summaryRate.textContent =
    `${inputs.annualRatePercent}%`;

  elements.summaryAmortization.textContent =
    `${inputs.amortizationYears} years`;

  const hasExtras = extraPayments.length > 0;

  elements.extraSummary.hidden = !hasExtras;

  if (hasExtras) {
    elements.interestSaved.textContent =
      formatMoney(result.interestSaved);

    elements.timeSaved.textContent =
      `${Math.max(0, result.daysSaved)} days`;

    elements.extraTotal.textContent =
      formatMoney(result.totalExtraPayments);

    elements.baselinePayoff.textContent =
      formatDate(result.baseline.payoffDate);
  }

  lastCalculationWindow = {
    mode: "new",
    startDate: inputs.loanStartDate,
    asOfDate: null,
    payoffDate: result.payoffDate
  };
  renderExtraList();
  renderSchedule(result.schedule);
}

function updateMode() {
  currentMode = document.querySelector('input[name="mortgage-mode"]:checked').value;
  if (currentMode === "new" && (editingEntry?.kind === "history" || editingEntry?.kind === "rate")) {
    cancelEditing();
  }
  historyPanel.hidden = currentMode !== "existing";
  extraForm.closest(".extra-panel").hidden = false;
  form.querySelector(".section-heading h2").textContent =
    currentMode === "new" ? "Loan information" : "Original loan information";
  form.querySelector(".eyebrow").textContent =
    currentMode === "new" ? "MORTGAGE DETAILS" : "ORIGINAL MORTGAGE DETAILS";
  document.querySelector("#empty-state p").textContent = currentMode === "new"
    ? "Enter your mortgage details and calculate to see your payment breakdown and projected payoff."
    : "Enter the original mortgage details and record payments already made to see the remaining balance and projection.";
  calculate();
}

function renderHistoryList() {
  elements.historyList.replaceChildren();
  elements.historyCount.textContent = historyPayments.length;
  if (!historyPayments.length) {
    const empty = document.createElement("p");
    empty.className = "extra-empty";
    empty.textContent = "No historical payments entered.";
    elements.historyList.appendChild(empty);
    return;
  }
  for (const payment of [...historyPayments].sort((a, b) => a.date.localeCompare(b.date))) {
    const item = document.createElement("div");
    item.className = "extra-item";
    const details = document.createElement("div");
    details.className = "extra-item-details";
    const title = document.createElement("strong");
    title.textContent = `${formatMoney(payment.amount)} · ${payment.type === "scheduled" ? "Regular payment" : "Extra payment"}`;
    const description = document.createElement("span");
    description.textContent = `${formatDate(payment.date)}${payment.type === "extra" ? (payment.treatment === "principal-only" ? " · Principal only" : " · Interest first") : ""}`;
    details.append(title, description);
    const actions = document.createElement("div");
    actions.className = "entry-actions";
    const edit = makeActionButton("Edit", "edit-entry", () => {
      elements.historyDate.value = payment.date;
      elements.historyAmount.value = payment.amount;
      elements.historyType.value = payment.type;
      elements.historyTreatment.value = payment.treatment || "principal-only";
      elements.historyTreatmentField.hidden = payment.type !== "extra";
      setEditing("history", payment.id);
    });
    const remove = makeActionButton("Remove", "remove-extra", () => {
      if (editingEntry?.kind === "history" && editingEntry.id === payment.id) cancelEditing("history");
      const index = historyPayments.findIndex(entry => entry.id === payment.id);
      if (index !== -1) historyPayments.splice(index, 1);
      renderHistoryList();
      calculate();
      autosave();
    });
    actions.append(edit, remove);
    item.append(details, actions);
    elements.historyList.appendChild(item);
  }
}

function addHistoricalPayment(event) {
  event.preventDefault();
  clearError(historyForm);
  const amount = Number(elements.historyAmount.value);
  const date = elements.historyDate.value;
  const asOfDate = elements.asOfDate.value;
  const loanStartDate = elements.loanStart.value;
  if (!date || !asOfDate || !loanStartDate) {
    showError("Enter the mortgage start date, payment date, and calculation date.", historyForm);
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    showError("Enter a payment amount greater than zero.", historyForm);
    return;
  }
  if (date < loanStartDate || date > asOfDate) {
    showError("The payment date must be between the mortgage start date and the calculation date.", historyForm);
    return;
  }
  const payment = {
    id: `history-${nextHistoryId++}`,
    date,
    amount,
    type: elements.historyType.value
  };
  if (payment.type === "extra") payment.treatment = elements.historyTreatment.value;
  if (editingEntry?.kind === "history") {
    const index = historyPayments.findIndex(entry => entry.id === editingEntry.id);
    if (index !== -1) historyPayments[index] = { ...payment, id: editingEntry.id };
    cancelEditing("history");
  } else {
    historyPayments.push(payment);
    elements.historyAmount.value = "";
  }
  renderHistoryList();
  calculate();
}

function renderRateChanges() {
  elements.rateChangeList.replaceChildren();
  elements.rateChangeCount.textContent = rateChanges.length;
  if (!rateChanges.length) {
    const empty = document.createElement("p");
    empty.className = "extra-empty";
    empty.textContent = "No rate changes added. The original rate will be used throughout.";
    elements.rateChangeList.appendChild(empty);
    return;
  }
  for (const change of [...rateChanges].sort((a, b) => a.date.localeCompare(b.date))) {
    const item = document.createElement("div");
    item.className = "extra-item";
    const details = document.createElement("div");
    details.className = "extra-item-details";
    const title = document.createElement("strong");
    title.textContent = `${change.annualRatePercent}% annual interest`;
    const description = document.createElement("span");
    description.textContent = `${formatDate(change.date)} · ${change.date > elements.asOfDate.value ? "Future rate" : "Historical rate"}`;
    details.append(title, description);
    const actions = document.createElement("div");
    actions.className = "entry-actions";
    const edit = makeActionButton("Edit", "edit-entry", () => {
      elements.rateChangeDate.value = change.date;
      elements.rateChangeRate.value = change.annualRatePercent;
      setEditing("rate", change.id);
    });
    const remove = makeActionButton("Remove", "remove-extra", () => {
      if (editingEntry?.kind === "rate" && editingEntry.id === change.id) cancelEditing("rate");
      const index = rateChanges.findIndex(entry => entry.id === change.id);
      if (index !== -1) rateChanges.splice(index, 1);
      renderRateChanges();
      calculate();
      autosave();
    });
    actions.append(edit, remove);
    item.append(details, actions);
    elements.rateChangeList.appendChild(item);
  }
}

function addRateChange(event) {
  event.preventDefault();
  clearError(elements.rateChangeForm);
  const date = elements.rateChangeDate.value;
  const annualRatePercent = Number(elements.rateChangeRate.value);
  if (!date || date < elements.loanStart.value) {
    showError("The rate change date cannot be before the mortgage start date.", elements.rateChangeForm);
    return;
  }
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0) {
    showError("Enter a valid interest rate of zero or higher.", elements.rateChangeForm);
    return;
  }
  if (rateChanges.some(change => change.date === date && change.id !== editingEntry?.id)) {
    showError("There is already a rate change on that date. Choose a different date.", elements.rateChangeForm);
    return;
  }
  if (editingEntry?.kind === "rate") {
    const index = rateChanges.findIndex(entry => entry.id === editingEntry.id);
    if (index !== -1) rateChanges[index] = { id: editingEntry.id, date, annualRatePercent };
    cancelEditing("rate");
  } else {
    rateChanges.push({ id: `rate-${nextRateChangeId++}`, date, annualRatePercent });
    elements.rateChangeRate.value = "";
  }
  renderRateChanges();
  calculate();
}

function calculateExistingMortgage(inputs) {
  const asOfDate = elements.asOfDate.value;
  if (!asOfDate) throw new Error("Select the date you want to calculate the mortgage position as of.");
  if (asOfDate < inputs.loanStartDate) throw new Error("The calculation date cannot be before the mortgage start date.");

  const result = calculateMortgageProjection({
    principal: inputs.principal,
    annualRatePercent: inputs.annualRatePercent,
    loanStartDate: inputs.loanStartDate,
    firstPaymentDate: inputs.firstPaymentDate,
    frequency: inputs.frequency,
    amortizationYears: inputs.amortizationYears,
    asOfDate,
    assumeScheduledPayments: document.querySelector("#assume-paid").checked,
    historicalPayments: historyPayments,
    futureExtraPayments: extraPayments,
    rateChanges,
    compounding: inputs.compounding
  });

  const historicalRows = result.historicalPosition.history.map((payment, index, list) => {
    const previousBalance = index === 0
      ? inputs.principal
      : list[index - 1].closingBalance;
    return {
      ...payment,
      source: "historical",
      openingBalance: previousBalance,
      totalRemaining: payment.totalRemaining
    };
  });
  const futureRows = result.projection.schedule.map(payment => ({ ...payment, source: "projected" }));
  const schedule = [...historicalRows, ...futureRows];

  elements.emptyState.hidden = true;
  elements.results.hidden = false;
  elements.scheduleSection.hidden = false;
  elements.currentPosition.hidden = false;
  elements.renewalSummary.hidden = result.projection.paymentAdjustments.length === 0;
  elements.renewalSummaryList.replaceChildren();
  for (const adjustment of result.projection.paymentAdjustments) {
    const item = document.createElement("li");
    item.textContent = `${formatDate(adjustment.date)}: ${formatMoney(adjustment.previousPayment)} → ${formatMoney(adjustment.newPayment)} per payment (${adjustment.annualRatePercent}% rate)`;
    elements.renewalSummaryList.appendChild(item);
  }
  const immediateAdjustment = result.projection.paymentAdjustments.find(
    adjustment => adjustment.date === asOfDate
  );
  const displayedRegularPayment = immediateAdjustment
    ? immediateAdjustment.newPayment
    : result.regularPayment;
  elements.currentAccruedInterest.textContent = formatMoney(result.historicalPosition.accruedInterest);
  elements.currentTotalRemaining.textContent = formatMoney(result.historicalPosition.totalRemaining);
  elements.regularPayment.textContent = formatMoney(displayedRegularPayment);
  elements.frequencyLabel.textContent = `${inputs.frequency} · future scheduled payment`;
  elements.totalInterest.textContent = formatMoney(result.projection.totalInterest);
  elements.totalPayments.textContent = formatMoney(result.projection.totalPayments);
  elements.payoffDate.textContent = result.projection.payoffDate ? formatDate(result.projection.payoffDate) : "Not reached";
  const scheduledCount = result.projection.schedule.filter(row => row.regularPayment > 0).length;
  elements.paymentCount.textContent = scheduledCount.toLocaleString("en-CA");
  elements.summaryPrincipal.textContent = formatMoney(result.historicalPosition.balance);
  elements.summaryRate.textContent = rateChanges.length
    ? `${inputs.annualRatePercent}% starting rate · ${rateChanges.length} rate change(s) entered`
    : `${inputs.annualRatePercent}% throughout`;
  elements.summaryAmortization.textContent = `${inputs.amortizationYears} years original`; 

  elements.extraSummary.hidden = extraPayments.length === 0;
  if (extraPayments.length) {
    elements.interestSaved.textContent = formatMoney(result.futureInterestSaved);
    elements.timeSaved.textContent = result.futureDaysSaved === null ? "-" : `${Math.max(0, result.futureDaysSaved)} days`;
    elements.extraTotal.textContent = formatMoney(result.projection.totalExtraPayments);
    elements.baselinePayoff.textContent = result.baselineProjection.payoffDate ? formatDate(result.baselineProjection.payoffDate) : "-";
  }
  lastCalculationWindow = {
    mode: "existing",
    startDate: inputs.loanStartDate,
    asOfDate,
    payoffDate: result.projection.payoffDate
  };
  renderExtraList();
  renderSchedule(schedule);
  document.querySelector("#results .section-heading h2").textContent = "Existing mortgage projection";
  document.querySelector("#results .eyebrow").textContent = "CURRENT POSITION AND FUTURE PROJECTION";
  document.querySelector("#results .primary-result p").textContent = "Regular future payment";
  document.querySelector("#total-interest").previousElementSibling.textContent = "Future interest (projected)";
  document.querySelector("#total-payments").previousElementSibling.textContent = "Future payments (projected)";
  document.querySelector("#summary-principal").previousElementSibling.textContent = "Principal remaining";
  document.querySelector("#schedule-section h2").textContent = "Payment history and future schedule";
}

function validateMortgageFormInputs(inputs) {
  if (!Number.isFinite(inputs.principal) || inputs.principal <= 0) {
    throw new RangeError("Principal must be greater than zero.");
  }
  if (!Number.isFinite(inputs.annualRatePercent) || inputs.annualRatePercent < 0) {
    throw new RangeError("Annual interest rate must be non-negative.");
  }
  if (!Number.isInteger(inputs.amortizationYears) || inputs.amortizationYears < 1 || inputs.amortizationYears > 100) {
    throw new RangeError("Amortization years must be a whole number between 1 and 100.");
  }
  if (!isValidDateString(inputs.loanStartDate) || !isValidDateString(inputs.firstPaymentDate)) {
    throw new RangeError("Enter valid mortgage start and first payment dates.");
  }
  if (inputs.firstPaymentDate <= inputs.loanStartDate) {
    throw new RangeError("First payment date must be after the loan start date.");
  }
}

function hideStaleResults() {
  elements.emptyState.hidden = false;
  elements.results.hidden = true;
  elements.scheduleSection.hidden = true;
  elements.currentPosition.hidden = true;
  elements.renewalSummary.hidden = true;
}

function calculate() {
  clearError(form);
  clearError(historyForm);
  const inputs = getMortgageInputs();
  try {
    validateMortgageFormInputs(inputs);
  } catch (error) {
    hideStaleResults();
    showError(error.message, form);
    return;
  }
  try {
    if (currentMode === "existing") {
      calculateExistingMortgage(inputs);
    } else {
      const result = calculateAmortizationWithExtras({ ...inputs, extraPayments });
      elements.currentPosition.hidden = true;
      elements.renewalSummary.hidden = true;
      renderResults(result, inputs);
      document.querySelector("#results .section-heading h2").textContent = "Mortgage overview";
      document.querySelector("#results .eyebrow").textContent = "YOUR PROJECTION";
      document.querySelector("#total-interest").previousElementSibling.textContent = "Total interest";
      document.querySelector("#total-payments").previousElementSibling.textContent = "Total payments";
      document.querySelector("#summary-principal").previousElementSibling.textContent = "Original mortgage";
      document.querySelector("#results .primary-result p").textContent = "Regular payment";
      document.querySelector("#schedule-section h2").textContent = "Amortization schedule";
    }
  } catch (error) {
    hideStaleResults();
    showError(error.message, currentMode === "existing" ? historyForm : form);
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();

  if (!form.reportValidity()) {
    return;
  }

  calculate();
});

extraForm.addEventListener("submit", addExtraPayment);
historyForm.addEventListener("submit", addHistoricalPayment);
elements.rateChangeForm.addEventListener("submit", addRateChange);
elements.extraType.addEventListener("change", updateExtraFields);
elements.historyType.addEventListener("change", () => {
  elements.historyTreatmentField.hidden = elements.historyType.value !== "extra";
});
elements.asOfDate.addEventListener("change", () => {
  renderRateChanges();
  calculate();
});
document.querySelector("#assume-paid").addEventListener("change", calculate);
document.querySelectorAll('input[name="mortgage-mode"]').forEach(input => input.addEventListener("change", updateMode));

const saveButton = document.querySelector("#save-mortgage");
const openButton = document.querySelector("#open-mortgage");
const mortgageFileInput = document.querySelector("#mortgage-file-input");
const fileStatus = document.querySelector("#file-status");

function getSavedMortgageData() {
  return {
    format: "offline-mortgage-calculator",
    version: 1,
    savedAt: new Date().toISOString(),
    mode: currentMode,
    mortgage: { ...getMortgageInputs(), asOfDate: elements.asOfDate.value, assumePaid: document.querySelector("#assume-paid").checked },
    historicalPayments: historyPayments.map(({ id, date, amount, type, treatment }) => ({ id, date, amount, type, treatment })),
    rateChanges: rateChanges.map(({ id, date, annualRatePercent }) => ({ id, date, annualRatePercent })),
    extraPayments: extraPayments.map(payment => ({ ...payment }))
  };
}

function isValidDateString(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1 || month < 1 || month > 12) return false;
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isFinitePositiveNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isFiniteNonNegativeNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function validateSavedMortgageData(data) {
  if (!data || data.format !== "offline-mortgage-calculator" || data.version !== 1) {
    throw new Error("This is not a supported mortgage calculator file.");
  }
  if (!data.mortgage || !["new", "existing"].includes(data.mode)) {
    throw new Error("The saved file is missing mortgage details or mortgage type.");
  }
  const mortgage = data.mortgage;
  if (!isFinitePositiveNumber(mortgage.principal) ||
      !isFiniteNonNegativeNumber(mortgage.annualRatePercent) ||
      !Number.isInteger(mortgage.amortizationYears) || mortgage.amortizationYears < 1 || mortgage.amortizationYears > 100 ||
      !["weekly", "biweekly", "monthly"].includes(mortgage.frequency) ||
      !["semiannually", "monthly", "annually"].includes(mortgage.compounding) ||
      !isValidDateString(mortgage.loanStartDate) ||
      !isValidDateString(mortgage.firstPaymentDate) ||
      mortgage.firstPaymentDate <= mortgage.loanStartDate) {
    throw new Error("The saved mortgage details are invalid or incomplete.");
  }
  if (mortgage.asOfDate !== undefined && mortgage.asOfDate !== "") {
    if (!isValidDateString(mortgage.asOfDate)) {
      throw new Error("The saved calculation date is invalid.");
    }
    if (data.mode === "existing" && mortgage.asOfDate < mortgage.loanStartDate) {
      throw new Error("The saved calculation date cannot be before the mortgage start date.");
    }
  }
  for (const key of ["historicalPayments", "rateChanges", "extraPayments"]) {
    if (!Array.isArray(data[key])) throw new Error(`The saved file is missing its ${key} list.`);
  }
  const historyIds = new Set();
  for (const p of data.historicalPayments) {
    if (!p || typeof p !== "object" ||
        !isValidDateString(p.date) ||
        !isFinitePositiveNumber(p.amount) ||
        !["scheduled", "extra"].includes(p.type) ||
        (p.type === "scheduled" && p.treatment !== undefined) ||
        (p.type === "extra" && !["regular", "principal-only"].includes(p.treatment))) {
      throw new Error("One or more saved historical payments are invalid.");
    }
    if (p.id !== undefined) {
      if (typeof p.id !== "string" || !p.id.trim() || historyIds.has(p.id)) {
        throw new Error("One or more saved historical payment IDs are invalid or duplicated.");
      }
      historyIds.add(p.id);
    }
  }
  const rateIds = new Set();
  const rateDates = new Set();
  for (const r of data.rateChanges) {
    if (!r || typeof r !== "object" ||
        !isValidDateString(r.date) ||
        !isFiniteNonNegativeNumber(r.annualRatePercent) ||
        rateDates.has(r.date)) {
      throw new Error("One or more saved rate changes are invalid.");
    }
    rateDates.add(r.date);
    if (r.id !== undefined) {
      if (typeof r.id !== "string" || !r.id.trim() || rateIds.has(r.id)) {
        throw new Error("One or more saved rate change IDs are invalid or duplicated.");
      }
      rateIds.add(r.id);
    }
  }
  for (const p of data.extraPayments) {
    if (!p || typeof p !== "object" ||
        !isFinitePositiveNumber(p.amount) ||
        !["regular", "principal-only"].includes(p.treatment) ||
        !["one-time", "recurring"].includes(p.type) ||
        (p.type === "one-time" && !isValidDateString(p.date)) ||
        (p.type === "recurring" && (
          !isValidDateString(p.startDate) ||
          !["weekly", "biweekly", "monthly"].includes(p.frequency) ||
          (p.endDate !== undefined && p.endDate !== "" && (!isValidDateString(p.endDate) || p.endDate < p.startDate))
        ))) {
      throw new Error("One or more saved extra payments are invalid.");
    }
  }
}

saveButton.addEventListener("click", () => {
  try {
    const data = getSavedMortgageData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mortgage-${data.mortgage.loanStartDate || getLocalDateString(new Date())}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    fileStatus.textContent = "Mortgage file saved to your computer's downloads. Keep it somewhere you can find it.";
  } catch (error) {
    fileStatus.textContent = `Could not save file: ${error.message}`;
  }
});

openButton.addEventListener("click", () => mortgageFileInput.click());
mortgageFileInput.addEventListener("change", async () => {
  const file = mortgageFileInput.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    validateSavedMortgageData(data);
    applyData(data);
    autosave();
    fileStatus.textContent = `Opened ${file.name}. Your mortgage details and saved entries have been restored.`;
  } catch (error) {
    fileStatus.textContent = `Could not open file: ${error.message}`;
  } finally {
    mortgageFileInput.value = "";
  }
});

function printReport(section) {
  document.body.dataset.printSection = section;
  window.print();
  delete document.body.dataset.printSection;
}
elements.printSummary.addEventListener("click", () => printReport("summary"));
elements.printFull.addEventListener("click", () => printReport("full"));
elements.printSchedule.addEventListener("click", () => printReport("schedule"));

initializeDates();
elements.asOfDate.value = getLocalDateString(new Date());
elements.historyDate.value = elements.asOfDate.value;
elements.rateChangeDate.value = elements.asOfDate.value;

function nextNumber(entries) {
  return Math.max(0, ...entries.map(entry => Number(String(entry.id).match(/\d+$/)?.[0] ?? 0))) + 1;
}

function applyData(data) {
    cancelEditing();
    elements.principal.value = data.mortgage.principal;
    elements.rate.value = data.mortgage.annualRatePercent;
    elements.amortization.value = data.mortgage.amortizationYears;
    elements.frequency.value = data.mortgage.frequency;
    elements.compounding.value = data.mortgage.compounding;
    elements.loanStart.value = data.mortgage.loanStartDate;
    elements.firstPayment.value = data.mortgage.firstPaymentDate;
    document.querySelector("#assume-paid").checked = data.mortgage.assumePaid !== false;
    elements.asOfDate.value = data.mortgage.asOfDate || getLocalDateString(new Date());
    historyPayments.splice(0, historyPayments.length, ...data.historicalPayments.map((p, i) => ({ ...p, id: p.id ?? `history-${i + 1}` })));
    rateChanges.splice(0, rateChanges.length, ...data.rateChanges.map((r, i) => ({ ...r, id: r.id ?? `rate-${i + 1}` })));
    extraPayments = data.extraPayments.map((p, i) => ({ ...p, id: p.id ?? i + 1 }));
    nextHistoryId = nextNumber(historyPayments);
    nextRateChangeId = nextNumber(rateChanges);
    nextExtraId = nextNumber(extraPayments);
    document.querySelector(`input[name="mortgage-mode"][value="${data.mode}"]`).checked = true;
    updateExtraFields();
    renderExtraList();
    renderHistoryList();
    renderRateChanges();
    updateMode();
}

// Remember the current mortgage on this device.
const AUTOSAVE_KEY = "mortgage-autosave";
let autosaveOn = true;

function autosave() {
  if (!autosaveOn) return;
  try {
    const data = getSavedMortgageData();
    validateSavedMortgageData(data);
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data));
  } catch {
    // Incomplete entry: keep the last good copy.
  }
}

let restored = false;
try {
  const saved = localStorage.getItem(AUTOSAVE_KEY);
  if (saved) {
    const data = JSON.parse(saved);
    validateSavedMortgageData(data);
    applyData(data);
    restored = true;
  }
} catch {
  autosaveOn = false; // never overwrite data that could not be read
  fileStatus.textContent = "Your last mortgage could not be loaded. It has not been erased.";
}

if (!restored) {
  updateExtraFields();
  renderExtraList();
  renderHistoryList();
  renderRateChanges();
  updateMode();
}

for (const type of ["input", "change", "submit"]) {
  document.addEventListener(type, () => setTimeout(autosave));
}

// Install help and offline support.
if (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone) {
  document.querySelector("#install-help").hidden = true;
}
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("./sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => { document.querySelector("#offline-status").textContent = "✓ Ready to use without internet"; })
    .catch(() => { document.querySelector("#offline-status").textContent = "Offline setup failed. Reopen with internet."; });
}
