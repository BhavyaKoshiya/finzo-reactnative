import { calculateEmiBreakdown } from './loanBalanceUtils';
import { getRateForPayment } from './loanRateHistory';
import { toLocalDateKey, toLocalDateString } from './loanDateUtils';
import { PAYMENT_TYPES, BALANCE_SOURCES } from '../constants/loanPaymentConstants';
import { roundCurrency } from '../../../calculations/core/rounding';

/**
 * Deterministically sorts loan payments chronologically.
 * Primary: paymentDate (ascending)
 * Secondary: createdAt (ascending)
 * Tertiary: id (ascending)
 * @param {Array} payments
 * @returns {Array} Sorted payment records
 */
export const sortPaymentsChronologically = (payments = []) => {
  if (!Array.isArray(payments)) return [];

  return [...payments].sort((a, b) => {
    const dateA = new Date(a.paymentDate || 0).getTime();
    const dateB = new Date(b.paymentDate || 0).getTime();
    if (dateA !== dateB) return dateA - dateB;

    const createdA = new Date(a.createdAt || 0).getTime();
    const createdB = new Date(b.createdAt || 0).getTime();
    if (createdA !== createdB) return createdA - createdB;

    return String(a.id || '').localeCompare(String(b.id || ''));
  });
};

const hasValue = (value) => value !== null && value !== undefined && value !== '' && !isNaN(Number(value));

const toTime = (value) => {
  const time = value ? new Date(value).getTime() : NaN;
  return isNaN(time) ? null : time;
};

const getLoanPayments = (loan, payments) => (
  Array.isArray(payments) ? payments.filter((p) => p && p.loanId === loan.id) : []
);

const hasBankClosingBalance = (payment) => (
  payment.balanceSource === BALANCE_SOURCES.BANK_CONFIRMED && hasValue(payment.actualClosingBalance)
);

/**
 * When the user last typed in the balance shown by the bank. Those updates store a full
 * timestamp; a date without a time is just the loan's start date.
 */
const getManualConfirmation = (loan) => {
  const confirmedAt = loan.lastBalanceConfirmationDate;
  if (typeof confirmedAt !== 'string' || !confirmedAt.includes('T')) return null;
  const time = toTime(confirmedAt);
  return time === null ? null : { time, dateKey: toLocalDateKey(confirmedAt) };
};

/**
 * Whether a payment still has to be taken off the ledger's starting balance. Payments made
 * before the bank balance was confirmed are already part of that balance.
 */
export const isPaymentAfterConfirmation = (payment, confirmation) => {
  if (!confirmation) return true;
  const paidOn = toLocalDateKey(payment.paymentDate);
  if (!paidOn) return true;
  if (paidOn !== confirmation.dateKey) return paidOn > confirmation.dateKey;
  const recordedAt = toTime(payment.createdAt);
  return recordedAt === null || recordedAt > confirmation.time;
};

/**
 * Balance the ledger starts from: the last balance the user confirmed by hand, or the balance
 * entered with the loan.
 * @param {Object} params
 * @param {Object} params.loan
 * @param {Array} [params.payments=[]]
 * @returns {{ balance: number, date: string|null, confirmation: Object|null }}
 */
export const resolveLedgerStart = ({ loan, payments = [] } = {}) => {
  if (!loan) return { balance: 0, date: null, confirmation: null };

  const confirmation = getManualConfirmation(loan);
  const confirmedBalance = hasValue(loan.userConfirmedBalance) ? Number(loan.userConfirmedBalance) : null;
  const date = loan.lastBalanceConfirmationDate || loan.loanStartDate || null;

  const loanPayments = sortPaymentsChronologically(getLoanPayments(loan, payments));

  // Versions up to 1.2.2 replaced the starting balance with a payment's bank closing balance
  const wasOverwritten = confirmedBalance !== null && !confirmation && date !== loan.loanStartDate
    && loanPayments.some((p) => hasBankClosingBalance(p)
      && Number(p.actualClosingBalance) === confirmedBalance
      && toLocalDateKey(p.paymentDate) === toLocalDateKey(date));

  if (confirmedBalance !== null && !wasOverwritten) {
    return { balance: Math.max(0, confirmedBalance), date, confirmation };
  }

  const firstRecorded = [...loanPayments].sort((a, b) => (toTime(a.createdAt) || 0) - (toTime(b.createdAt) || 0))[0];
  const openingBalances = [loanPayments[0], firstRecorded]
    .filter((p) => p && hasValue(p.outstandingBefore))
    .map((p) => Number(p.outstandingBefore));
  const original = Number(loan.originalPrincipal) || 0;
  const current = Number(loan.currentOutstandingPrincipal) || 0;
  const fallback = wasOverwritten ? (original || current) : (current || original);

  return {
    balance: openingBalances.length > 0 ? Math.max(...openingBalances) : fallback,
    date: wasOverwritten ? (loan.loanStartDate || null) : date,
    confirmation,
  };
};

/**
 * Identifies the latest trusted balance of a loan: the last manual confirmation or the last
 * payment with a bank closing balance, whichever is newer.
 * @param {Object} params
 * @param {Object} params.loan
 * @param {Array} params.payments - Initial/unfiltered or remaining payments
 * @returns {{ startingBalance: number, anchorSource: string, anchorPaymentId: string|null, lastConfirmedDate: string|null }}
 */
export const getPaymentBalanceAnchor = ({ loan, payments = [] } = {}) => {
  if (!loan) {
    return { startingBalance: 0, anchorSource: BALANCE_SOURCES.ESTIMATED, anchorPaymentId: null, lastConfirmedDate: null };
  }

  const start = resolveLedgerStart({ loan, payments });
  const bankConfirmedPayment = sortPaymentsChronologically(getLoanPayments(loan, payments))
    .reverse()
    .find((p) => hasBankClosingBalance(p) && isPaymentAfterConfirmation(p, start.confirmation));

  if (bankConfirmedPayment) {
    return {
      startingBalance: Number(bankConfirmedPayment.actualClosingBalance),
      anchorSource: BALANCE_SOURCES.BANK_CONFIRMED,
      anchorPaymentId: bankConfirmedPayment.id,
      lastConfirmedDate: bankConfirmedPayment.paymentDate || bankConfirmedPayment.createdAt,
    };
  }

  return {
    startingBalance: start.balance,
    anchorSource: loan.balanceSource || BALANCE_SOURCES.BANK_CONFIRMED,
    anchorPaymentId: null,
    lastConfirmedDate: start.date,
  };
};

/**
 * Splits a payment into principal and interest. Figures the user copied from the bank win over
 * LoanPilot's estimate; when only one of the two is given the other is the rest of the amount.
 */
const splitPayment = ({ payment, openingBalance, annualInterestRate }) => {
  const amount = Number(payment.amount || payment.paymentAmount) || 0;
  const estimate = calculateEmiBreakdown({
    currentOutstanding: openingBalance,
    annualInterestRate,
    amount,
    paymentType: payment.paymentType,
    brokenPeriodInterest: payment.brokenPeriodInterest,
  });

  const bankPrincipal = [payment.actualPrincipal, payment.userPrincipal].find(hasValue);
  const hasBankInterest = hasValue(payment.actualInterest);

  let principal = estimate.principalPaid;
  let interest = estimate.interestPaid;
  if (bankPrincipal !== undefined) {
    principal = Number(bankPrincipal);
    interest = hasBankInterest ? Number(payment.actualInterest) : amount - principal;
  } else if (hasBankInterest) {
    interest = Number(payment.actualInterest);
    principal = amount - interest;
  }

  principal = roundCurrency(Math.min(openingBalance, Math.max(0, principal)));
  return {
    estimate,
    principal,
    interest: roundCurrency(Math.max(0, interest)),
    closingBalance: roundCurrency(Math.max(0, openingBalance - principal)),
  };
};

/**
 * Replays loan payments chronologically and recalculates closing balance and payment snapshots.
 * @param {Object} params
 * @param {Object} params.loan - Target loan profile
 * @param {Array} params.payments - Array of remaining payment records for this loan
 * @param {Array} [params.rateRevisions=[]] - The loan's logged rate changes
 * @param {Object|null} [params.ledgerStart=null] - Start resolved before payments were removed or edited
 * @returns {{ finalEstimatedBalance: number, updatedPayments: Array, effectiveBalanceSource: string }}
 */
export const recalculateLoanBalanceFromPayments = ({
  loan,
  payments = [],
  rateRevisions = [],
  ledgerStart = null,
} = {}) => {
  if (!loan) {
    return { finalEstimatedBalance: 0, updatedPayments: [], effectiveBalanceSource: BALANCE_SOURCES.ESTIMATED };
  }

  const start = ledgerStart || resolveLedgerStart({ loan, payments });
  let runningBalance = start.balance;
  let latestSource = BALANCE_SOURCES.BANK_CONFIRMED;

  const updatedPayments = sortPaymentsChronologically(getLoanPayments(loan, payments)).map((p) => {
    if (!isPaymentAfterConfirmation(p, start.confirmation)) {
      const recordedAt = toTime(p.createdAt);
      const isBackdated = recordedAt !== null && recordedAt > start.confirmation.time;
      // History from before the confirmation keeps its figures. A payment added afterwards
      // changed nothing, so it has no balances of its own.
      return isBackdated
        ? { ...p, outstandingBefore: null, openingBalance: null, outstandingAfter: null, estimatedClosingBalance: null }
        : { ...p };
    }

    const openingBalance = runningBalance;
    const annualRate = getRateForPayment({ loan, rateRevisions, payment: p });
    const split = splitPayment({ payment: p, openingBalance, annualInterestRate: annualRate });

    const isActual = hasBankClosingBalance(p);
    const closingBalance = isActual ? Math.max(0, Number(p.actualClosingBalance)) : split.closingBalance;

    runningBalance = closingBalance;
    latestSource = isActual ? BALANCE_SOURCES.BANK_CONFIRMED : BALANCE_SOURCES.ESTIMATED;

    return {
      ...p,
      outstandingBefore: openingBalance,
      openingBalance,
      principalAmount: split.principal,
      estimatedPrincipal: split.estimate.principalPaid,
      interestAmount: split.interest,
      estimatedInterest: split.estimate.interestPaid,
      outstandingAfter: closingBalance,
      estimatedClosingBalance: closingBalance,
      calculationSnapshot: {
        ...p.calculationSnapshot,
        annualRate,
        interestMethod: p.calculationSnapshot?.interestMethod || 'monthly_reducing',
        openingBalance,
        estimatedInterest: split.estimate.interestPaid,
        estimatedPrincipal: split.estimate.principalPaid,
        estimatedClosingBalance: closingBalance,
      },
      updatedAt: new Date().toISOString(),
    };
  });

  return {
    finalEstimatedBalance: Math.max(0, runningBalance),
    updatedPayments,
    effectiveBalanceSource: latestSource,
  };
};

/**
 * Single source of truth helper selector for determining a loan's current balance and status.
 * @param {Object} loan Profile object
 * @param {Array} payments Payments array for this loan
 * @returns {{ currentBalance: number, balanceSource: string, isBankConfirmed: boolean, lastConfirmedDate: string|null, ledgerVersion: number }}
 */
export const getCurrentLoanBalance = (loan, payments = []) => {
  if (!loan) {
    return {
      currentBalance: 0,
      balanceSource: BALANCE_SOURCES.ESTIMATED,
      isBankConfirmed: false,
      lastConfirmedDate: null,
      ledgerVersion: 1,
    };
  }

  const anchor = getPaymentBalanceAnchor({ loan, payments });
  const isBankConfirmed = loan.balanceSource === BALANCE_SOURCES.BANK_CONFIRMED || anchor.anchorSource === BALANCE_SOURCES.BANK_CONFIRMED;
  const currentBalance = Math.max(0, Number(loan.currentOutstandingPrincipal) || 0);

  return {
    currentBalance,
    balanceSource: loan.balanceSource || BALANCE_SOURCES.ESTIMATED,
    isBankConfirmed,
    lastConfirmedDate: anchor.lastConfirmedDate,
    ledgerVersion: Number(loan.ledgerVersion) || 1,
  };
};

/**
 * Generates a live payment calculation preview for UI forms before saving. It runs the same
 * replay as saving, so the preview and the saved figures match.
 * @param {Object} params
 * @param {Object} params.loan
 * @param {Array} params.payments
 * @param {Array} [params.rateRevisions]
 * @param {string} params.paymentType
 * @param {number|string} params.amount
 * @param {string} [params.paymentDate]
 * @param {number|string} [params.userPrincipal] - Principal shown by the bank
 * @param {number|string} [params.actualInterest] - Interest shown by the bank
 * @param {number|string} [params.brokenPeriodInterest]
 * @param {Object|null} [params.existingPayment] - The saved record when editing
 * @returns {Object} Preview object
 */
export const createPaymentPreview = ({
  loan,
  payments = [],
  rateRevisions = [],
  paymentType = PAYMENT_TYPES.REGULAR_EMI,
  amount = 0,
  paymentDate = toLocalDateString(),
  userPrincipal = '',
  actualInterest = '',
  brokenPeriodInterest = null,
  existingPayment = null,
}) => {
  const balanceState = getCurrentLoanBalance(loan, payments);
  const numAmount = Number(amount) || 0;

  const draft = {
    id: existingPayment?.id || 'payment_preview',
    loanId: loan?.id,
    amount: numAmount,
    paymentType,
    paymentDate,
    actualPrincipal: userPrincipal,
    actualInterest,
    brokenPeriodInterest,
    calculationSnapshot: existingPayment?.calculationSnapshot || null,
    createdAt: existingPayment?.createdAt || new Date().toISOString(),
  };

  const ledgerStart = resolveLedgerStart({ loan, payments });
  const isAlreadyReflected = !isPaymentAfterConfirmation(draft, ledgerStart.confirmation);

  let openingBalance;
  let split;
  let closingBalance;
  let annualRate;

  if (isAlreadyReflected) {
    // The confirmed bank balance already includes this payment, so the balance does not move
    openingBalance = balanceState.currentBalance;
    closingBalance = balanceState.currentBalance;
    annualRate = getRateForPayment({ loan, rateRevisions, payment: draft });
    split = splitPayment({
      payment: draft,
      openingBalance: hasValue(existingPayment?.outstandingBefore) ? Number(existingPayment.outstandingBefore) : openingBalance,
      annualInterestRate: annualRate,
    });
  } else {
    const otherPayments = getLoanPayments(loan || {}, payments).filter((p) => p.id !== draft.id);
    const replay = recalculateLoanBalanceFromPayments({
      loan,
      payments: [...otherPayments, draft],
      rateRevisions,
      ledgerStart,
    });
    const result = replay.updatedPayments.find((p) => p.id === draft.id);
    openingBalance = result?.outstandingBefore ?? balanceState.currentBalance;
    closingBalance = result?.outstandingAfter ?? balanceState.currentBalance;
    annualRate = result?.calculationSnapshot?.annualRate ?? 0;
    split = { principal: result?.principalAmount ?? 0, interest: result?.interestAmount ?? 0 };
  }

  return {
    openingBalance,
    paymentAmount: numAmount,
    annualRate,
    estimatedInterest: split.interest,
    estimatedPrincipal: split.principal,
    estimatedClosingBalance: closingBalance,
    balanceSource: balanceState.balanceSource,
    isBankConfirmed: balanceState.isBankConfirmed,
    isOverpayment: openingBalance > 0 && numAmount > openingBalance,
    isAlreadyReflected,
  };
};

/**
 * Calculates numerical differences between LoanPilot estimates and actual bank-confirmed values.
 * @param {Object} estimated { interest, principal, closing }
 * @param {Object} actual { interest, principal, closing }
 * @returns {Object} Differences object
 */
export const calculatePaymentDifference = (estimated = {}, actual = {}) => {
  const estInt = Number(estimated.interest || estimated.estimatedInterest) || 0;
  const actInt = actual.actualInterest !== null && actual.actualInterest !== undefined ? Number(actual.actualInterest) : null;

  const estPrin = Number(estimated.principal || estimated.estimatedPrincipal) || 0;
  const actPrin = actual.actualPrincipal !== null && actual.actualPrincipal !== undefined ? Number(actual.actualPrincipal) : null;

  const estClose = Number(estimated.closing || estimated.estimatedClosingBalance) || 0;
  const actClose = actual.actualClosingBalance !== null && actual.actualClosingBalance !== undefined ? Number(actual.actualClosingBalance) : null;

  return {
    interestDiff: actInt !== null ? actInt - estInt : 0,
    principalDiff: actPrin !== null ? actPrin - estPrin : 0,
    closingDiff: actClose !== null ? actClose - estClose : 0,
    hasActualValues: actInt !== null || actPrin !== null || actClose !== null,
  };
};

/**
 * Validates payment form user input.
 * @param {Object} params
 * @returns {{ valid: boolean, errors: Object, warnings: Object }}
 */
export const validatePaymentInput = ({ amount = 0, currentBalance = 0, paymentType = PAYMENT_TYPES.REGULAR_EMI } = {}) => {
  const errors = {};
  const warnings = {};

  const numAmount = Number(amount);
  if (isNaN(numAmount) || numAmount <= 0) {
    errors.amount = 'Please enter a valid payment amount greater than zero.';
  }

  if (numAmount > 1000000000) {
    errors.amount = 'Amount exceeds maximum limit.';
  }

  if (currentBalance > 0 && numAmount > currentBalance) {
    warnings.amount = 'Payment exceeds LoanPilot\'s estimated outstanding balance.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    warnings,
  };
};
