import { roundCurrency } from '../../calculations/core/rounding';
import {
  isPaymentAfterConfirmation,
  recalculateLoanBalanceFromPayments,
  resolveLedgerStart,
  sortPaymentsChronologically,
} from '../../features/loans/utils/paymentBalanceUtils';

const isEdited = (revision) => (
  Math.abs(new Date(revision.updatedAt).getTime() - new Date(revision.createdAt).getTime()) > 1000
);

/**
 * Whether versions up to 1.2.2 can have saved a wrong balance for this loan: they took payments
 * off a confirmed bank balance that already included them, and recalculated old payments at a
 * new interest rate.
 */
const canHaveWrongBalance = (loan, payments, revisions) => {
  // Editing a revision overwrote its previous rate, so those cannot be recalculated reliably
  if (revisions.some(isEdited)) return false;
  if (revisions.length > 0) return true;

  const { confirmation } = resolveLedgerStart({ loan, payments });
  if (!confirmation) return false;
  const included = payments.filter((p) => !isPaymentAfterConfirmation(p, confirmation)).length;
  return included > 0 && included < payments.length;
};

/** Recalculates a payment from the balance after it instead of the one before it. */
const recalculateFromClosingBalance = ({ loan, payment, rateRevisions, closingBalance }) => {
  let openingBalance = closingBalance + (Number(payment.amount) || 0);
  let result = payment;
  // The interest depends on the opening balance. Each round corrects the last one's error down to
  // one month's interest on it, so a few rounds reach the exact figure.
  for (let round = 0; round < 8; round += 1) {
    [result] = recalculateLoanBalanceFromPayments({
      loan,
      payments: [payment],
      rateRevisions,
      ledgerStart: { balance: openingBalance, date: null, confirmation: null },
    }).updatedPayments;
    openingBalance = roundCurrency(closingBalance + result.principalAmount);
  }
  return result;
};

/**
 * Restores the history from before a confirmed balance. The old versions recalculated those
 * payments as if they came after the confirmation, so the first one started at that balance.
 */
const restoreEarlierPayments = ({ loan, savedPayments, replayedPayments, rateRevisions }) => {
  const { balance, confirmation } = resolveLedgerStart({ loan, payments: savedPayments });
  const [first] = sortPaymentsChronologically(savedPayments);
  if (!confirmation || Math.abs(Number(first.outstandingBefore) - balance) > 0.01) return replayedPayments;

  let closingBalance = balance;
  return [...replayedPayments].reverse().map((payment) => {
    // Payments added after the confirmation but dated before it have no balances of their own
    const isEarlier = !isPaymentAfterConfirmation(payment, confirmation) && payment.outstandingBefore !== null;
    if (!isEarlier) return payment;
    const restored = recalculateFromClosingBalance({ loan, payment, rateRevisions, closingBalance });
    closingBalance = restored.outstandingBefore;
    return restored;
  }).reverse();
};

const repairLoan = (loan, allPayments, allRevisions) => {
  const payments = allPayments.filter((p) => p.loanId === loan.id);
  const revisions = allRevisions.filter((r) => r.loanId === loan.id);
  const isOpen = loan.status !== 'archived' && Number(loan.currentOutstandingPrincipal) > 0;
  if (!isOpen || payments.length === 0 || !canHaveWrongBalance(loan, payments, revisions)) return null;

  const replay = recalculateLoanBalanceFromPayments({ loan, payments, rateRevisions: revisions });
  const difference = Math.abs(replay.finalEstimatedBalance - Number(loan.currentOutstandingPrincipal));
  if (!(replay.finalEstimatedBalance > 0) || difference <= 1) return null;

  return {
    loan: {
      ...loan,
      currentOutstandingPrincipal: replay.finalEstimatedBalance,
      balanceSource: replay.effectiveBalanceSource,
      ledgerVersion: (Number(loan.ledgerVersion) || 1) + 1,
    },
    payments: restoreEarlierPayments({
      loan,
      savedPayments: payments,
      replayedPayments: replay.updatedPayments,
      rateRevisions: revisions,
    }),
  };
};

/**
 * One-time repair of loan balances saved by the old ledger. A loan that cannot be recalculated
 * is left exactly as it was.
 * @param {Object} state - Normalized persisted state
 * @returns {Object}
 */
export const repairLoanBalances = (state) => {
  const revisions = state.loanRateRevisions?.revisions || [];
  let payments = state.loanPayments?.payments || [];

  const profiles = (state.loanProfiles?.profiles || []).map((loan) => {
    try {
      const repaired = repairLoan(loan, payments, revisions);
      if (!repaired) return loan;
      payments = [...payments.filter((p) => p.loanId !== loan.id), ...repaired.payments];
      return repaired.loan;
    } catch {
      return loan;
    }
  });

  return {
    ...state,
    loanProfiles: { ...state.loanProfiles, profiles },
    loanPayments: { ...state.loanPayments, payments },
  };
};
