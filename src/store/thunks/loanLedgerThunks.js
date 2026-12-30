import {
  planPaymentDelete,
  planPaymentSave,
  planRevisionDelete,
  planRevisionSave,
} from '../../features/loans/utils/loanLedgerPlans';
import { selectLoanProfileById, updateLoanProfile } from '../slices/loanProfilesSlice';
import { updateLoanPaymentsForLoan } from '../slices/loanPaymentsSlice';
import { setRevisionsForLoan } from '../slices/loanRateRevisionsSlice';

/**
 * Thunks that change a loan's ledger. Payments, rate revisions and the loan's balance, EMI and
 * tenure depend on each other, so every change goes through one plan and is saved together.
 */

const getLedger = (getState, loanId) => {
  const state = getState();
  const forLoan = (records) => (Array.isArray(records) ? records.filter((r) => r?.loanId === loanId) : []);
  return {
    loan: selectLoanProfileById(state, loanId),
    payments: forLoan(state.loanPayments?.payments),
    rateRevisions: forLoan(state.loanRateRevisions?.revisions),
  };
};

const savePlan = (dispatch, loanId, plan) => {
  dispatch(updateLoanPaymentsForLoan({ loanId, payments: plan.payments }));
  dispatch(setRevisionsForLoan({ loanId, revisions: plan.revisions }));
  if (Object.keys(plan.loanUpdates).length > 0) {
    dispatch(updateLoanProfile({ id: loanId, ...plan.loanUpdates }));
  }
  return plan;
};

/** Adds a payment, or replaces the one with the same id. */
export const saveLoanPayment = ({ loanId, payment }) => (dispatch, getState) => {
  const ledger = getLedger(getState, loanId);
  if (!ledger.loan || !payment?.id) return null;
  return savePlan(dispatch, loanId, planPaymentSave({ ...ledger, payment }));
};

/** Deletes a payment and undoes its effect on the balance, EMI and tenure. */
export const deleteLoanPaymentWithRecalculation = ({ paymentId, loan }) => (dispatch, getState) => {
  const ledger = loan ? getLedger(getState, loan.id) : {};
  if (!ledger.loan || !ledger.payments.some((p) => p.id === paymentId)) return null;
  return savePlan(dispatch, loan.id, planPaymentDelete({ ...ledger, paymentId }));
};

/** Adds a rate revision, or replaces the one with the same id. */
export const saveRateRevision = ({ loanId, revision, profileUpdates }) => (dispatch, getState) => {
  const ledger = getLedger(getState, loanId);
  if (!ledger.loan || !revision?.id) return null;
  return savePlan(dispatch, loanId, planRevisionSave({ ...ledger, revision, profileUpdates }));
};

/** Deletes a rate revision and restores the rate, EMI and tenure from before it. */
export const removeRateRevision = ({ loanId, revisionId }) => (dispatch, getState) => {
  const ledger = getLedger(getState, loanId);
  if (!ledger.loan || !ledger.rateRevisions.some((r) => r.id === revisionId)) return null;
  return savePlan(dispatch, loanId, planRevisionDelete({ ...ledger, revisionId }));
};
