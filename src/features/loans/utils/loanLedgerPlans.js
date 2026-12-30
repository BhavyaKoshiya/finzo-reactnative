import { roundCurrency } from '../../../calculations/core/rounding';
import { PAYMENT_TYPES, PREPAYMENT_STRATEGIES } from '../constants/loanPaymentConstants';
import { RATE_ADJUSTMENT_STRATEGIES } from '../types/rateRevisionTypes';
import { recalculateLoanBalanceFromPayments, resolveLedgerStart } from './paymentBalanceUtils';
import { applyPrepaymentStrategy } from './applyPrepaymentStrategy';
import { applyRateRevision } from './applyRateRevision';
import { getRevisionInEffect, sortRevisionsByEffectiveDate } from './loanRateHistory';

/**
 * What the user should be told about the loan's EMI after a change:
 * - ESTIMATED: the EMI was worked out again because the old one was not on record
 * - CHECK: the EMI could not be worked out and was left as it is
 */
export const TERMS_NOTICES = {
  ESTIMATED: 'estimated',
  CHECK: 'check',
};

const STRATEGY_FIELDS = [
  'amount',
  'paymentDate',
  'paymentType',
  'prepaymentStrategy',
  'exactNewEmi',
  'exactNewTenureMonths',
  'brokenPeriodInterest',
  'actualClosingBalance',
  'actualPrincipal',
  'actualInterest',
];

const isSameNumber = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.01;

const toTime = (value) => {
  const time = value ? new Date(value).getTime() : NaN;
  return isNaN(time) ? 0 : time;
};

const pickTerms = (loan) => ({
  annualInterestRate: Number(loan.annualInterestRate) || 0,
  emiAmount: Number(loan.emiAmount) || 0,
  remainingTenure: loan.remainingTenure || null,
});

const hasSameRateAndEmi = (a, b) => (
  isSameNumber(a.annualInterestRate, b.annualInterestRate) && isSameNumber(a.emiAmount, b.emiAmount)
);

const hasStrategy = (payment) => (
  Boolean(payment) && payment.paymentType === PAYMENT_TYPES.PREPAYMENT && Boolean(payment.prepaymentStrategy)
);

const toMonths = (value) => ({ value: Math.round(Number(value) || 0), unit: 'months' });

const toRevisionEvent = (revision) => ({
  kind: 'revision',
  id: revision.id,
  at: toTime(revision.createdAt),
  record: revision,
  touchesTenure: revision.adjustmentStrategy === RATE_ADJUSTMENT_STRATEGIES.ADJUST_TENURE,
  before: {
    annualInterestRate: Number(revision.previousRate) || 0,
    emiAmount: Number(revision.previousEmi) || 0,
    remainingTenure: toMonths(revision.previousRemainingTenureMonths),
  },
  after: {
    annualInterestRate: Number(revision.newRate) || 0,
    emiAmount: Number(revision.appliedNewEmi) || 0,
    remainingTenure: toMonths(revision.appliedNewTenureMonths),
  },
});

const toPaymentEvent = (payment) => ({
  kind: 'payment',
  id: payment.id,
  at: toTime(payment.loanTerms?.recordedAt || payment.createdAt),
  record: payment,
  touchesTenure: payment.prepaymentStrategy === PREPAYMENT_STRATEGIES.REDUCE_TENURE,
  before: payment.loanTerms?.before,
  after: payment.loanTerms?.after,
});

/** Everything on record that changed the loan's rate, EMI or tenure, in the order it was logged. */
const buildTermEvents = (loan, payments, rateRevisions) => [
  ...payments.filter((p) => p.loanTerms?.before && p.loanTerms?.after).map(toPaymentEvent),
  ...rateRevisions.filter((r) => r.loanId === loan.id).map(toRevisionEvent),
].sort((a, b) => a.at - b.at);

const applyPaymentEvent = (terms, payment) => {
  const opening = payment.outstandingBefore;
  const closing = payment.outstandingAfter;
  const updates = opening === null || opening === undefined || closing === null || closing === undefined
    ? {}
    : applyPrepaymentStrategy({
      loan: { ...terms, currentOutstandingPrincipal: opening },
      newBalance: closing,
      strategy: payment.prepaymentStrategy,
      exactNewEmi: payment.exactNewEmi,
      exactNewTenureMonths: payment.exactNewTenureMonths,
    });
  const after = { ...terms, ...updates };
  return {
    after,
    patch: { loanTerms: { recordedAt: payment.loanTerms?.recordedAt || new Date().toISOString(), before: terms, after } },
  };
};

const applyRevisionEvent = (terms, revision) => {
  const result = applyRateRevision({
    loan: { ...terms, currentOutstandingPrincipal: revision.outstandingAtRevision },
    newRate: revision.newRate,
    strategy: revision.adjustmentStrategy,
    exactNewEmi: revision.exactNewEmi,
    exactNewTenureMonths: revision.exactNewTenureMonths,
    currentBalance: revision.outstandingAtRevision,
  });
  if (!result.isValid) {
    const after = { ...terms, annualInterestRate: Number(revision.newRate) || terms.annualInterestRate };
    return {
      after,
      patch: { previousRate: terms.annualInterestRate, previousEmi: terms.emiAmount, appliedNewEmi: terms.emiAmount },
    };
  }
  return {
    after: { ...terms, ...result.profileUpdates },
    patch: {
      previousRate: terms.annualInterestRate,
      previousEmi: terms.emiAmount,
      calculatedNewEmi: result.calculatedNewEmi,
      calculatedNewTenureMonths: result.calculatedNewTenureMonths,
      appliedNewEmi: result.appliedNewEmi,
      appliedNewTenureMonths: result.appliedNewTenureMonths,
    },
  };
};

/**
 * Undoes one change of the loan's terms and applies the changes logged after it again.
 * Returns null when the EMI or rate was also edited by hand in between, because then the
 * records no longer explain the loan's current EMI.
 */
const rebuildTerms = ({ loan, events, changedId, replacement, payments, rateRevisions }) => {
  const index = events.findIndex((e) => e.id === changedId);
  if (index === -1) return null;

  const chain = events.slice(index);
  const isUnbroken = chain.every((event, i) => hasSameRateAndEmi(event.after, chain[i + 1]?.before || pickTerms(loan)));
  if (!isUnbroken) return null;

  let terms = {
    ...chain[0].before,
    remainingTenure: chain[0].touchesTenure ? chain[0].before.remainingTenure : (loan.remainingTenure || null),
  };
  const paymentPatches = {};
  const revisionPatches = {};

  const steps = replacement ? [{ ...chain[0], record: replacement }, ...chain.slice(1)] : chain.slice(1);
  steps.forEach(({ kind, id }) => {
    if (kind === 'payment') {
      const { after, patch } = applyPaymentEvent(terms, payments.find((p) => p.id === id));
      paymentPatches[id] = patch;
      terms = after;
    } else {
      const { after, patch } = applyRevisionEvent(terms, rateRevisions.find((r) => r.id === id));
      revisionPatches[id] = patch;
      terms = after;
    }
  });

  return { terms, paymentPatches, revisionPatches };
};

const patchRecords = (records, patches = {}) => (
  records.map((record) => (patches[record.id] ? { ...record, ...patches[record.id] } : record))
);

const getTermUpdates = (loan, terms) => {
  const updates = {};
  if (!isSameNumber(terms.annualInterestRate, loan.annualInterestRate)) updates.annualInterestRate = terms.annualInterestRate;
  if (!isSameNumber(terms.emiAmount, loan.emiAmount)) updates.emiAmount = terms.emiAmount;
  if (terms.remainingTenure && JSON.stringify(terms.remainingTenure) !== JSON.stringify(loan.remainingTenure)) {
    updates.remainingTenure = terms.remainingTenure;
  }
  return updates;
};

const getBalanceUpdates = (ledgerStart, replay) => ({
  currentOutstandingPrincipal: replay.finalEstimatedBalance,
  userConfirmedBalance: ledgerStart.balance,
  lastBalanceConfirmationDate: ledgerStart.date,
  balanceSource: replay.effectiveBalanceSource,
});

const getLoanRecords = (records, loan) => (
  Array.isArray(records) ? records.filter((r) => r && r.loanId === loan.id) : []
);

/** Applies a newly chosen prepayment strategy on top of the loan's current terms. */
const applyNewStrategy = ({ loan, saved, newBalance }) => {
  const isReflected = saved.outstandingBefore === null || saved.outstandingBefore === undefined;
  if (isReflected && !saved.exactNewEmi && !saved.exactNewTenureMonths) return null;

  const updates = applyPrepaymentStrategy({
    loan,
    newBalance,
    strategy: saved.prepaymentStrategy,
    exactNewEmi: saved.exactNewEmi,
    exactNewTenureMonths: saved.exactNewTenureMonths,
  });
  if (Object.keys(updates).length === 0) return null;

  const before = pickTerms(loan);
  return { updates, loanTerms: { recordedAt: new Date().toISOString(), before, after: { ...before, ...updates } } };
};

/**
 * Works out everything that changes when a payment is added or edited.
 * @param {Object} params
 * @param {Object} params.loan
 * @param {Array} params.payments - The loan's payments before the change
 * @param {Array} [params.rateRevisions]
 * @param {Object} params.payment - The new or edited payment
 * @returns {{ payment: Object, payments: Array, revisions: Array, loanUpdates: Object, newBalance: number, termUpdates: Object, termsNotice: string|null }}
 */
export const planPaymentSave = ({ loan, payments = [], rateRevisions = [], payment }) => {
  const loanPayments = getLoanRecords(payments, loan);
  const revisions = getLoanRecords(rateRevisions, loan);
  const previous = loanPayments.find((p) => p.id === payment.id) || null;
  const nextPayments = previous
    ? loanPayments.map((p) => (p.id === payment.id ? { ...payment, loanTerms: previous.loanTerms || null } : p))
    : [...loanPayments, payment];

  const ledgerStart = resolveLedgerStart({ loan, payments: loanPayments });
  const replay = recalculateLoanBalanceFromPayments({ loan, payments: nextPayments, rateRevisions: revisions, ledgerStart });
  const newBalance = replay.finalEstimatedBalance;
  let savedPayments = replay.updatedPayments;
  let savedRevisions = revisions;
  const saved = savedPayments.find((p) => p.id === payment.id);

  let termUpdates = {};
  let termsNotice = null;

  const isStrategyChange = !previous
    || STRATEGY_FIELDS.some((field) => String(previous[field] ?? '') !== String(payment[field] ?? ''));

  if (isStrategyChange && previous?.loanTerms) {
    const rebuilt = rebuildTerms({
      loan,
      events: buildTermEvents(loan, loanPayments, revisions),
      changedId: payment.id,
      replacement: hasStrategy(saved) ? saved : null,
      payments: savedPayments,
      rateRevisions: revisions,
    });
    if (rebuilt) {
      termUpdates = getTermUpdates(loan, rebuilt.terms);
      savedPayments = patchRecords(savedPayments, rebuilt.paymentPatches);
      savedRevisions = patchRecords(revisions, rebuilt.revisionPatches);
      if (!hasStrategy(saved)) savedPayments = patchRecords(savedPayments, { [payment.id]: { loanTerms: null } });
    } else {
      termsNotice = TERMS_NOTICES.CHECK;
    }
  } else if (isStrategyChange && hasStrategy(saved)) {
    const applied = applyNewStrategy({ loan, saved, newBalance });
    if (applied) {
      termUpdates = applied.updates;
      savedPayments = patchRecords(savedPayments, { [payment.id]: { loanTerms: applied.loanTerms } });
    }
    if (hasStrategy(previous) && previous.prepaymentStrategy !== saved.prepaymentStrategy) {
      termsNotice = TERMS_NOTICES.CHECK;
    }
  } else if (isStrategyChange && hasStrategy(previous) && previous.prepaymentStrategy === PREPAYMENT_STRATEGIES.REDUCE_EMI) {
    termsNotice = TERMS_NOTICES.CHECK;
  }

  return {
    payment: savedPayments.find((p) => p.id === payment.id),
    payments: savedPayments,
    revisions: savedRevisions,
    newBalance,
    termUpdates,
    termsNotice,
    loanUpdates: { ...getBalanceUpdates(ledgerStart, replay), ...termUpdates },
  };
};

/**
 * Works out everything that changes when a payment is deleted, including the EMI or tenure a
 * prepayment had set.
 * @param {Object} params
 * @param {Object} params.loan
 * @param {Array} params.payments - The loan's payments, including the one being deleted
 * @param {Array} [params.rateRevisions]
 * @param {string} params.paymentId
 * @returns {{ payments: Array, revisions: Array, loanUpdates: Object, newBalance: number, termUpdates: Object, termsNotice: string|null }}
 */
export const planPaymentDelete = ({ loan, payments = [], rateRevisions = [], paymentId }) => {
  const loanPayments = getLoanRecords(payments, loan);
  const revisions = getLoanRecords(rateRevisions, loan);
  const removed = loanPayments.find((p) => p.id === paymentId) || null;

  const ledgerStart = resolveLedgerStart({ loan, payments: loanPayments });
  const replay = recalculateLoanBalanceFromPayments({
    loan,
    payments: loanPayments.filter((p) => p.id !== paymentId),
    rateRevisions: revisions,
    ledgerStart,
  });
  const newBalance = replay.finalEstimatedBalance;
  let savedPayments = replay.updatedPayments;
  let savedRevisions = revisions;
  let termUpdates = {};
  let termsNotice = null;

  if (removed?.loanTerms) {
    const rebuilt = rebuildTerms({
      loan,
      events: buildTermEvents(loan, loanPayments, revisions),
      changedId: paymentId,
      replacement: null,
      payments: savedPayments,
      rateRevisions: revisions,
    });
    if (rebuilt) {
      termUpdates = getTermUpdates(loan, rebuilt.terms);
      savedPayments = patchRecords(savedPayments, rebuilt.paymentPatches);
      savedRevisions = patchRecords(revisions, rebuilt.revisionPatches);
    } else if (!hasSameRateAndEmi(removed.loanTerms.before, removed.loanTerms.after)) {
      termsNotice = TERMS_NOTICES.CHECK;
    }
  } else if (hasStrategy(removed) && removed.prepaymentStrategy === PREPAYMENT_STRATEGIES.REDUCE_EMI) {
    // Recorded before LoanPilot kept the old EMI. The rate and tenure had stayed the same, and
    // then the EMI is proportional to the balance.
    const balance = Number(loan.currentOutstandingPrincipal) || 0;
    const emiAmount = balance > 0 ? roundCurrency((loan.emiAmount * newBalance) / balance) : 0;
    if (emiAmount > 0 && !isSameNumber(newBalance, balance)) {
      termUpdates = { emiAmount };
      termsNotice = TERMS_NOTICES.ESTIMATED;
    }
  }

  return {
    payments: savedPayments,
    revisions: savedRevisions,
    newBalance,
    termUpdates,
    termsNotice,
    loanUpdates: { ...getBalanceUpdates(ledgerStart, replay), ...termUpdates },
  };
};

/** Recalculates the balance after the rate history changed; loans without payments keep theirs. */
const replayWithRevisions = ({ loan, payments, revisions }) => {
  if (payments.length === 0) return { payments, balanceUpdates: {} };
  const ledgerStart = resolveLedgerStart({ loan, payments });
  const replay = recalculateLoanBalanceFromPayments({ loan, payments, rateRevisions: revisions, ledgerStart });
  return { payments: replay.updatedPayments, balanceUpdates: getBalanceUpdates(ledgerStart, replay) };
};

/** Keeps the "previous rate" of the following revision in line when the one before it changes. */
const relinkNextRevision = (revisions, original, newPreviousRate) => {
  const ordered = sortRevisionsByEffectiveDate(revisions);
  const next = ordered[ordered.findIndex((r) => r.id === original.id) + 1];
  if (!next || !isSameNumber(next.previousRate, original.newRate)) return revisions;
  return patchRecords(revisions, { [next.id]: { previousRate: newPreviousRate } });
};

/**
 * Works out everything that changes when a rate revision is added or edited. Payments made
 * from its effective date onwards are recalculated at the new rate.
 * @param {Object} params
 * @param {Object} params.loan
 * @param {Array} params.payments
 * @param {Array} params.rateRevisions - The loan's revisions before the change
 * @param {Object} params.revision - The new or edited revision record
 * @param {Object} [params.profileUpdates] - Rate, EMI and tenure for a new revision
 * @returns {{ payments: Array, revisions: Array, loanUpdates: Object, termsNotice: string|null }}
 */
export const planRevisionSave = ({ loan, payments = [], rateRevisions = [], revision, profileUpdates = {} }) => {
  const loanPayments = getLoanRecords(payments, loan);
  const revisions = getLoanRecords(rateRevisions, loan);
  const previous = revisions.find((r) => r.id === revision.id) || null;

  let nextRevisions = previous
    ? relinkNextRevision(revisions, previous, revision.newRate).map((r) => (r.id === revision.id ? revision : r))
    : [revision, ...revisions];
  let savedPayments = loanPayments;
  let termUpdates = previous ? {} : profileUpdates;
  let termsNotice = null;

  if (previous) {
    const hasNewTerms = !isSameNumber(previous.newRate, revision.newRate)
      || !isSameNumber(previous.appliedNewEmi, revision.appliedNewEmi)
      || !isSameNumber(previous.appliedNewTenureMonths, revision.appliedNewTenureMonths)
      || previous.adjustmentStrategy !== revision.adjustmentStrategy;
    const rebuilt = hasNewTerms && rebuildTerms({
      loan,
      events: buildTermEvents(loan, loanPayments, revisions),
      changedId: revision.id,
      replacement: revision,
      payments: loanPayments,
      rateRevisions: nextRevisions,
    });
    if (rebuilt) {
      termUpdates = getTermUpdates(loan, rebuilt.terms);
      nextRevisions = patchRecords(nextRevisions, rebuilt.revisionPatches);
      savedPayments = patchRecords(loanPayments, rebuilt.paymentPatches);
    } else if (hasNewTerms) {
      if (isSameNumber(loan.annualInterestRate, previous.newRate)) termUpdates = { annualInterestRate: revision.newRate };
      termsNotice = TERMS_NOTICES.CHECK;
    }
  }

  const replayed = replayWithRevisions({
    loan: { ...loan, ...termUpdates },
    payments: savedPayments,
    revisions: nextRevisions,
  });

  return {
    payments: replayed.payments,
    revisions: nextRevisions,
    termsNotice,
    loanUpdates: { ...replayed.balanceUpdates, ...termUpdates },
  };
};

/**
 * Works out everything that changes when a rate revision is deleted: the rate, EMI and tenure
 * from before it come back and its payments are recalculated at the earlier rate.
 * @param {Object} params
 * @param {Object} params.loan
 * @param {Array} params.payments
 * @param {Array} params.rateRevisions - The loan's revisions, including the one being deleted
 * @param {string} params.revisionId
 * @returns {{ payments: Array, revisions: Array, loanUpdates: Object, termsNotice: string|null }}
 */
export const planRevisionDelete = ({ loan, payments = [], rateRevisions = [], revisionId }) => {
  const loanPayments = getLoanRecords(payments, loan);
  const revisions = getLoanRecords(rateRevisions, loan);
  const removed = revisions.find((r) => r.id === revisionId);
  if (!removed) return { payments: loanPayments, revisions, loanUpdates: {}, termsNotice: null };

  let nextRevisions = relinkNextRevision(revisions, removed, removed.previousRate).filter((r) => r.id !== revisionId);

  // Payments go back to the rate before the deleted one. Older versions also applied it to
  // payments recorded earlier on the same day.
  let savedPayments = loanPayments.map((p) => (
    getRevisionInEffect(revisions, p.paymentDate)?.id === revisionId
      ? { ...p, calculationSnapshot: { ...p.calculationSnapshot, annualRate: removed.previousRate } }
      : p
  ));

  const rebuilt = rebuildTerms({
    loan,
    events: buildTermEvents(loan, loanPayments, revisions),
    changedId: revisionId,
    replacement: null,
    payments: savedPayments,
    rateRevisions: nextRevisions,
  });

  let termUpdates = {};
  let termsNotice = null;
  if (rebuilt) {
    termUpdates = getTermUpdates(loan, rebuilt.terms);
    nextRevisions = patchRecords(nextRevisions, rebuilt.revisionPatches);
    savedPayments = patchRecords(savedPayments, rebuilt.paymentPatches);
  } else {
    if (isSameNumber(loan.annualInterestRate, removed.newRate)) termUpdates = { annualInterestRate: removed.previousRate };
    termsNotice = TERMS_NOTICES.CHECK;
  }

  const replayed = replayWithRevisions({
    loan: { ...loan, ...termUpdates },
    payments: savedPayments,
    revisions: nextRevisions,
  });

  return {
    payments: replayed.payments,
    revisions: nextRevisions,
    termsNotice,
    loanUpdates: { ...replayed.balanceUpdates, ...termUpdates },
  };
};
