import { parseLocalDateStr, toLocalDateString } from '../utils/loanDateUtils';

/**
 * Schema version for real user loan profile records.
 */
export const LOAN_PROFILE_SCHEMA_VERSION = 1;

const DEFAULT_REMINDER_DAYS = 3;

/**
 * Days before the due date to send a reminder. 0 means on the due date itself.
 * @param {number|string|null} value
 * @returns {number}
 */
export const toReminderDays = (value) => {
  const days = Number(value);
  return value === null || value === undefined || value === '' || isNaN(days) || days < 0
    ? DEFAULT_REMINDER_DAYS
    : days;
};

/**
 * Factory function to create a validated, normalized LoanProfile record.
 * @param {Object} params
 * @returns {Object} LoanProfile object
 */
export const createLoanProfile = ({
  id = `loan_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
  schemaVersion = LOAN_PROFILE_SCHEMA_VERSION,
  ledgerVersion = 1,
  name = 'My Loan',
  loanType = 'home_loan',
  lenderName = '',
  originalPrincipal = 0,
  currentOutstandingPrincipal = 0,
  annualInterestRate = 0,
  emiAmount = 0,
  balanceSource = 'bank_confirmed',
  userConfirmedBalance = null,
  lastBalanceConfirmationDate = null,
  originalTenure = { value: 0, unit: 'months' },
  remainingTenure = { value: 0, unit: 'months' },
  loanStartDate = toLocalDateString(),
  nextEmiDate = toLocalDateString(),
  nextPaymentDate = null,
  dueDay = 5,
  remindersEnabled = true,
  reminderDaysBefore = 3,
  reminderTime = '09:00',
  emiFrequency = 'monthly',
  processingFee = 0,
  notes = '',
  isPrimary = false,
  status = 'active',
  rateType = 'floating',
  createdAt = new Date().toISOString(),
  updatedAt = new Date().toISOString(),
} = {}) => {
  const numCurrent = Number(currentOutstandingPrincipal) || 0;
  const numOriginal = Number(originalPrincipal) || 0;
  const numUserConfirmed = userConfirmedBalance !== null && userConfirmedBalance !== undefined && !isNaN(Number(userConfirmedBalance))
    ? Number(userConfirmedBalance)
    : (numCurrent > 0 ? numCurrent : numOriginal);

  return {
    id,
    schemaVersion,
    ledgerVersion: Number(ledgerVersion) || 1,
    name: String(name || 'My Loan').trim(),
    loanType,
    rateType: rateType === 'fixed' ? 'fixed' : 'floating',
    lenderName: String(lenderName || '').trim(),
    originalPrincipal: numOriginal,
    currentOutstandingPrincipal: numCurrent,
    annualInterestRate: Number(annualInterestRate) || 0,
    emiAmount: Number(emiAmount) || 0,
    balanceSource: balanceSource || 'bank_confirmed',
    userConfirmedBalance: numUserConfirmed,
    lastBalanceConfirmationDate: lastBalanceConfirmationDate || (balanceSource === 'bank_confirmed' ? loanStartDate : null),
    originalTenure: {
      value: Number(originalTenure?.value) || 0,
      unit: originalTenure?.unit === 'years' ? 'years' : 'months',
    },
    remainingTenure: {
      value: Number(remainingTenure?.value) || 0,
      unit: remainingTenure?.unit === 'years' ? 'years' : 'months',
    },
    loanStartDate: String(loanStartDate).trim(),
    nextEmiDate: String(nextEmiDate).trim(),
    nextPaymentDate: nextPaymentDate ? String(nextPaymentDate).trim() : (nextEmiDate ? String(nextEmiDate).trim() : null),
    dueDay: dueDay !== undefined && dueDay !== null && !isNaN(Number(dueDay))
      ? Number(dueDay)
      : (nextEmiDate ? (parseLocalDateStr(nextEmiDate)?.getDate() || 5) : 5),
    remindersEnabled: Boolean(remindersEnabled),
    reminderDaysBefore: toReminderDays(reminderDaysBefore),
    reminderTime: String(reminderTime || '09:00'),
    emiFrequency: String(emiFrequency || 'monthly'),
    processingFee: Number(processingFee) || 0,
    notes: String(notes || '').trim(),
    isPrimary: Boolean(isPrimary),
    status: status === 'archived' ? 'archived' : 'active',
    createdAt,
    updatedAt,
  };
};

/**
 * Type guard / schema validator to ensure hydrated persisted profiles are safe.
 * @param {any} record
 * @returns {boolean}
 */
export const isValidLoanProfile = (record) => {
  if (!record || typeof record !== 'object') return false;
  if (!record.id || typeof record.id !== 'string') return false;
  if (typeof record.name !== 'string') return false;
  if (typeof record.originalPrincipal !== 'number' || isNaN(record.originalPrincipal)) return false;
  if (typeof record.currentOutstandingPrincipal !== 'number' || isNaN(record.currentOutstandingPrincipal)) return false;
  return true;
};
