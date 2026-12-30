import { toDecimal } from '../../../calculations/core/decimal';
import { roundCurrency } from '../../../calculations/core/rounding';
import { formatCurrency } from '../../../utils/financeFormatters';
import { getCurrentLoanBalance } from './paymentBalanceUtils';
import { BALANCE_SOURCES } from '../constants/loanPaymentConstants';

/** Longest schedule LoanPilot projects (50 years). */
export const MAX_SCHEDULE_MONTHS = 600;

export const SIMULATION_STRATEGIES = {
  REDUCE_TENURE: 'reduce_tenure',
  REDUCE_EMI: 'reduce_emi',
};

// Banks round the EMI to a whole amount, so it can be up to this much too low each month
const EMI_ROUNDING = 0.5;

/**
 * Whether what is left of a loan after a payment only comes from the rounding of its EMI. Banks
 * add it to the last EMI, so it is not another month: 50 lakh at 8.5% over 240 months has an EMI
 * of 43,391 instead of 43,391.16, which leaves about 100 after the 240th.
 * @param {Object} params
 * @param {number} params.balance - Balance left after the payment
 * @param {number} params.monthlyRate - Monthly interest rate as a fraction
 * @param {number} params.monthlyEmi - Monthly payment amount
 * @param {number} params.months - Payments made so far
 * @returns {boolean}
 */
export const isRoundingRemainder = ({ balance, monthlyRate, monthlyEmi, months }) => {
  if (balance > monthlyEmi / 2) return false;
  const paymentsWithInterest = monthlyRate > 0
    ? (Math.pow(1 + monthlyRate, months) - 1) / monthlyRate
    : months;
  return balance <= EMI_ROUNDING * paymentsWithInterest;
};

/**
 * Simulates a month-by-month payment schedule starting from an opening balance.
 * @param {Object} params
 * @param {number} params.balance - Opening principal balance
 * @param {number} params.annualRate - Annual interest rate (%)
 * @param {number} params.monthlyEmi - Monthly payment amount
 * @param {number} [params.maxMonths=600] - Safety max iteration ceiling
 * @returns {{ months: number, totalInterest: number, warning: string|null }}
 */
export const simulateSchedule = ({ balance, annualRate, monthlyEmi, maxMonths = MAX_SCHEDULE_MONTHS }) => {
  if (balance <= 0) {
    return { months: 0, totalInterest: 0, warning: null };
  }

  const rate = Number(annualRate) || 0;
  const emi = Number(monthlyEmi) || 0;
  let runningBalance = toDecimal(balance);
  let totalInterest = toDecimal(0);
  let months = 0;

  if (rate === 0) {
    if (emi <= 0) {
      return { months: maxMonths, totalInterest: 0, warning: 'EMI is zero or negative.' };
    }
    const fullMonths = runningBalance.dividedBy(emi).floor().toNumber();
    const remainder = runningBalance.minus(toDecimal(emi).times(fullMonths)).toNumber();
    const isPaidOff = isRoundingRemainder({ balance: remainder, monthlyRate: 0, monthlyEmi: emi, months: fullMonths });
    return { months: isPaidOff ? fullMonths : fullMonths + 1, totalInterest: 0, warning: null };
  }

  const monthlyRate = toDecimal(rate).dividedBy(12).dividedBy(100);
  const initialMonthlyInterest = runningBalance.times(monthlyRate).toNumber();

  if (emi <= initialMonthlyInterest) {
    return {
      months: maxMonths,
      totalInterest: 0,
      warning: 'Your current EMI may not fully cover monthly interest.',
    };
  }

  while (runningBalance.greaterThan(0) && months < maxMonths) {
    months += 1;
    const interest = runningBalance.times(monthlyRate);
    totalInterest = totalInterest.plus(interest);

    const payment = toDecimal(Math.min(emi, runningBalance.plus(interest).toNumber()));
    const principal = payment.minus(interest);
    runningBalance = runningBalance.minus(principal);

    if (isRoundingRemainder({
      balance: runningBalance.toNumber(),
      monthlyRate: monthlyRate.toNumber(),
      monthlyEmi: emi,
      months,
    })) {
      runningBalance = toDecimal(0);
    }
  }

  return {
    months,
    totalInterest: roundCurrency(totalInterest),
    warning: runningBalance.greaterThan(0) ? 'Simulation limit reached.' : null,
  };
};

/**
 * Resolves a loan's remaining tenure in months from its balance, rate and EMI.
 * The stored remainingTenure is only a fallback: the Add Loan form saves it as 0 and
 * recorded EMIs never decrement it, so it is missing or stale for most loans.
 * @param {Object} loan - Loan profile
 * @param {number|null} [balance=null] - Opening balance; defaults to the loan's current outstanding principal
 * @returns {number} Remaining months (0 when it cannot be determined)
 */
export const resolveRemainingTenureMonths = (loan, balance = null) => {
  if (!loan) return 0;

  const openingBalance = balance !== null && balance !== undefined
    ? Number(balance) || 0
    : (Number(loan.currentOutstandingPrincipal) || Number(loan.originalPrincipal) || 0);
  const emi = Number(loan.emiAmount) || 0;

  if (openingBalance > 0 && emi > 0) {
    const schedule = simulateSchedule({
      balance: openingBalance,
      annualRate: loan.annualInterestRate,
      monthlyEmi: emi,
      maxMonths: MAX_SCHEDULE_MONTHS,
    });
    if (!schedule.warning && schedule.months > 0) {
      return schedule.months;
    }
  }

  const stored = loan.remainingTenure || {};
  const storedValue = Number(stored.value) || 0;
  return stored.unit === 'years' ? storedValue * 12 : storedValue;
};

/**
 * Recalculates required monthly EMI for a remaining principal and tenure.
 * @param {number} principal
 * @param {number} annualRate
 * @param {number} tenureMonths
 * @returns {number} Rounded monthly EMI
 */
export const calculateNewEmiForTenure = (principal, annualRate, tenureMonths) => {
  const P = toDecimal(principal || 0);
  const R = toDecimal(annualRate || 0);
  const N = toDecimal(tenureMonths || 1);

  if (P.isZero() || N.isZero()) return 0;

  if (R.isZero()) {
    return roundCurrency(P.dividedBy(N));
  }

  const r = R.dividedBy(12).dividedBy(100);
  const compound = r.plus(1).pow(N);
  const numerator = P.times(r).times(compound);
  const denominator = compound.minus(1);

  if (denominator.isZero()) return roundCurrency(P.dividedBy(N));

  const emi = numerator.dividedBy(denominator);
  return roundCurrency(emi);
};

/**
 * Pure loan prepayment simulator engine.
 * @param {Object} params
 * @param {Object} params.loan - Target loan profile
 * @param {Array} [params.payments=[]] - Payment history for current balance resolution
 * @param {number|string} params.prepaymentAmount - Hypothetical prepayment amount
 * @param {string} [params.strategy=SIMULATION_STRATEGIES.REDUCE_TENURE] - 'reduce_tenure' | 'reduce_emi'
 * @returns {Object} Standard simulation result contract
 */
export const simulateLoanPrepayment = ({
  loan,
  payments = [],
  prepaymentAmount = 0,
  strategy = SIMULATION_STRATEGIES.REDUCE_TENURE,
}) => {
  if (!loan) {
    return {
      success: false,
      data: null,
      errors: [{ message: 'Loan profile is required for simulation.' }],
    };
  }

  const prepayNum = Number(prepaymentAmount);
  if (isNaN(prepayNum) || prepayNum < 0) {
    return {
      success: false,
      data: null,
      errors: [{ field: 'prepaymentAmount', message: 'Enter a valid prepayment amount.' }],
    };
  }

  // 1. Resolve current trusted loan balance state
  const balanceState = getCurrentLoanBalance(loan, payments);
  const currentBalance = balanceState.currentBalance;
  const annualRate = Number(loan.annualInterestRate) || 0;
  const currentEmi = Number(loan.emiAmount) || 0;

  if (currentBalance <= 0) {
    return {
      success: true,
      strategy,
      isFullyPaidOff: true,
      input: { prepaymentAmount: prepayNum },
      before: {
        outstandingBalance: 0,
        emi: currentEmi,
        remainingMonths: 0,
        remainingInterest: 0,
      },
      after: {
        outstandingBalance: 0,
        emi: currentEmi,
        remainingMonths: 0,
        remainingInterest: 0,
      },
      savings: {
        interestSaved: 0,
        monthsSaved: 0,
        monthlyEmiSavings: 0,
      },
      assumptions: {
        interestMethod: 'monthly_reducing',
        annualInterestRate: annualRate,
        balanceSource: balanceState.balanceSource,
        isBankConfirmed: balanceState.isBankConfirmed,
      },
      warning: 'Loan is already paid off.',
    };
  }

  // 2. Simulate CURRENT baseline remaining schedule
  const baselineSchedule = simulateSchedule({
    balance: currentBalance,
    annualRate,
    monthlyEmi: currentEmi,
    maxMonths: MAX_SCHEDULE_MONTHS,
  });

  // Without a payoff date for the current EMI there is nothing to compare a prepayment with
  if (baselineSchedule.warning && prepayNum < currentBalance) {
    const monthlyInterest = roundCurrency(toDecimal(currentBalance).times(annualRate).dividedBy(1200));
    const message = currentEmi <= monthlyInterest
      ? `Your EMI of ${formatCurrency(currentEmi)} does not cover the monthly interest of ${formatCurrency(monthlyInterest)}, so this loan would never be paid off. Check the EMI and interest rate of this loan.`
      : 'At the current EMI this loan would take more than 50 years to pay off. Check the EMI and interest rate of this loan.';
    return { success: false, data: null, errors: [{ field: 'emiAmount', message }] };
  }

  const baselineMonths = baselineSchedule.warning ? 0 : baselineSchedule.months;
  const baselineInterest = baselineSchedule.totalInterest;

  // 3. Handle Prepayment >= Current Outstanding (Full Payoff)
  if (prepayNum >= currentBalance) {
    return {
      success: true,
      strategy,
      isFullyPaidOff: true,
      input: { prepaymentAmount: prepayNum },
      before: {
        outstandingBalance: currentBalance,
        emi: currentEmi,
        remainingMonths: baselineMonths,
        remainingInterest: baselineInterest,
      },
      after: {
        outstandingBalance: 0,
        emi: strategy === SIMULATION_STRATEGIES.REDUCE_EMI ? 0 : currentEmi,
        remainingMonths: 0,
        remainingInterest: 0,
      },
      savings: {
        interestSaved: baselineInterest,
        monthsSaved: baselineMonths,
        monthlyEmiSavings: strategy === SIMULATION_STRATEGIES.REDUCE_EMI ? currentEmi : 0,
      },
      assumptions: {
        interestMethod: 'monthly_reducing',
        annualInterestRate: annualRate,
        balanceSource: balanceState.balanceSource,
        isBankConfirmed: balanceState.isBankConfirmed,
      },
      warning: prepayNum > currentBalance ? 'Prepayment exceeds current outstanding balance.' : baselineSchedule.warning,
    };
  }

  // 4. Partial Prepayment Simulation
  const simulatedOpeningBalance = roundCurrency(toDecimal(currentBalance).minus(prepayNum));

  if (strategy === SIMULATION_STRATEGIES.REDUCE_EMI) {
    // Strategy B: REDUCE EMI
    const targetTenure = baselineMonths;
    const newEmi = calculateNewEmiForTenure(simulatedOpeningBalance, annualRate, targetTenure);

    const simulatedSchedule = simulateSchedule({
      balance: simulatedOpeningBalance,
      annualRate,
      monthlyEmi: newEmi,
      maxMonths: targetTenure + 12,
    });

    const simulatedInterest = simulatedSchedule.totalInterest;
    const interestSaved = Math.max(0, roundCurrency(baselineInterest - simulatedInterest));
    const monthlyEmiSavings = Math.max(0, roundCurrency(currentEmi - newEmi));

    return {
      success: true,
      strategy: SIMULATION_STRATEGIES.REDUCE_EMI,
      isFullyPaidOff: false,
      input: { prepaymentAmount: prepayNum },
      before: {
        outstandingBalance: currentBalance,
        emi: currentEmi,
        remainingMonths: targetTenure,
        remainingInterest: baselineInterest,
      },
      after: {
        outstandingBalance: simulatedOpeningBalance,
        emi: newEmi,
        remainingMonths: targetTenure,
        remainingInterest: simulatedInterest,
      },
      savings: {
        interestSaved,
        monthsSaved: 0,
        monthlyEmiSavings,
      },
      assumptions: {
        interestMethod: 'monthly_reducing',
        annualInterestRate: annualRate,
        balanceSource: balanceState.balanceSource,
        isBankConfirmed: balanceState.isBankConfirmed,
      },
      warning: simulatedSchedule.warning || baselineSchedule.warning || null,
    };
  }

  // Strategy A: REDUCE TENURE (Default)
  const simulatedSchedule = simulateSchedule({
    balance: simulatedOpeningBalance,
    annualRate,
    monthlyEmi: currentEmi,
    maxMonths: baselineMonths,
  });

  const simulatedMonths = simulatedSchedule.months;
  const simulatedInterest = simulatedSchedule.totalInterest;
  const monthsSaved = Math.max(0, baselineMonths - simulatedMonths);
  const interestSaved = Math.max(0, roundCurrency(baselineInterest - simulatedInterest));

  return {
    success: true,
    strategy: SIMULATION_STRATEGIES.REDUCE_TENURE,
    isFullyPaidOff: false,
    input: { prepaymentAmount: prepayNum },
    before: {
      outstandingBalance: currentBalance,
      emi: currentEmi,
      remainingMonths: baselineMonths,
      remainingInterest: baselineInterest,
    },
    after: {
      outstandingBalance: simulatedOpeningBalance,
      emi: currentEmi,
      remainingMonths: simulatedMonths,
      remainingInterest: simulatedInterest,
    },
    savings: {
      interestSaved,
      monthsSaved,
      monthlyEmiSavings: 0,
    },
    assumptions: {
      interestMethod: 'monthly_reducing',
      annualInterestRate: annualRate,
      balanceSource: balanceState.balanceSource,
      isBankConfirmed: balanceState.isBankConfirmed,
    },
    warning: simulatedSchedule.warning || baselineSchedule.warning || null,
  };
};

export default simulateLoanPrepayment;
