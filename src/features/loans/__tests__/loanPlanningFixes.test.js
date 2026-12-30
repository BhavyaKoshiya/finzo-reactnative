import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { GOAL_TYPES } from '../types/loanGoalTypes';
import { createLoanProfile } from '../types/loanProfileTypes';
import { createLoanPayment } from '../types/loanPaymentTypes';
import { useLoanPaymentForm } from '../hooks/useLoanPaymentForm';
import { useRateRevisionForm } from '../hooks/useRateRevisionForm';
import { toLocalDateKey, toLocalDateString } from '../utils/loanDateUtils';
import { deriveGoalProgress } from '../utils/loanGoalUtils';
import { buildLoanInsightHistorySeries, calculateRecordedPaymentSummary, calculateRemainingInterestAndPayoff } from '../utils/loanInsightUtils';
import { calculateNewEmiForTenure, simulateLoanPrepayment, simulateSchedule } from '../utils/loanPrepaymentSimulation';
import { applyPrepaymentStrategy } from '../utils/applyPrepaymentStrategy';
import { getPaymentStatus, getReminderDate } from '../utils/loanReminderUtils';
import { SCENARIO_TYPES, simulateLoanScenario } from '../utils/loanScenarioEngine';
import { loanReminderService } from '../services/loanReminderService';

const loan = createLoanProfile({
  id: 'loan_1',
  name: 'Home Loan',
  originalPrincipal: 5000000,
  currentOutstandingPrincipal: 5000000,
  annualInterestRate: 8.5,
  emiAmount: 43391,
  loanStartDate: '2026-01-01',
  nextEmiDate: '2026-11-05',
  dueDay: 5,
});

/** Renders a hook and returns a getter for its latest result. */
const renderHook = (useHook) => {
  let result;
  const Probe = () => {
    result = useHook();
    return null;
  };
  act(() => {
    renderer.create(<Probe />);
  });
  return () => result;
};

describe('Editing a payment', () => {
  const existing = createLoanPayment({
    id: 'p', loanId: loan.id, amount: 100000, paymentDate: '2026-02-10', paymentType: 'prepayment',
    prepaymentStrategy: 'reduce_tenure', outstandingBefore: 5000000, outstandingAfter: 4900000,
  });
  const openForm = () => renderHook(() => useLoanPaymentForm({
    initialValues: existing, loan, payments: [existing], setEmiAmount: loan.emiAmount,
  }));

  it.each([
    ['setPrepaymentStrategy', 'reduce_emi', { prepaymentStrategy: 'reduce_emi' }],
    ['setExactNewEmi', '42000', { exactNewEmi: 42000 }],
    ['setExactNewTenureMonths', '200', { exactNewTenureMonths: 200 }],
    ['setBrokenPeriodInterest', 2000, { brokenPeriodInterest: 2000 }],
  ])('saves %s when it is the last thing changed', (setter, value, expected) => {
    const getForm = openForm();
    act(() => getForm()[setter](value));
    expect(getForm().getPaymentPayload()).toMatchObject(expected);
  });

  it('does not turn estimates into bank figures', () => {
    const emi = createLoanPayment({ ...existing, paymentType: 'regular_emi', amount: 43391, principalAmount: 7974, interestAmount: 35417 });
    const getForm = renderHook(() => useLoanPaymentForm({ initialValues: emi, loan, payments: [emi] }));
    expect(getForm().getPaymentPayload()).toMatchObject({ actualPrincipal: null, actualInterest: null });
  });

  it('can be saved with a penalty', () => {
    const getForm = renderHook(() => useLoanPaymentForm({
      initialValues: { loanId: loan.id, paymentDate: '2026-02-05' }, loan, setEmiAmount: loan.emiAmount,
    }));
    act(() => getForm().setPenaltyAmount(500));
    let isValid;
    act(() => { isValid = getForm().validate(); });
    expect(isValid).toBe(true);
  });
});

describe('Editing a rate revision', () => {
  it('starts from the rate and EMI before the revision', () => {
    const revision = {
      id: 'r', loanId: loan.id, previousRate: 8.5, previousEmi: 43391, previousRemainingTenureMonths: 240,
      newRate: 9.5, effectiveDate: '2026-02-01', outstandingAtRevision: 5000000, adjustmentStrategy: 'adjust_emi',
    };
    const updatedLoan = { ...loan, annualInterestRate: 9.5, emiAmount: 46607 };
    const getForm = renderHook(() => useRateRevisionForm({ loan: updatedLoan, initialValues: revision }));
    expect(getForm().buildRevisionRecord()).toMatchObject({ previousRate: 8.5, previousEmi: 43391, newRate: 9.5 });
  });
});

describe('Payoff date goal', () => {
  const loan240 = { ...loan, emiAmount: 43392 }; // Pays off in exactly 240 months
  const goal = {
    type: GOAL_TYPES.TARGET_PAYOFF_DATE,
    createdAt: '2026-01-15T12:00:00.000Z',
    scenario: { targetMonths: 200 },
    baselineSnapshot: { outstandingBalance: 5000000, currentEmi: 43392, interestRate: 8.5 },
  };
  const progress = (values = {}) => deriveGoalProgress({ goal, loan: loan240, now: new Date(2026, 0, 20), ...values });

  it('counts the target down as time passes', () => {
    expect(progress().remainingAmount).toBe(40);
    expect(progress({ now: new Date(2027, 0, 20) }).remainingAmount).toBe(52);
    expect(progress().formattedProgress).toContain('Target: Sep 2042');
  });

  it('measures progress by the delay made up since the start', () => {
    expect(progress().progressPercentage).toBe(0);
    const halfway = calculateNewEmiForTenure(5000000, 8.5, 220);
    expect(progress({ loan: { ...loan, emiAmount: halfway + 1 } }).progressPercentage).toBe(50);
    const onTime = calculateNewEmiForTenure(5000000, 8.5, 200);
    expect(progress({ loan: { ...loan, emiAmount: onTime + 1 } }).progressPercentage).toBe(100);
  });

  it('explains an EMI that never pays off the loan', () => {
    const result = progress({ loan: { ...loan, emiAmount: 30000 } });
    expect(JSON.stringify(result)).not.toMatch(/NaN|undefined/);
    expect(result).toMatchObject({ statusText: 'EMI too low to pay off this loan', progressPercentage: 0 });
  });
});

describe('Prepayment goal', () => {
  const goal = {
    type: GOAL_TYPES.PREPAYMENT_TARGET,
    createdAt: new Date(2026, 4, 10, 11).toISOString(),
    scenario: { amount: 100000 },
    baselineSnapshot: {},
  };
  const progressOf = (createdAt, paymentDate = '2026-05-10') => deriveGoalProgress({
    goal,
    loan,
    payments: [createLoanPayment({ loanId: loan.id, amount: 50000, paymentType: 'prepayment', paymentDate, createdAt })],
  }).progressPercentage;

  it('counts a prepayment made later the same day, but not an earlier one', () => {
    expect(progressOf(new Date(2026, 4, 10, 15).toISOString())).toBe(50);
    expect(progressOf(new Date(2026, 4, 10, 9).toISOString())).toBe(0);
    expect(progressOf(new Date(2026, 4, 11, 9).toISOString(), '2026-05-09')).toBe(0);
  });
});

describe('Due status', () => {
  const emi = (paymentDate, extra) => createLoanPayment({ id: paymentDate, loanId: loan.id, amount: 43391, paymentDate, ...extra });
  const statusOn = (year, month, day, payments) => getPaymentStatus(loan, payments, new Date(year, month - 1, day));

  it('counts an EMI paid a few days early for the coming due date', () => {
    const payments = [emi('2026-11-05'), emi('2026-11-30')];
    expect(statusOn(2026, 12, 10, payments)).toMatchObject({ isCurrentPeriodPaid: true, nextDueDate: '2027-01-05' });
  });

  it('keeps an unpaid EMI overdue in the next month', () => {
    expect(statusOn(2027, 1, 2, [emi('2026-11-05')])).toMatchObject({
      status: 'overdue', nextDueDate: '2026-12-05', daysOverdue: 28,
    });
  });

  it('counts a late payment for the month that was missed', () => {
    const payments = [emi('2026-11-05'), emi('2027-01-02')];
    expect(statusOn(2027, 1, 3, payments)).toMatchObject({ status: 'upcoming', nextDueDate: '2027-01-05', daysRemaining: 2 });
  });

  it('uses the due date entered with a payment', () => {
    const payments = [emi('2026-11-05'), emi('2027-01-20', { dueDate: '2026-12-05' })];
    expect(statusOn(2027, 1, 21, payments)).toMatchObject({ status: 'overdue', nextDueDate: '2027-01-05' });
  });

  it('does not call an EMI overdue that was due before the loan was added', () => {
    const added = { ...loan, nextEmiDate: '2026-12-30' };
    expect(getPaymentStatus(added, [], new Date(2026, 11, 30))).toMatchObject({
      status: 'upcoming', nextDueDate: '2027-01-05', daysRemaining: 6,
    });
    expect(getPaymentStatus(added, [], new Date(2027, 0, 2))).toMatchObject({ status: 'upcoming', nextDueDate: '2027-01-05' });
    expect(getPaymentStatus(added, [], new Date(2027, 0, 8))).toMatchObject({ status: 'overdue', daysOverdue: 3 });
    expect(getPaymentStatus(added, [emi('2026-12-30')], new Date(2027, 0, 6))).toMatchObject({
      isCurrentPeriodPaid: true, nextDueDate: '2027-02-05',
    });
  });

  it('does not pile up months for people who do not record payments', () => {
    expect(statusOn(2027, 6, 2, [])).toMatchObject({ status: 'upcoming', nextDueDate: '2027-06-05' });
  });

  it('still reminds of the next EMI while the last one is overdue', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2027, 0, 1, 10));
    loanReminderService.clearRegistry();
    const reminder = await loanReminderService.scheduleLoanReminder({ loan, payments: [emi('2026-11-05')] });
    jest.useRealTimers();
    expect(reminder.dueDate).toBe('2027-01-05');
  });

  it('sends reminders set for midnight at midnight', () => {
    expect(getReminderDate('2026-12-05', 0, '00:30').getHours()).toBe(0);
  });
});

describe('Local dates', () => {
  afterEach(() => jest.useRealTimers());

  it('uses the day of the device, not the UTC day', () => {
    jest.useFakeTimers();
    [new Date(2026, 4, 10, 0, 30), new Date(2026, 4, 10, 23, 30)].forEach((now) => {
      jest.setSystemTime(now);
      expect(toLocalDateString()).toBe('2026-05-10');
      expect(createLoanPayment({}).paymentDate).toBe('2026-05-10');
      expect(createLoanProfile({}).nextEmiDate).toBe('2026-05-10');
    });
  });

  it('reads date-only strings as local days', () => {
    expect(toLocalDateKey('2026-12-05')).toBe('2026-12-05');
    const status = getPaymentStatus({ ...loan, dueDay: null, nextEmiDate: '2026-12-05' }, [], new Date(2026, 11, 1));
    expect(status).toMatchObject({ nextDueDate: '2026-12-05', daysRemaining: 4 });
  });
});

describe('Long loans and low EMIs', () => {
  const longLoan = { ...loan, emiAmount: calculateNewEmiForTenure(5000000, 8.5, 480) };

  it('simulates loans longer than 30 years', () => {
    const { savings, before } = simulateLoanPrepayment({ loan: longLoan, prepaymentAmount: 200000 });
    expect(before.remainingMonths).toBeGreaterThanOrEqual(480);
    expect(savings.monthsSaved).toBeGreaterThan(60);
    expect(savings.interestSaved).toBeGreaterThan(2200000);
  });

  it('projects insights up to 50 years and no further', () => {
    const at45Years = { ...loan, emiAmount: calculateNewEmiForTenure(5000000, 8.5, 540) + 1 };
    expect(calculateRemainingInterestAndPayoff(at45Years).remainingTenureMonths).toBeGreaterThan(520);
    expect(calculateRemainingInterestAndPayoff({ ...loan, emiAmount: 35420 }).isIndefinite).toBe(true);
  });

  const lowEmiLoan = { ...loan, emiAmount: 30000 };

  it('explains instead of simulating when the EMI does not cover the interest', () => {
    ['reduce_tenure', 'reduce_emi'].forEach((strategy) => {
      const result = simulateLoanPrepayment({ loan: lowEmiLoan, prepaymentAmount: 100000, strategy });
      expect(result.success).toBe(false);
      expect(result.errors[0].message).toContain('does not cover the monthly interest');
    });
  });

  it('never writes off a balance in the payoff planner', () => {
    const result = simulateLoanScenario({
      loan: lowEmiLoan, scenario: { type: SCENARIO_TYPES.ONE_TIME_PREPAYMENT, amount: 1000, monthIndex: 1 },
    });
    expect(result.success).toBe(false);
  });

  it('does not claim the same payoff date when only the scenario pays off the loan', () => {
    const result = simulateLoanScenario({
      loan: lowEmiLoan, scenario: { type: SCENARIO_TYPES.EXTRA_MONTHLY, extraMonthlyAmount: 20000 },
    });
    expect(result.success).toBe(true);
    expect(result.tenureReduction.formattedTenureReduction).toBe('Current EMI never pays off this loan');
    expect(result.interestImpact.formattedInterestAvoided).toBe('N/A');
  });

  it('never plans a payment below the current EMI for a target date', () => {
    const result = simulateLoanScenario({ loan, scenario: { type: SCENARIO_TYPES.TARGET_PAYOFF_DATE, targetMonths: 400 } });
    expect(result.simulatedEmi).toBe(43391);
  });
});

describe('Payment summaries', () => {
  it('counts custom payments on their own', () => {
    const payments = [createLoanPayment({ loanId: loan.id, amount: 100, paymentType: 'custom_payment' })];
    expect(calculateRecordedPaymentSummary(payments)).toMatchObject({ customPaymentCount: 1, regularEmiCount: 0 });
  });

  it('leaves payments without a balance out of the balance chart', () => {
    const payments = [createLoanPayment({ loanId: loan.id, amount: 100, paymentDate: '2026-02-05' })];
    const { balanceHistory, paymentBreakdownHistory } = buildLoanInsightHistorySeries(loan, payments);
    expect(balanceHistory).toHaveLength(1);
    expect(paymentBreakdownHistory).toHaveLength(1);
  });
});

describe('An EMI rounded to a whole amount', () => {
  // 50 lakh at 8.5% over 240 months: the exact EMI is 43,391.16
  it('does not add a month for the leftover', () => {
    expect(simulateSchedule({ balance: 5000000, annualRate: 8.5, monthlyEmi: 43391 }).months).toBe(240);
    expect(calculateRemainingInterestAndPayoff(loan).remainingTenureMonths).toBe(240);
    const plan = simulateLoanScenario({ loan });
    expect(plan.baseline.estimatedRemainingMonths).toBe(240);
  });

  it('lowers the EMI over the real remaining tenure', () => {
    const { emiAmount } = applyPrepaymentStrategy({ loan, newBalance: 4000000, strategy: 'reduce_emi' });
    expect(emiAmount).toBe(calculateNewEmiForTenure(4000000, 8.5, 240));
    expect(emiAmount).toBeCloseTo(34712.93, 1);
  });

  it('handles loans without interest', () => {
    expect(simulateSchedule({ balance: 100000, annualRate: 0, monthlyEmi: 8333 }).months).toBe(12);
    expect(simulateSchedule({ balance: 100000, annualRate: 0, monthlyEmi: 8000 }).months).toBe(13);
    expect(simulateSchedule({ balance: 96000, annualRate: 0, monthlyEmi: 8000 }).months).toBe(12);
  });

  it('still counts a real last instalment', () => {
    expect(simulateSchedule({ balance: 5000000, annualRate: 8.5, monthlyEmi: 43380 }).months).toBe(241);
    expect(simulateSchedule({ balance: 1000, annualRate: 12, monthlyEmi: 600 }).months).toBe(2);
  });
});
