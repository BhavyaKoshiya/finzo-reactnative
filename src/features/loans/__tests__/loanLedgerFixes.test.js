import { configureStore } from '@reduxjs/toolkit';
import loanProfiles, { correctLoanBalance, selectLoanProfileById, updateLoanProfile } from '../../../store/slices/loanProfilesSlice';
import loanPayments from '../../../store/slices/loanPaymentsSlice';
import loanRateRevisions from '../../../store/slices/loanRateRevisionsSlice';
import {
  deleteLoanPaymentWithRecalculation,
  removeRateRevision,
  saveLoanPayment,
  saveRateRevision,
} from '../../../store/thunks/loanLedgerThunks';
import { repairLoanBalances } from '../../../store/migrations/repairLoanBalances';
import { createLoanProfile } from '../types/loanProfileTypes';
import { createLoanPayment } from '../types/loanPaymentTypes';
import { createRateRevision } from '../types/rateRevisionTypes';
import { applyRateRevision } from '../utils/applyRateRevision';
import { createPaymentPreview } from '../utils/paymentBalanceUtils';
import { calculatePrepaymentImpact } from '../utils/loanInsightUtils';
import { simulateLoanPrepayment } from '../utils/loanPrepaymentSimulation';

const LOAN_ID = 'loan_1';
const EMI = 43391;

const setNow = (iso) => jest.setSystemTime(new Date(iso));

const createStore = (loan = {}) => configureStore({
  reducer: { loanProfiles, loanPayments, loanRateRevisions },
  preloadedState: {
    loanProfiles: {
      schemaVersion: 1,
      profiles: [createLoanProfile({
        id: LOAN_ID,
        name: 'Home Loan',
        originalPrincipal: 5000000,
        currentOutstandingPrincipal: 5000000,
        annualInterestRate: 8.5,
        emiAmount: EMI,
        loanStartDate: '2026-01-01',
        nextEmiDate: '2026-02-05',
        ...loan,
      })],
    },
  },
});

const getLoan = (store) => selectLoanProfileById(store.getState(), LOAN_ID);
const getBalance = (store) => getLoan(store).currentOutstandingPrincipal;
const getPayment = (store, id) => store.getState().loanPayments.payments.find((p) => p.id === id);

/** Records a payment at noon of its own day unless `recordedAt` says otherwise. */
const pay = (store, { id, paymentDate, recordedAt = `${paymentDate}T12:00:00`, ...payment }) => {
  setNow(recordedAt);
  return store.dispatch(saveLoanPayment({
    loanId: LOAN_ID,
    payment: createLoanPayment({ id, loanId: LOAN_ID, amount: EMI, paymentDate, ...payment }),
  }));
};

const confirmBalance = (store, at, actualBankBalance) => {
  setNow(at);
  store.dispatch(correctLoanBalance({ id: LOAN_ID, actualBankBalance }));
};

const revise = (store, { id = 'rev_1', at, effectiveDate, newRate, strategy = 'adjust_emi' }) => {
  setNow(at);
  const loan = getLoan(store);
  const result = applyRateRevision({ loan, newRate, strategy });
  store.dispatch(saveRateRevision({
    loanId: LOAN_ID,
    revision: createRateRevision({
      id,
      loanId: LOAN_ID,
      previousRate: loan.annualInterestRate,
      newRate,
      effectiveDate,
      adjustmentStrategy: strategy,
      calculatedNewEmi: result.calculatedNewEmi,
      calculatedNewTenureMonths: result.calculatedNewTenureMonths,
      appliedNewEmi: result.appliedNewEmi,
      appliedNewTenureMonths: result.appliedNewTenureMonths,
      outstandingAtRevision: loan.currentOutstandingPrincipal,
      previousEmi: loan.emiAmount,
      previousRemainingTenureMonths: 240,
    }),
    profileUpdates: result.profileUpdates,
  }));
};

const PREPAY = { amount: 1000000, paymentType: 'prepayment' };

beforeEach(() => {
  jest.useFakeTimers();
  setNow('2026-01-01T12:00:00');
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Bank balance updates', () => {
  it('does not take earlier payments off a confirmed balance again', () => {
    const store = createStore();
    pay(store, { id: 'prepay', paymentDate: '2026-02-10', ...PREPAY });
    confirmBalance(store, '2026-02-20T10:00:00', 4000000);
    pay(store, { id: 'emi', paymentDate: '2026-03-05' });

    expect(getBalance(store)).toBeCloseTo(3984942.33, 2);
  });

  it('uses the update when it is newer than a payment with a bank closing balance', () => {
    const store = createStore();
    pay(store, { id: 'a', paymentDate: '2026-02-05', actualClosingBalance: 4990000, balanceSource: 'bank_confirmed' });
    confirmBalance(store, '2026-02-20T10:00:00', 4700000);
    pay(store, { id: 'b', paymentDate: '2026-03-05' });

    expect(getBalance(store)).toBeCloseTo(4689900.67, 2);
  });

  it('counts a payment made and recorded later on the day of the update', () => {
    const store = createStore();
    confirmBalance(store, '2026-03-05T09:00:00', 4000000);
    pay(store, { id: 'a', paymentDate: '2026-03-05', recordedAt: '2026-03-05T18:00:00' });
    expect(getBalance(store)).toBeCloseTo(3984942.33, 2);
  });

  it('keeps the balance for a payment made before the update and recorded after it', () => {
    const store = createStore();
    confirmBalance(store, '2026-03-10T09:00:00', 4000000);
    const { payment } = pay(store, { id: 'late', paymentDate: '2026-03-05', recordedAt: '2026-03-11T09:00:00' });

    expect(getBalance(store)).toBe(4000000);
    expect(getLoan(store).balanceSource).toBe('bank_confirmed');
    expect(payment.outstandingAfter).toBeNull();
  });

  it('goes back to the starting balance when a bank-confirmed payment is deleted', () => {
    const store = createStore();
    pay(store, { id: 'a', paymentDate: '2026-02-05', actualClosingBalance: 4950000, balanceSource: 'bank_confirmed' });
    pay(store, { id: 'b', paymentDate: '2026-03-05' });
    store.dispatch(deleteLoanPaymentWithRecalculation({ paymentId: 'a', loan: getLoan(store) }));

    expect(getPayment(store, 'b').outstandingBefore).toBe(5000000);
    expect(getBalance(store)).toBeCloseTo(4992025.67, 2);
    expect(getLoan(store).balanceSource).toBe('estimated');
  });

  it('finds the real starting balance of loans saved by older versions', () => {
    // Those replaced userConfirmedBalance with the payment's closing balance
    const store = createStore({
      currentOutstandingPrincipal: 4950000,
      userConfirmedBalance: 4950000,
      lastBalanceConfirmationDate: '2026-02-05',
    });
    const old = createLoanPayment({
      id: 'a', loanId: LOAN_ID, amount: EMI, paymentDate: '2026-02-05', outstandingBefore: 5000000,
      outstandingAfter: 4950000, actualClosingBalance: 4950000, balanceSource: 'bank_confirmed',
    });
    store.dispatch({ type: 'loanPayments/addPayment', payload: old });
    store.dispatch(deleteLoanPaymentWithRecalculation({ paymentId: 'a', loan: getLoan(store) }));

    expect(getBalance(store)).toBe(5000000);
    expect(getLoan(store).lastBalanceConfirmationDate).toBe('2026-01-01');
  });
});

describe('Rate changes', () => {
  const recordSixEmis = (store) => {
    ['02', '03', '04', '05', '06', '07'].forEach((month) => pay(store, { id: `emi_${month}`, paymentDate: `2026-${month}-05` }));
  };

  // Independent month-by-month check
  const project = (balance, steps) => steps.reduce(
    (left, [rate, emi]) => left - (emi - Math.round(((left * rate) / 1200) * 100) / 100),
    balance
  );

  it('keeps old payments at the rate they were paid at', () => {
    const store = createStore();
    recordSixEmis(store);
    const before = getBalance(store);
    revise(store, { at: '2026-07-20T12:00:00', effectiveDate: '2026-07-20', newRate: 9.5 });
    expect(getBalance(store)).toBeCloseTo(before, 2);

    pay(store, { id: 'emi_08', paymentDate: '2026-08-05', amount: 46607 });
    expect(getPayment(store, 'emi_02').calculationSnapshot.annualRate).toBe(8.5);
    expect(getPayment(store, 'emi_08').calculationSnapshot.annualRate).toBe(9.5);
    expect(getBalance(store)).toBeCloseTo(
      project(5000000, [...Array(6).fill([8.5, EMI]), [9.5, 46607]]),
      2
    );
  });

  it('recalculates payments made after the effective date of a revision logged late', () => {
    const store = createStore();
    recordSixEmis(store);
    revise(store, { at: '2026-07-20T12:00:00', effectiveDate: '2026-06-01', newRate: 9.5 });

    expect(getBalance(store)).toBeCloseTo(
      project(5000000, [...Array(4).fill([8.5, EMI]), ...Array(2).fill([9.5, EMI])]),
      2
    );
  });

  it('keeps an EMI recorded earlier on the day the rate changes at the old rate', () => {
    const store = createStore();
    pay(store, { id: 'before', paymentDate: '2026-02-05', recordedAt: '2026-02-05T10:00:00' });
    const balance = getBalance(store);
    revise(store, { at: '2026-02-05T12:00:00', effectiveDate: '2026-02-05', newRate: 9 });
    expect(getBalance(store)).toBe(balance);

    // Older versions recalculated it at the new rate; deleting the revision undoes that
    const old = createStore();
    pay(old, { id: 'before', paymentDate: '2026-02-05', recordedAt: '2026-02-05T10:00:00' });
    revise(old, { at: '2026-02-05T12:00:00', effectiveDate: '2026-02-05', newRate: 9 });
    old.dispatch({ type: 'loanPayments/updatePayment', payload: { id: 'before', calculationSnapshot: { annualRate: 9 } } });
    old.dispatch(removeRateRevision({ loanId: LOAN_ID, revisionId: 'rev_1' }));
    expect(getBalance(old)).toBe(balance);

    pay(store, { id: 'after', paymentDate: '2026-02-05', recordedAt: '2026-02-05T14:00:00' });
    expect(getPayment(store, 'before').calculationSnapshot.annualRate).toBe(8.5);
    expect(getPayment(store, 'after').calculationSnapshot.annualRate).toBe(9);
  });

  it('restores rate, EMI and balance when a revision is deleted', () => {
    const store = createStore();
    recordSixEmis(store);
    const before = getBalance(store);
    revise(store, { at: '2026-07-20T12:00:00', effectiveDate: '2026-06-01', newRate: 9.5 });
    expect(getLoan(store).emiAmount).toBeGreaterThan(EMI);
    store.dispatch(removeRateRevision({ loanId: LOAN_ID, revisionId: 'rev_1' }));

    expect(getLoan(store)).toMatchObject({ annualInterestRate: 8.5, emiAmount: EMI });
    expect(getBalance(store)).toBeCloseTo(before, 2);
    expect(store.getState().loanRateRevisions.revisions).toHaveLength(0);
  });

  it('works out later changes again when an earlier revision is deleted', () => {
    const store = createStore();
    revise(store, { id: 'first', at: '2026-02-01T12:00:00', effectiveDate: '2026-02-01', newRate: 9 });
    revise(store, { id: 'second', at: '2026-05-01T12:00:00', effectiveDate: '2026-05-01', newRate: 9.5 });
    store.dispatch(removeRateRevision({ loanId: LOAN_ID, revisionId: 'first' }));

    const direct = createStore();
    revise(direct, { at: '2026-05-01T12:00:00', effectiveDate: '2026-05-01', newRate: 9.5 });
    const [left] = store.getState().loanRateRevisions.revisions;
    expect(left).toMatchObject({ id: 'second', previousRate: 8.5, previousEmi: EMI });
    expect(getLoan(store).annualInterestRate).toBe(9.5);
    expect(getLoan(store).emiAmount).toBeCloseTo(getLoan(direct).emiAmount, 2);
  });

  it('leaves an EMI the user changed since and asks to check it', () => {
    const store = createStore();
    revise(store, { at: '2026-02-01T12:00:00', effectiveDate: '2026-02-01', newRate: 9.5 });
    store.dispatch(updateLoanProfile({ id: LOAN_ID, emiAmount: 60000 }));
    const plan = store.dispatch(removeRateRevision({ loanId: LOAN_ID, revisionId: 'rev_1' }));

    expect(plan.termsNotice).toBe('check');
    expect(getLoan(store)).toMatchObject({ annualInterestRate: 8.5, emiAmount: 60000 });
  });

  it('asks for the bank EMI when the current one does not cover the interest', () => {
    const loan = { ...getLoan(createStore()), emiAmount: 20000 };
    const result = applyRateRevision({ loan, newRate: 9 });
    expect(result.isValid).toBe(false);
    expect(result.profileUpdates).toEqual({});
    expect(applyRateRevision({ loan, newRate: 9, exactNewEmi: 45000 }).profileUpdates.emiAmount).toBe(45000);
  });
});

describe('Bank figures of a payment', () => {
  it('reduces the balance by the principal from the bank', () => {
    const store = createStore();
    pay(store, { id: 'a', paymentDate: '2026-02-05', actualPrincipal: 9000 });
    expect(getBalance(store)).toBe(4991000);
    expect(getPayment(store, 'a')).toMatchObject({ principalAmount: 9000, interestAmount: 34391 });
  });

  it('takes the rest of the amount as principal when only the interest is given', () => {
    const store = createStore();
    pay(store, { id: 'a', paymentDate: '2026-02-05', actualInterest: 35000 });
    expect(getBalance(store)).toBe(4991609);
  });

  it('does not count broken-period interest as principal', () => {
    const store = createStore();
    pay(store, { id: 'p', paymentDate: '2026-02-10', paymentType: 'prepayment', amount: 100000, brokenPeriodInterest: 2000 });
    expect(getBalance(store)).toBe(4902000);
  });

  it('previews exactly what is saved', () => {
    const store = createStore();
    pay(store, { id: 'a', paymentDate: '2026-02-05' });
    setNow('2026-03-05T12:00:00');
    const preview = createPaymentPreview({
      loan: getLoan(store), payments: store.getState().loanPayments.payments, amount: EMI, paymentDate: '2026-03-05',
    });
    pay(store, { id: 'b', paymentDate: '2026-03-05' });
    expect(preview.estimatedClosingBalance).toBe(getBalance(store));
  });
});

describe('Prepayments that change the EMI', () => {
  it('restores the EMI when the prepayment is deleted', () => {
    const store = createStore();
    pay(store, { id: 'p', paymentDate: '2026-02-10', ...PREPAY, prepaymentStrategy: 'reduce_emi' });
    expect(getLoan(store).emiAmount).toBeLessThan(EMI);
    store.dispatch(deleteLoanPaymentWithRecalculation({ paymentId: 'p', loan: getLoan(store) }));

    expect(getLoan(store).emiAmount).toBe(EMI);
    expect(getBalance(store)).toBe(5000000);
  });

  it('gives the EMI of the remaining prepayment when the first of two is deleted', () => {
    const store = createStore();
    pay(store, { id: 'p1', paymentDate: '2026-02-10', ...PREPAY, prepaymentStrategy: 'reduce_emi' });
    pay(store, { id: 'p2', paymentDate: '2026-02-20', ...PREPAY, amount: 500000, prepaymentStrategy: 'reduce_emi' });
    store.dispatch(deleteLoanPaymentWithRecalculation({ paymentId: 'p1', loan: getLoan(store) }));

    const single = createStore();
    pay(single, { id: 'p2', paymentDate: '2026-02-20', ...PREPAY, amount: 500000, prepaymentStrategy: 'reduce_emi' });
    expect(getLoan(store).emiAmount).toBeCloseTo(getLoan(single).emiAmount, 2);
    expect(getBalance(store)).toBe(4500000);
  });

  it('works the EMI out from the terms before the prepayment when it is edited', () => {
    const store = createStore();
    pay(store, { id: 'p', paymentDate: '2026-02-10', ...PREPAY, prepaymentStrategy: 'reduce_emi' });
    const saved = getPayment(store, 'p');
    store.dispatch(saveLoanPayment({ loanId: LOAN_ID, payment: { ...saved, note: 'UTR 1' } }));
    expect(getLoan(store).emiAmount).toBe(saved.loanTerms.after.emiAmount);

    store.dispatch(saveLoanPayment({ loanId: LOAN_ID, payment: { ...saved, prepaymentStrategy: 'reduce_tenure' } }));
    expect(getLoan(store).emiAmount).toBe(EMI);
    expect(getLoan(store).remainingTenure.value).toBeLessThan(240);
  });

  it('estimates the old EMI for prepayments recorded by older versions', () => {
    const store = createStore();
    pay(store, { id: 'p', paymentDate: '2026-02-10', ...PREPAY, prepaymentStrategy: 'reduce_emi' });
    store.dispatch({ type: 'loanPayments/updatePayment', payload: { id: 'p', loanTerms: null } });
    const plan = store.dispatch(deleteLoanPaymentWithRecalculation({ paymentId: 'p', loan: getLoan(store) }));

    expect(plan.termsNotice).toBe('estimated');
    // Within 0.2%: the reduced EMI had been worked out over whole months
    expect(Math.abs(getLoan(store).emiAmount - EMI)).toBeLessThan(EMI * 0.002);
  });
});

describe('Interest avoided by prepayments', () => {
  it('matches the prepayment simulator', () => {
    ['reduce_tenure', 'reduce_emi'].forEach((prepaymentStrategy) => {
      const store = createStore();
      const simulated = simulateLoanPrepayment({ loan: getLoan(store), prepaymentAmount: 100000, strategy: prepaymentStrategy });
      pay(store, { id: 'p', paymentDate: '2026-02-10', paymentType: 'prepayment', amount: 100000, prepaymentStrategy });
      const impact = calculatePrepaymentImpact(getLoan(store), store.getState().loanPayments.payments);
      expect(simulated.savings.interestSaved).toBeGreaterThan(50000);
      expect(impact.estimatedInterestAvoided).toBe(Math.round(simulated.savings.interestSaved));
    });
  });
});

describe('Repair of balances saved by older versions', () => {
  const buildState = (store) => JSON.parse(JSON.stringify(store.getState()));

  it('corrects a balance that had old payments taken off twice', () => {
    const store = createStore();
    pay(store, { id: 'prepay', paymentDate: '2026-02-10', ...PREPAY });
    confirmBalance(store, '2026-02-20T10:00:00', 4000000);
    pay(store, { id: 'emi', paymentDate: '2026-03-05' });
    const state = buildState(store);
    state.loanProfiles.profiles[0].currentOutstandingPrincipal = 2977859;

    const repaired = repairLoanBalances(state);
    expect(repaired.loanProfiles.profiles[0].currentOutstandingPrincipal).toBeCloseTo(3984942.33, 2);
    expect(repaired.loanPayments.payments).toHaveLength(2);
  });

  it('restores the history from before the confirmed balance', () => {
    const store = createStore();
    pay(store, { id: 'emi_1', paymentDate: '2026-02-05' });
    pay(store, { id: 'prepay', paymentDate: '2026-02-10', ...PREPAY });
    const expected = ['emi_1', 'prepay'].map((id) => getPayment(store, id));
    confirmBalance(store, '2026-02-20T10:00:00', getBalance(store));
    const confirmed = getBalance(store);
    pay(store, { id: 'emi_2', paymentDate: '2026-03-05' });

    // What 1.2.2 saved: every payment recalculated from the confirmed balance
    const state = buildState(store);
    let left = confirmed;
    ['emi_1', 'prepay', 'emi_2'].forEach((id) => {
      const payment = state.loanPayments.payments.find((p) => p.id === id);
      const interest = id === 'prepay' ? 0 : (left * 8.5) / 1200;
      const outstandingAfter = left - (payment.amount - interest);
      Object.assign(payment, { outstandingBefore: left, outstandingAfter, interestAmount: interest });
      left = outstandingAfter;
    });
    state.loanProfiles.profiles[0].currentOutstandingPrincipal = left;

    const repaired = repairLoanBalances(state);
    expect(repaired.loanProfiles.profiles[0].currentOutstandingPrincipal).toBe(getBalance(store));
    expected.forEach(({ id, outstandingBefore, outstandingAfter, interestAmount }) => {
      const payment = repaired.loanPayments.payments.find((p) => p.id === id);
      expect(payment.outstandingBefore).toBeCloseTo(outstandingBefore, 1);
      expect(payment.outstandingAfter).toBeCloseTo(outstandingAfter, 1);
      expect(payment.interestAmount).toBeCloseTo(interestAmount, 1);
    });
  });

  it('leaves loans that were not affected exactly as they are', () => {
    const store = createStore();
    pay(store, { id: 'a', paymentDate: '2026-02-05' });
    const state = buildState(store);
    state.loanProfiles.profiles[0].currentOutstandingPrincipal = 4990000;
    expect(repairLoanBalances(state)).toEqual(state);
  });

  it('survives incomplete data', () => {
    expect(() => repairLoanBalances({})).not.toThrow();
    const broken = { loanProfiles: { profiles: [{ id: 'x' }] }, loanPayments: { payments: [{ id: 'p', loanId: 'x' }] } };
    expect(repairLoanBalances(broken).loanProfiles.profiles).toEqual([{ id: 'x' }]);
  });
});
