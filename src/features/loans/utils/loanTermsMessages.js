import { formatCurrency } from '../../../utils/financeFormatters';
import { TERMS_NOTICES } from './loanLedgerPlans';

/**
 * One line telling the user how a ledger change affected the loan's rate, EMI or tenure.
 * @param {{ loanUpdates: Object, termsNotice: string|null }|null} plan
 * @returns {string|null}
 */
export const describeTermsChange = (plan) => {
  if (!plan) return null;
  if (plan.termsNotice === TERMS_NOTICES.CHECK) {
    return 'Please check the monthly EMI and tenure of this loan. They were left as they are.';
  }

  const { annualInterestRate, emiAmount, remainingTenure } = plan.loanUpdates;
  const changes = [];
  if (annualInterestRate !== undefined) changes.push(`interest rate ${annualInterestRate}%`);
  if (emiAmount !== undefined) changes.push(`monthly EMI ${formatCurrency(emiAmount)}`);
  if (remainingTenure?.value > 0) changes.push(`remaining tenure ${remainingTenure.value} ${remainingTenure.unit}`);
  if (changes.length === 0) return null;

  const text = `The loan now has: ${changes.join(', ')}.`;
  return plan.termsNotice === TERMS_NOTICES.ESTIMATED
    ? `${text} The EMI is an estimate, please check it with your bank.`
    : text;
};
