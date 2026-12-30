import {
  parseISO,
  differenceInCalendarDays,
  format,
  isValid,
  startOfDay,
} from 'date-fns';

/**
 * Formats a Date as YYYY-MM-DD in the device's own time zone.
 * `toISOString()` gives the UTC day, which is yesterday in India before 5:30 AM and
 * tomorrow in the US in the evening.
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export const toLocalDateString = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Local calendar day (YYYY-MM-DD) of a date-only string or a full timestamp.
 * @param {string|Date|null} value
 * @returns {string|null}
 */
export const toLocalDateKey = (value) => {
  if (!value) return null;
  if (typeof value === 'string' && !value.includes('T')) {
    const local = parseLocalDateStr(value);
    return local && isValid(local) ? toLocalDateString(local) : null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return isValid(date) ? toLocalDateString(date) : null;
};

/**
 * Parses a date string as a day in the device's own time zone.
 * @param {string|Date} dateString
 * @returns {Date|null}
 */
export const parseLocalDateStr = (dateString) => {
  if (!dateString) return null;
  if (dateString instanceof Date) return dateString;
  const clean = String(dateString).split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
      return new Date(y, m, d);
    }
  }
  const parsed = parseISO(dateString);
  return isValid(parsed) ? parsed : null;
};

/**
 * Calculates next EMI status based on target date vs reference date.
 * @param {string|Date} nextEmiDate
 * @param {Date} [referenceDate=new Date()]
 * @returns {Object} { nextEmiDate, daysUntilPayment, isDueToday, isPastDue, isUpcoming, formattedDate }
 */
export const getNextEmiInfo = (nextEmiDate, referenceDate = new Date()) => {
  if (!nextEmiDate) {
    return {
      nextEmiDate: null,
      daysUntilPayment: 0,
      isDueToday: false,
      isPastDue: false,
      isUpcoming: false,
      formattedDate: 'N/A',
    };
  }

  const targetDate = parseLocalDateStr(nextEmiDate);
  if (!targetDate || !isValid(targetDate)) {
    return {
      nextEmiDate: null,
      daysUntilPayment: 0,
      isDueToday: false,
      isPastDue: false,
      isUpcoming: false,
      formattedDate: 'Invalid date',
    };
  }

  const refStart = startOfDay(referenceDate);
  const targetStart = startOfDay(targetDate);
  const daysUntilPayment = differenceInCalendarDays(targetStart, refStart);

  const isDueToday = daysUntilPayment === 0;
  const isPastDue = daysUntilPayment < 0;
  const isUpcoming = daysUntilPayment > 0;

  let formattedDate = '';
  try {
    formattedDate = format(targetDate, 'dd MMM yyyy');
  } catch (e) {
    formattedDate = String(nextEmiDate);
  }

  const y = targetDate.getFullYear();
  const m = String(targetDate.getMonth() + 1).padStart(2, '0');
  const d = String(targetDate.getDate()).padStart(2, '0');

  return {
    nextEmiDate: `${y}-${m}-${d}`,
    daysUntilPayment,
    isDueToday,
    isPastDue,
    isUpcoming,
    formattedDate,
  };
};

/**
 * Formats ISO date string to localized display string.
 * @param {string} dateString
 * @param {string} [pattern='dd MMM yyyy']
 * @returns {string}
 */
export const formatLoanDate = (dateString, pattern = 'dd MMM yyyy') => {
  if (!dateString) return 'N/A';
  try {
    const d = parseLocalDateStr(dateString);
    return d && isValid(d) ? format(d, pattern) : String(dateString);
  } catch (e) {
    return String(dateString);
  }
};
