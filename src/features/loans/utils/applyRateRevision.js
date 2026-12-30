import { formatCurrency } from '../../../utils/financeFormatters';
import { RATE_ADJUSTMENT_STRATEGIES } from '../types/rateRevisionTypes';
import { simulateSchedule, calculateNewEmiForTenure, resolveRemainingTenureMonths } from './loanPrepaymentSimulation';

/**
 * Pure calculation engine for loan interest rate revisions.
 * Calculates EMI or tenure impact based on chosen strategy (Adjust EMI vs Adjust Tenure),
 * supports optional bank overrides, and detects negative amortization.
 *
 * @param {Object} params
 * @param {Object} params.loan - Current loan profile
 * @param {number|string} params.newRate - New annual interest rate (%)
 * @param {string} [params.strategy=RATE_ADJUSTMENT_STRATEGIES.ADJUST_EMI] - 'adjust_emi' | 'adjust_tenure'
 * @param {number|string|null} [params.exactNewEmi=null] - Optional user/bank override for EMI
 * @param {number|string|null} [params.exactNewTenureMonths=null] - Optional user/bank override for tenure in months
 * @param {number|null} [params.currentBalance=null] - Optional override for current principal balance
 * @returns {Object} Revision calculation result
 */
export const applyRateRevision = ({
  loan,
  newRate,
  strategy = RATE_ADJUSTMENT_STRATEGIES.ADJUST_EMI,
  exactNewEmi = null,
  exactNewTenureMonths = null,
  currentBalance = null,
}) => {
  if (!loan) {
    return {
      isValid: false,
      error: 'Loan profile is required.',
      warning: null,
      isNegativeAmortization: false,
      calculatedNewEmi: null,
      calculatedNewTenureMonths: null,
      appliedNewEmi: null,
      appliedNewTenureMonths: null,
      deltaEmi: 0,
      deltaTenureMonths: 0,
      monthlyInterestAtNewRate: 0,
      profileUpdates: {},
    };
  }

  const parsedNewRate = Number(newRate);
  if (isNaN(parsedNewRate) || parsedNewRate <= 0) {
    return {
      isValid: false,
      error: 'Interest rate must be greater than 0%.',
      warning: null,
      isNegativeAmortization: false,
      calculatedNewEmi: null,
      calculatedNewTenureMonths: null,
      appliedNewEmi: null,
      appliedNewTenureMonths: null,
      deltaEmi: 0,
      deltaTenureMonths: 0,
      monthlyInterestAtNewRate: 0,
      profileUpdates: {},
    };
  }

  const balance = currentBalance !== null && currentBalance !== undefined && !isNaN(Number(currentBalance))
    ? Number(currentBalance)
    : (Number(loan.currentOutstandingPrincipal) || Number(loan.originalPrincipal) || 0);

  if (balance <= 0) {
    return {
      isValid: false,
      error: 'Loan has no outstanding balance.',
      warning: null,
      isNegativeAmortization: false,
      calculatedNewEmi: null,
      calculatedNewTenureMonths: null,
      appliedNewEmi: null,
      appliedNewTenureMonths: null,
      deltaEmi: 0,
      deltaTenureMonths: 0,
      monthlyInterestAtNewRate: 0,
      profileUpdates: {},
    };
  }

  const currentEmi = Number(loan.emiAmount) || 0;
  const remainingMonths = resolveRemainingTenureMonths(loan, balance);

  // Monthly interest at new rate: P * (R / 12 / 100)
  const monthlyRateDecimal = (parsedNewRate / 12) / 100;
  const monthlyInterestAtNewRate = Math.round(balance * monthlyRateDecimal);

  // Negative Amortization Check:
  // If user chooses Adjust Tenure, but the current EMI is <= monthly interest at the new rate,
  // the loan balance would grow or never reduce (infinite tenure).
  const isNegativeAmortization = currentEmi > 0 && currentEmi <= (balance * monthlyRateDecimal);

  const resolvedStrategy = Object.values(RATE_ADJUSTMENT_STRATEGIES).includes(strategy)
    ? strategy
    : RATE_ADJUSTMENT_STRATEGIES.ADJUST_EMI;

  let calculatedNewEmi = null;
  let calculatedNewTenureMonths = null;
  let appliedNewEmi = currentEmi;
  let appliedNewTenureMonths = remainingMonths;
  let warning = null;

  if (resolvedStrategy === RATE_ADJUSTMENT_STRATEGIES.ADJUST_EMI) {
    const numExactEmi = Number(exactNewEmi);
    const hasExactEmi = !isNaN(numExactEmi) && numExactEmi > 0;

    // The new EMI spreads the balance over the months still left. An EMI that does not cover the
    // interest gives no such number of months, so only the bank can tell the new EMI.
    if (remainingMonths <= 0 && !hasExactEmi) {
      return {
        isValid: false,
        error: "The new EMI cannot be calculated. Enter your bank's new EMI.",
        warning: `Your current EMI of ${formatCurrency(currentEmi)} does not cover the monthly interest, so the new EMI cannot be calculated. Enter the new EMI from your bank.`,
        isNegativeAmortization: true,
        calculatedNewEmi: null,
        calculatedNewTenureMonths: null,
        appliedNewEmi: currentEmi,
        appliedNewTenureMonths: remainingMonths,
        deltaEmi: 0,
        deltaTenureMonths: 0,
        monthlyInterestAtNewRate,
        profileUpdates: {},
      };
    }

    // Keep tenure constant, recalculate new EMI
    calculatedNewEmi = remainingMonths > 0 ? calculateNewEmiForTenure(balance, parsedNewRate, remainingMonths) : null;
    calculatedNewTenureMonths = remainingMonths;
    appliedNewEmi = hasExactEmi ? numExactEmi : calculatedNewEmi;
    appliedNewTenureMonths = remainingMonths;

    return {
      isValid: true,
      error: null,
      warning: null,
      isNegativeAmortization: false,
      calculatedNewEmi,
      calculatedNewTenureMonths,
      appliedNewEmi,
      appliedNewTenureMonths,
      deltaEmi: appliedNewEmi - currentEmi,
      deltaTenureMonths: 0,
      monthlyInterestAtNewRate,
      profileUpdates: {
        annualInterestRate: parsedNewRate,
        emiAmount: appliedNewEmi,
      },
    };
  }

  // Strategy: ADJUST_TENURE (Keep EMI constant, adjust tenure)
  calculatedNewEmi = currentEmi;
  appliedNewEmi = currentEmi;

  if (isNegativeAmortization) {
    warning = `Current EMI of ${formatCurrency(currentEmi)} is less than the monthly interest of ${formatCurrency(monthlyInterestAtNewRate)} at ${parsedNewRate}%. EMI must be increased (choose "Adjust EMI").`;
    return {
      isValid: false,
      error: 'Current EMI cannot cover monthly interest at the new rate.',
      warning,
      isNegativeAmortization: true,
      calculatedNewEmi,
      calculatedNewTenureMonths: null,
      appliedNewEmi,
      appliedNewTenureMonths: remainingMonths,
      deltaEmi: 0,
      deltaTenureMonths: 0,
      monthlyInterestAtNewRate,
      profileUpdates: {},
    };
  }

  const schedule = simulateSchedule({
    balance,
    annualRate: parsedNewRate,
    monthlyEmi: currentEmi,
    maxMonths: 600,
  });

  calculatedNewTenureMonths = schedule.months || remainingMonths;

  const numExactTenure = Number(exactNewTenureMonths);
  appliedNewTenureMonths = (!isNaN(numExactTenure) && numExactTenure > 0)
    ? Math.round(numExactTenure)
    : calculatedNewTenureMonths;

  if (schedule.warning) {
    warning = schedule.warning;
  }

  return {
    isValid: true,
    error: null,
    warning,
    isNegativeAmortization: false,
    calculatedNewEmi,
    calculatedNewTenureMonths,
    appliedNewEmi,
    appliedNewTenureMonths,
    deltaEmi: 0,
    deltaTenureMonths: appliedNewTenureMonths - remainingMonths,
    monthlyInterestAtNewRate,
    profileUpdates: {
      annualInterestRate: parsedNewRate,
      remainingTenure: {
        value: appliedNewTenureMonths,
        unit: 'months',
      },
    },
  };
};

export default applyRateRevision;
