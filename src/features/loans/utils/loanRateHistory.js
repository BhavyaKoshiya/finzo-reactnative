import { toLocalDateKey } from './loanDateUtils';

const toPositive = (value) => {
  const num = Number(value);
  return !isNaN(num) && num > 0 ? num : null;
};

const toTime = (value) => {
  const time = value ? new Date(value).getTime() : NaN;
  return isNaN(time) ? null : time;
};

/**
 * Sorts rate revisions by the date they took effect, oldest first.
 * @param {Array} revisions
 * @param {string} [loanId]
 * @returns {Array}
 */
export const sortRevisionsByEffectiveDate = (revisions = [], loanId = null) => {
  if (!Array.isArray(revisions)) return [];
  return revisions
    .filter((r) => r && toLocalDateKey(r.effectiveDate) && (!loanId || r.loanId === loanId))
    .sort((a, b) => {
      const byDate = toLocalDateKey(a.effectiveDate).localeCompare(toLocalDateKey(b.effectiveDate));
      return byDate !== 0 ? byDate : (toTime(a.createdAt) || 0) - (toTime(b.createdAt) || 0);
    });
};

/**
 * Finds the revision whose rate applied on a given day (null before the first revision).
 * @param {Array} revisions
 * @param {string} date
 * @param {string} [loanId]
 * @returns {Object|null}
 */
export const getRevisionInEffect = (revisions, date, loanId = null) => {
  const dateKey = toLocalDateKey(date);
  if (!dateKey) return null;
  const effective = sortRevisionsByEffectiveDate(revisions, loanId)
    .filter((r) => toLocalDateKey(r.effectiveDate) <= dateKey);
  return effective[effective.length - 1] || null;
};

/**
 * Finds the revision whose rate applied to a payment. A payment recorded earlier on the day the
 * rate changed keeps the old rate: its interest had built up before the change.
 * @param {Array} revisions
 * @param {Object} payment
 * @returns {Object|null}
 */
export const getRevisionForPayment = (revisions, payment) => {
  const paidOn = toLocalDateKey(payment?.paymentDate);
  const recordedAt = toTime(payment?.createdAt);
  const isRecordedBefore = (revision) => (
    toLocalDateKey(revision.effectiveDate) === paidOn
    && recordedAt !== null
    && recordedAt < (toTime(revision.createdAt) || 0)
  );
  return getRevisionInEffect(sortRevisionsByEffectiveDate(revisions).filter((r) => !isRecordedBefore(r)), paidOn);
};

/**
 * Annual interest rate that applied to a payment. A rate change must only affect payments
 * made from its effective date onwards; earlier ones keep the rate they were paid at.
 * @param {Object} params
 * @param {Object} params.loan
 * @param {Array} [params.rateRevisions=[]]
 * @param {Object} params.payment
 * @returns {number}
 */
export const getRateForPayment = ({ loan, rateRevisions = [], payment }) => {
  const loanRate = Number(loan?.annualInterestRate) || 0;
  const recordedRate = toPositive(payment?.calculationSnapshot?.annualRate);
  const revisions = sortRevisionsByEffectiveDate(rateRevisions, loan?.id);

  if (revisions.length === 0) return recordedRate ?? loanRate;

  const inEffect = getRevisionForPayment(revisions, payment);
  if (!inEffect) return toPositive(revisions[0].previousRate) ?? recordedRate ?? loanRate;

  const newRate = toPositive(inEffect.newRate) ?? loanRate;
  const isLatest = inEffect === revisions[revisions.length - 1];
  if (isLatest && newRate !== loanRate) {
    // The rate was changed on the loan itself after this revision was logged
    const paymentTime = toTime(payment?.createdAt);
    const revisionTime = toTime(inEffect.createdAt);
    if (paymentTime !== null && revisionTime !== null && paymentTime > revisionTime) {
      return recordedRate ?? loanRate;
    }
  }
  return newRate;
};
