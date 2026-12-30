import { differenceInCalendarDays } from 'date-fns';
import { PAYMENT_TYPES } from '../constants/loanPaymentConstants';
import { parseLocalDateStr, toLocalDateKey } from './loanDateUtils';

/**
 * Safely constrains a due day to an integer between 1 and 31.
 * @param {number|string} dueDay
 * @returns {number} Normalized day of month (1..31)
 */
export const normalizeDueDay = (dueDay) => {
  const num = parseInt(dueDay, 10);
  if (isNaN(num) || num < 1) return 5;
  return Math.min(31, num);
};

/**
 * Returns the maximum number of days in a given month of a given year.
 * @param {number} year
 * @param {number} monthIndex - 0 for Jan, 1 for Feb, etc.
 * @returns {number} Days in month (e.g. 28, 29, 30, 31)
 */
export const getLastDayOfMonth = (year, monthIndex) => {
  return new Date(year, monthIndex + 1, 0).getDate();
};

/**
 * Safely formats a date object as YYYY-MM-DD.
 * @param {Date} date
 * @returns {string} YYYY-MM-DD
 */
export const formatDateISO = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Gets the exact due date formatted as YYYY-MM-DD for a specific year & monthIndex.
 * @param {number|string} dueDay
 * @param {number} year
 * @param {number} monthIndex - 0..11
 * @returns {string} YYYY-MM-DD
 */
export const getDueDateForMonth = (dueDay, year, monthIndex) => {
  const targetDay = normalizeDueDay(dueDay);
  const maxDays = getLastDayOfMonth(year, monthIndex);
  const finalDay = Math.min(targetDay, maxDays);
  const d = new Date(year, monthIndex, finalDay);
  return formatDateISO(d);
};

/**
 * Calculates the next upcoming payment due date for a loan based on its due day.
 * @param {number|string} dueDay - Target day of month (1..31)
 * @param {Date|string} [relativeDate=new Date()] - Reference date
 * @returns {string} Next due date as YYYY-MM-DD
 */
export const calculateNextDueDate = (dueDay, relativeDate = new Date()) => {
  const refDate = relativeDate instanceof Date ? relativeDate : (parseLocalDateStr(relativeDate) || new Date(NaN));
  const validRefDate = isNaN(refDate.getTime()) ? new Date() : refDate;

  const currentYear = validRefDate.getFullYear();
  const currentMonth = validRefDate.getMonth();
  const currentDay = validRefDate.getDate();

  const targetDay = normalizeDueDay(dueDay);
  const maxDayCurrentMonth = getLastDayOfMonth(currentYear, currentMonth);
  const effectiveTargetCurrentMonth = Math.min(targetDay, maxDayCurrentMonth);

  let dueYear = currentYear;
  let dueMonth = currentMonth;

  if (currentDay > effectiveTargetCurrentMonth) {
    dueMonth += 1;
    if (dueMonth > 11) {
      dueMonth = 0;
      dueYear += 1;
    }
  }

  return getDueDateForMonth(targetDay, dueYear, dueMonth);
};

/**
 * Authoritative helper to get a loan's next upcoming payment date.
 * Prioritizes loan.nextPaymentDate if explicitly set, otherwise calculates from dueDay.
 * @param {Object} loan Profile object
 * @param {Date|string} [relativeDate=new Date()]
 * @returns {string} YYYY-MM-DD
 */
export const getNextLoanPaymentDate = (loan, relativeDate = new Date()) => {
  if (!loan) return calculateNextDueDate(5, relativeDate);

  if (loan.nextPaymentDate && typeof loan.nextPaymentDate === 'string') {
    if (parseLocalDateStr(loan.nextPaymentDate)) {
      return loan.nextPaymentDate.split('T')[0];
    }
  }

  return calculateNextDueDate(loan.dueDay || 5, relativeDate);
};

/**
 * Generates a deterministic payment period key (e.g., 'loan123_2026-09').
 * @param {string} loanId
 * @param {string|Date} dateOrPeriod
 * @returns {string} Period key
 */
export const getPaymentPeriodKey = (loanId, dateOrPeriod) => {
  const safeId = String(loanId || 'loan');
  if (!dateOrPeriod) {
    const now = new Date();
    const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return `${safeId}_${period}`;
  }

  if (typeof dateOrPeriod === 'string' && /^\d{4}-\d{2}/.test(dateOrPeriod)) {
    const period = dateOrPeriod.substring(0, 7);
    return `${safeId}_${period}`;
  }

  const d = dateOrPeriod instanceof Date ? dateOrPeriod : new Date(dateOrPeriod);
  const period = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  return `${safeId}_${period}`;
};

/** Day of the month a loan's EMI is due. */
export const getLoanDueDay = (loan) => {
  if (Number(loan?.dueDay) >= 1 && Number(loan.dueDay) <= 31) return normalizeDueDay(loan.dueDay);
  return parseLocalDateStr(loan?.nextEmiDate)?.getDate() || 5;
};

// Months are counted as year * 12 + month so that neighbours are always one apart
const toMonthNumber = (dateKey) => {
  const [year, month] = dateKey.split('-').map(Number);
  return year * 12 + month - 1;
};
const getDueDateOfMonth = (dueDay, monthNumber) => (
  getDueDateForMonth(dueDay, Math.floor(monthNumber / 12), monthNumber % 12)
);
const getDaysBetween = (laterKey, earlierKey) => (
  differenceInCalendarDays(parseLocalDateStr(laterKey), parseLocalDateStr(earlierKey))
);

/** Month of the first EMI LoanPilot tracks: the first due date on or after the loan's next EMI date. */
const getFirstTrackedMonth = (loan) => {
  const dateKey = toLocalDateKey(loan?.nextEmiDate);
  if (!dateKey) return null;
  // The form fills in the day the loan was added. When that month's due date had already passed,
  // its EMI was never LoanPilot's to track.
  const month = toMonthNumber(dateKey);
  return dateKey > getDueDateOfMonth(getLoanDueDay(loan), month) ? month + 1 : month;
};

/**
 * Whether a month's EMI was missed, as far as the records tell: the month before it was paid, or
 * it is the first one tracked. Loans without recorded payments give no such evidence.
 */
const isMissedMonth = (month, paidMonths, firstTracked) => (
  !paidMonths.has(month)
  && (firstTracked === null || month >= firstTracked)
  && (month === firstTracked || paidMonths.has(month - 1))
);

/**
 * Works out which months' EMIs the recorded payments cover. A payment counts for the due date
 * entered with it. Otherwise it counts for its own month or, when that is nearer, the next due
 * date: an EMI paid on 30 November covers the one due on 5 December. An EMI missed the month
 * before comes first.
 * @param {Object} loan
 * @param {Array} payments
 * @returns {Set<number>} Month numbers (year * 12 + month index)
 */
const getPaidMonths = (loan, payments) => {
  const dueDay = getLoanDueDay(loan);
  const firstTracked = getFirstTrackedMonth(loan);
  const paidMonths = new Set();

  // Regular EMI and Custom Payments satisfy the monthly period. Prepayments & Balance Corrections do NOT replace scheduled monthly EMIs.
  const isRegular = (p) => p.paymentType === PAYMENT_TYPES.REGULAR_EMI || p.paymentType === 'emi';
  const emiPayments = payments.filter((p) => (
    String(p.loanId) === String(loan.id)
    && (isRegular(p) || p.paymentType === PAYMENT_TYPES.CUSTOM_PAYMENT)
    && toLocalDateKey(p.paymentDate || p.dueDate)
  ));

  const [withDueDate, withoutDueDate] = [true, false].map((hasDueDate) => (
    emiPayments.filter((p) => Boolean(toLocalDateKey(p.dueDate)) === hasDueDate)
  ));
  withDueDate.forEach((p) => paidMonths.add(toMonthNumber(toLocalDateKey(p.dueDate))));

  withoutDueDate
    .map((p) => ({ payment: p, paidOn: toLocalDateKey(p.paymentDate) }))
    .sort((a, b) => a.paidOn.localeCompare(b.paidOn))
    .forEach(({ payment, paidOn }) => {
      const paidMonth = toMonthNumber(paidOn);
      const getDistance = (month) => Math.abs(getDaysBetween(paidOn, getDueDateOfMonth(dueDay, month)));
      const nearest = getDistance(paidMonth + 1) < getDistance(paidMonth) ? paidMonth + 1 : paidMonth;

      const isBeforeDueDate = paidOn < getDueDateOfMonth(dueDay, nearest);
      if (isBeforeDueDate && isMissedMonth(nearest - 1, paidMonths, firstTracked)) {
        paidMonths.add(nearest - 1);
      } else if (paidMonths.has(nearest) && isRegular(payment)) {
        paidMonths.add(nearest + 1);
      } else {
        paidMonths.add(nearest);
      }
    });

  return paidMonths;
};

/**
 * Determines whether a scheduled EMI payment has been satisfied for a given month period.
 * Standalone prepayments do NOT satisfy a scheduled EMI.
 * @param {Object} loan Profile object
 * @param {Array} payments List of payment records
 * @param {string} periodKey Period key (e.g. 'loan123_2026-09') or date string
 * @returns {boolean} True if a matching regular EMI exists for that period
 */
export const isPaymentPeriodSatisfied = (loan, payments = [], periodKey) => {
  if (!loan || !Array.isArray(payments)) return false;
  const targetPeriod = String(periodKey || '').split('_').pop();
  if (!/^\d{4}-\d{2}/.test(targetPeriod)) return false;
  return getPaidMonths(loan, payments).has(toMonthNumber(targetPeriod));
};

/**
 * Calculates current payment status for a loan (upcoming, due_today, overdue, paid, paid_off).
 * @param {Object} loan Profile object
 * @param {Array} [payments=[]] Payments list
 * @param {Date|string} [relativeDate=new Date()] Reference date
 * @returns {{ status: 'upcoming'|'due_today'|'overdue'|'paid'|'paid_off', isCurrentPeriodPaid: boolean, daysOverdue: number, daysRemaining: number, nextDueDate: string, periodKey: string }}
 */
export const getPaymentStatus = (loan, payments = [], relativeDate = new Date()) => {
  if (!loan) {
    return {
      status: 'upcoming',
      isCurrentPeriodPaid: false,
      daysOverdue: 0,
      daysRemaining: 0,
      nextDueDate: formatDateISO(new Date()),
      periodKey: 'loan_none',
    };
  }

  // Paid-off / Archived loans
  if (loan.status === 'archived' || Number(loan.currentOutstandingPrincipal) <= 0) {
    return {
      status: 'paid_off',
      isCurrentPeriodPaid: true,
      daysOverdue: 0,
      daysRemaining: 0,
      nextDueDate: '',
      periodKey: getPaymentPeriodKey(loan.id, relativeDate),
    };
  }

  const refDate = relativeDate instanceof Date ? relativeDate : (parseLocalDateStr(relativeDate) || new Date(NaN));
  const todayStr = formatDateISO(refDate);
  const effectiveDueDay = getLoanDueDay(loan);
  const paidMonths = getPaidMonths(loan, Array.isArray(payments) ? payments : []);

  // 1. Evaluate target due date
  let targetDueDateStr = toLocalDateKey(loan.nextEmiDate);
  if (!targetDueDateStr || targetDueDateStr <= todayStr) {
    const firstTracked = getFirstTrackedMonth(loan);
    const thisMonth = Math.max(toMonthNumber(todayStr), firstTracked ?? 0);
    // Last month's EMI stays overdue until it is recorded or this month's is
    const isLastMonthOverdue = !paidMonths.has(thisMonth)
      && isMissedMonth(thisMonth - 1, paidMonths, firstTracked);
    targetDueDateStr = getDueDateOfMonth(effectiveDueDay, isLastMonthOverdue ? thisMonth - 1 : thisMonth);
  }

  const currentPeriodKey = getPaymentPeriodKey(loan.id, targetDueDateStr);
  const isCurrentSatisfied = paidMonths.has(toMonthNumber(targetDueDateStr));
  const daysUntilDue = getDaysBetween(targetDueDateStr, todayStr);

  if (!isCurrentSatisfied) {
    if (daysUntilDue < 0) {
      // Due date has passed and is unpaid -> OVERDUE
      return {
        status: 'overdue',
        isCurrentPeriodPaid: false,
        daysOverdue: -daysUntilDue,
        daysRemaining: 0,
        nextDueDate: targetDueDateStr,
        periodKey: currentPeriodKey,
      };
    } else if (daysUntilDue === 0) {
      // Due date is TODAY
      return {
        status: 'due_today',
        isCurrentPeriodPaid: false,
        daysOverdue: 0,
        daysRemaining: 0,
        nextDueDate: targetDueDateStr,
        periodKey: currentPeriodKey,
      };
    } else {
      // Due date is in future -> UPCOMING
      return {
        status: 'upcoming',
        isCurrentPeriodPaid: false,
        daysOverdue: 0,
        daysRemaining: daysUntilDue,
        nextDueDate: targetDueDateStr,
        periodKey: currentPeriodKey,
      };
    }
  }

  // 2. Current target period is satisfied -> check next month's due date
  const nextMonth = toMonthNumber(targetDueDateStr) + 1;
  const nextMonthDueDate = getDueDateOfMonth(effectiveDueDay, nextMonth);
  const nextPeriodKey = getPaymentPeriodKey(loan.id, nextMonthDueDate);
  const isNextSatisfied = paidMonths.has(nextMonth);

  if (isNextSatisfied) {
    return {
      status: 'paid',
      isCurrentPeriodPaid: true,
      daysOverdue: 0,
      daysRemaining: 0,
      nextDueDate: targetDueDateStr,
      periodKey: currentPeriodKey,
    };
  }

  return {
    status: 'upcoming',
    isCurrentPeriodPaid: true,
    daysOverdue: 0,
    daysRemaining: getDaysBetween(nextMonthDueDate, todayStr),
    nextDueDate: nextMonthDueDate,
    periodKey: nextPeriodKey,
  };
};

/**
 * Computes exact reminder Date object based on due date, lead days, and time.
 * @param {string} dueDateStr - YYYY-MM-DD
 * @param {number} [reminderDaysBefore=3]
 * @param {string} [reminderTimeStr='09:00'] - HH:mm
 * @returns {Date} Scheduled Date object
 */
export const getReminderDate = (dueDateStr, reminderDaysBefore = 3, reminderTimeStr = '09:00') => {
  const [year, month, day] = dueDateStr.split('-').map((v) => parseInt(v, 10));
  const [hours, minutes] = (reminderTimeStr || '09:00').split(':').map((v) => parseInt(v, 10));

  const targetDate = new Date(year, month - 1, day, isNaN(hours) ? 9 : hours, minutes || 0, 0);
  targetDate.setDate(targetDate.getDate() - (Number(reminderDaysBefore) || 0));

  return targetDate;
};
