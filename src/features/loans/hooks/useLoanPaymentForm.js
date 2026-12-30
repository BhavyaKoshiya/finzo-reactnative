import { useState, useMemo } from 'react';
import { differenceInCalendarDays } from 'date-fns';
import { validateLoanPaymentInput } from '../utils/loanPaymentValidation';
import { createLoanPayment } from '../types/loanPaymentTypes';
import { PAYMENT_TYPES, BALANCE_SOURCES, PREPAYMENT_STRATEGIES } from '../constants/loanPaymentConstants';
import { createPaymentPreview } from '../utils/paymentBalanceUtils';
import { parseLocalDateStr, toLocalDateString } from '../utils/loanDateUtils';

export const useLoanPaymentForm = ({
  initialValues = {},
  currentLoanOutstanding = 0,
  annualInterestRate = 0,
  setEmiAmount = 0,
  loan = null,
  payments = [],
  rateRevisions = [],
} = {}) => {
  const isEditMode = Boolean(initialValues && initialValues.id);

  // Normalize initial payment type
  const initialType = initialValues.paymentType || PAYMENT_TYPES.REGULAR_EMI;
  const defaultInitialAmount = initialValues.amount !== undefined && initialValues.amount !== null
    ? initialValues.amount
    : (initialType === PAYMENT_TYPES.REGULAR_EMI && setEmiAmount > 0 ? setEmiAmount : '');

  const [loanId, setLoanId] = useState(initialValues.loanId || loan?.id || '');
  const [paymentType, setPaymentType] = useState(initialType);
  const [useScheduledEmi, setUseScheduledEmi] = useState(
    initialType === PAYMENT_TYPES.REGULAR_EMI && setEmiAmount > 0 && String(defaultInitialAmount) === String(setEmiAmount)
  );
  const [amount, setAmount] = useState(defaultInitialAmount);
  const [prepaymentStrategy, setPrepaymentStrategy] = useState(
    initialValues.prepaymentStrategy || PREPAYMENT_STRATEGIES.REDUCE_TENURE
  );
  const [brokenPeriodInterest, setBrokenPeriodInterest] = useState(
    initialValues.brokenPeriodInterest !== undefined && initialValues.brokenPeriodInterest !== null
      ? initialValues.brokenPeriodInterest
      : ''
  );
  const [exactNewEmi, setExactNewEmi] = useState(
    initialValues.exactNewEmi !== undefined && initialValues.exactNewEmi !== null
      ? String(initialValues.exactNewEmi)
      : ''
  );
  const [exactNewTenureMonths, setExactNewTenureMonths] = useState(
    initialValues.exactNewTenureMonths !== undefined && initialValues.exactNewTenureMonths !== null
      ? String(initialValues.exactNewTenureMonths)
      : ''
  );
  const [paymentDate, setPaymentDate] = useState(initialValues.paymentDate || toLocalDateString());
  const [dueDate, setDueDate] = useState(initialValues.dueDate || '');

  // Actual bank statement values (optional). LoanPilot's own estimates never go in here.
  const [actualInterest, setActualInterest] = useState(initialValues.actualInterest ?? '');
  const [actualPrincipal, setActualPrincipal] = useState(initialValues.actualPrincipal ?? '');
  const [actualClosingBalance, setActualClosingBalance] = useState(
    initialValues.actualClosingBalance !== undefined && initialValues.actualClosingBalance !== null ? initialValues.actualClosingBalance : ''
  );
  const [isBankConfirmed, setIsBankConfirmed] = useState(
    initialValues.balanceSource === BALANCE_SOURCES.BANK_CONFIRMED
  );

  const [feesAmount, setFeesAmount] = useState(
    initialValues.feesAmount !== undefined && initialValues.feesAmount !== null
      ? initialValues.feesAmount
      : (initialValues.penaltyAmount !== undefined && initialValues.penaltyAmount !== null ? initialValues.penaltyAmount : '')
  );
  const [penaltyAmount, setPenaltyAmount] = useState(
    initialValues.penaltyAmount !== undefined && initialValues.penaltyAmount !== null
      ? initialValues.penaltyAmount
      : (initialValues.feesAmount !== undefined && initialValues.feesAmount !== null ? initialValues.feesAmount : '')
  );
  const [penaltyReason, setPenaltyReason] = useState(
    initialValues.penaltyReason || ''
  );

  // Late payment detection based on paymentDate vs dueDate
  const timelinessInfo = useMemo(() => {
    if (!dueDate || !paymentDate) {
      return { isLate: false, daysLate: 0 };
    }
    try {
      const diffDays = differenceInCalendarDays(parseLocalDateStr(paymentDate), parseLocalDateStr(dueDate));
      return {
        isLate: diffDays > 0,
        daysLate: Math.max(0, diffDays),
      };
    } catch {
      return { isLate: false, daysLate: 0 };
    }
  }, [dueDate, paymentDate]);

  // Sync feesAmount and penaltyAmount
  const handlePenaltyAmountChange = (val) => {
    setPenaltyAmount(val);
    setFeesAmount(val);
  };

  const handleFeesAmountChange = (val) => {
    setFeesAmount(val);
    setPenaltyAmount(val);
  };

  const [note, setNote] = useState(initialValues.note || '');
  const [errors, setErrors] = useState({});
  const [warnings, setWarnings] = useState({});

  const existingPayment = isEditMode ? initialValues : null;

  // Dynamic preview calculation
  const preview = useMemo(() => {
    const isPrepayment = paymentType === PAYMENT_TYPES.PREPAYMENT;
    return createPaymentPreview({
      loan: loan || { id: loanId, annualInterestRate, currentOutstandingPrincipal: currentLoanOutstanding },
      payments,
      rateRevisions,
      paymentType,
      amount,
      paymentDate,
      userPrincipal: actualPrincipal,
      actualInterest,
      brokenPeriodInterest: isPrepayment ? brokenPeriodInterest : null,
      existingPayment,
    });
  }, [
    loan,
    loanId,
    annualInterestRate,
    currentLoanOutstanding,
    payments,
    rateRevisions,
    paymentType,
    amount,
    paymentDate,
    actualPrincipal,
    actualInterest,
    brokenPeriodInterest,
    existingPayment,
  ]);

  const validate = () => {
    const res = validateLoanPaymentInput({
      loanId,
      amount,
      paymentDate,
      dueDate,
      paymentType,
      principalAmount: actualPrincipal,
      interestAmount: actualInterest,
      feesAmount,
      note,
    });
    setErrors(res.errors);
    setWarnings(res.warnings);
    return res.isValid;
  };

  const getPaymentPayload = () => {
    const isPrepayment = paymentType === PAYMENT_TYPES.PREPAYMENT;
    const toOptionalNumber = (value) => (value !== '' && value !== null && value !== undefined ? Number(value) : null);
    const toPositiveNumber = (value) => (Number(value) > 0 ? Number(value) : null);

    // Ticking "this is my bank's balance" without typing one confirms the balance on screen
    const enteredClosing = toOptionalNumber(actualClosingBalance);
    const confirmedClosing = enteredClosing === null && isBankConfirmed ? preview.estimatedClosingBalance : enteredClosing;
    const penalty = toOptionalNumber(penaltyAmount) ?? toOptionalNumber(feesAmount);

    return createLoanPayment({
      id: initialValues.id,
      schemaVersion: initialValues.schemaVersion,
      loanId,
      amount: Number(amount) || 0,
      paymentDate,
      dueDate: dueDate || null,
      paymentType,
      principalAmount: preview.estimatedPrincipal,
      interestAmount: preview.estimatedInterest,
      actualPrincipal: toOptionalNumber(actualPrincipal),
      actualInterest: toOptionalNumber(actualInterest),
      feesAmount: penalty,
      penaltyAmount: penalty,
      penaltyReason: penaltyReason || (timelinessInfo.isLate ? 'late_payment' : null),
      isLatePayment: timelinessInfo.isLate,
      daysLate: timelinessInfo.daysLate,
      // A payment the confirmed bank balance already includes has no balances of its own
      outstandingBefore: preview.isAlreadyReflected ? (existingPayment?.outstandingBefore ?? null) : preview.openingBalance,
      outstandingAfter: preview.isAlreadyReflected ? (existingPayment?.outstandingAfter ?? null) : preview.estimatedClosingBalance,
      actualClosingBalance: confirmedClosing,
      balanceSource: confirmedClosing !== null ? BALANCE_SOURCES.BANK_CONFIRMED : BALANCE_SOURCES.ESTIMATED,
      calculationSnapshot: {
        annualRate: preview.annualRate,
        interestMethod: 'monthly_reducing',
        openingBalance: preview.openingBalance,
        estimatedInterest: preview.estimatedInterest,
        estimatedPrincipal: preview.estimatedPrincipal,
        estimatedClosingBalance: preview.estimatedClosingBalance,
      },
      prepaymentStrategy: isPrepayment ? prepaymentStrategy : null,
      brokenPeriodInterest: isPrepayment ? toPositiveNumber(brokenPeriodInterest) : null,
      exactNewEmi: isPrepayment ? toPositiveNumber(exactNewEmi) : null,
      exactNewTenureMonths: isPrepayment ? toPositiveNumber(exactNewTenureMonths) : null,
      loanTerms: initialValues.loanTerms || null,
      note,
      createdAt: initialValues.createdAt,
      updatedAt: new Date().toISOString(),
    });
  };

  const handlePaymentTypeChange = (type) => {
    setPaymentType(type);

    if (type === PAYMENT_TYPES.REGULAR_EMI && setEmiAmount > 0) {
      setAmount(setEmiAmount);
      setUseScheduledEmi(true);
    } else {
      setUseScheduledEmi(false);
    }

    // Reset prepayment-specific fields when switching away from prepayment
    if (type !== PAYMENT_TYPES.PREPAYMENT) {
      setPrepaymentStrategy(PREPAYMENT_STRATEGIES.REDUCE_TENURE);
      setBrokenPeriodInterest('');
      setExactNewEmi('');
      setExactNewTenureMonths('');
    }
  };

  const handleAmountChange = (val) => {
    setAmount(val);
    if (setEmiAmount > 0 && String(val) !== String(setEmiAmount)) {
      setUseScheduledEmi(false);
    }
  };

  const handleUseScheduledEmiToggle = (checked) => {
    setUseScheduledEmi(checked);
    if (checked && setEmiAmount > 0) {
      setPaymentType(PAYMENT_TYPES.REGULAR_EMI);
      setAmount(setEmiAmount);
    }
  };

  const handleQuickFillEmi = () => {
    if (setEmiAmount > 0) {
      setPaymentType(PAYMENT_TYPES.REGULAR_EMI);
      setAmount(setEmiAmount);
      setUseScheduledEmi(true);
    }
  };

  return {
    isEditMode,
    loanId,
    setLoanId,
    amount,
    setAmount: handleAmountChange,
    useScheduledEmi,
    setUseScheduledEmi: handleUseScheduledEmiToggle,
    paymentDate,
    setPaymentDate,
    dueDate,
    setDueDate,
    paymentType,
    setPaymentType: handlePaymentTypeChange,
    prepaymentStrategy,
    setPrepaymentStrategy,
    brokenPeriodInterest,
    setBrokenPeriodInterest,
    exactNewEmi,
    setExactNewEmi,
    exactNewTenureMonths,
    setExactNewTenureMonths,
    actualInterest,
    setActualInterest,
    actualPrincipal,
    setActualPrincipal,
    actualClosingBalance,
    setActualClosingBalance,
    isBankConfirmed,
    setIsBankConfirmed,
    feesAmount,
    setFeesAmount: handleFeesAmountChange,
    penaltyAmount,
    setPenaltyAmount: handlePenaltyAmountChange,
    penaltyReason,
    setPenaltyReason,
    isLatePayment: timelinessInfo.isLate,
    daysLate: timelinessInfo.daysLate,
    setEmiAmount,
    handleQuickFillEmi,
    preview,
    note,
    setNote,
    errors,
    warnings,
    validate,
    getPaymentPayload,
  };
};
