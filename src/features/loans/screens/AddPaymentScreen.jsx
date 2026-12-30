import { View, StyleSheet } from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import { ArrowLeft } from 'lucide-react-native';
import ScreenContainer from '../../../components/containers/ScreenContainer';
import AppHeader from '../../../components/navigation/AppHeader';
import AppText from '../../../components/common/AppText';
import { selectLoanProfileById, updateLoanProfile } from '../../../store/slices/loanProfilesSlice';
import { selectPaymentsForLoan } from '../../../store/slices/loanPaymentsSlice';
import { selectRateRevisionsByLoanId } from '../../../store/slices/loanRateRevisionsSlice';
import { saveLoanPayment } from '../../../store/thunks/loanLedgerThunks';
import { useLoanPaymentForm } from '../hooks/useLoanPaymentForm';
import LoanPaymentForm from '../components/LoanPaymentForm';
import { PAYMENT_TYPES } from '../constants/loanPaymentConstants';
import { formatCurrency } from '../../../utils/financeFormatters';
import reviewPromptService from '../../../services/reviewPromptService';
import AppAlert from '../../../services/appAlert';

export const AddPaymentScreen = ({ route, navigation }) => {
  const dispatch = useDispatch();

  const loanId = route?.params?.loanId;
  const loan = useSelector((state) => selectLoanProfileById(state, loanId));
  const payments = useSelector((state) => selectPaymentsForLoan(state, loanId));
  const rateRevisions = useSelector((state) => selectRateRevisionsByLoanId(state, loanId));

  const initialValues = {
    loanId,
    ...(route?.params?.initialValues || {}),
  };

  const form = useLoanPaymentForm({
    initialValues,
    currentLoanOutstanding: loan?.currentOutstandingPrincipal || 0,
    annualInterestRate: loan?.annualInterestRate || 0,
    setEmiAmount: loan?.emiAmount || 0,
    loan,
    payments,
    rateRevisions,
  });

  if (!loan) {
    return (
      <ScreenContainer
        header={
          <AppHeader
            title="Record Payment"
            leftAction={{ icon: ArrowLeft, onPress: () => navigation.goBack() }}
          />
        }
      >
        <View style={styles.notFound}>
          <AppText variant="bodyMedium">Target loan profile not found.</AppText>
        </View>
      </ScreenContainer>
    );
  }

  // Recording a payment is a good moment to ask for a rating (after the confirmation closes)
  const closeAfterRecording = () => {
    navigation.goBack();
    reviewPromptService.recordPositiveMoment('payment_recorded');
  };

  const handleSavePayment = () => {
    if (!form.validate()) return;

    const payload = form.getPaymentPayload();
    const { payment, newBalance, termUpdates } = dispatch(saveLoanPayment({ loanId: loan.id, payment: payload }));

    // Check full settlement completion prompt
    if (payload.paymentType === PAYMENT_TYPES.FULL_PAYMENT && newBalance === 0) {
      AppAlert.alert(
        'Mark Loan Paid Off?',
        `You recorded a full payment for ${loan.name}. Would you like to mark this loan as completed?`,
        [
          {
            text: 'Keep Active',
            onPress: () => {
              AppAlert.success('Payment Recorded', 'Payment has been added to loan history.');
              closeAfterRecording();
            },
          },
          {
            text: 'Mark Completed',
            style: 'default',
            onPress: () => {
              dispatch(
                updateLoanProfile({
                  id: loan.id,
                  currentOutstandingPrincipal: 0,
                  status: 'archived',
                })
              );
              AppAlert.success('Loan Completed', `${loan.name} has been marked paid off.`);
              closeAfterRecording();
            },
          },
        ]
      );
    } else {
      const formattedPaid = formatCurrency(payment.paymentAmount);
      const formattedBal = formatCurrency(newBalance);
      const sourceText = payment.balanceSource === 'bank_confirmed' ? 'Bank Confirmed' : 'LoanPilot Estimate';

      let detailMsg = `${formattedPaid} recorded successfully.\nNew Balance: ${formattedBal} (${sourceText}).`;
      if (termUpdates.emiAmount) {
        detailMsg += `\nNew Monthly EMI: ${formatCurrency(termUpdates.emiAmount)}`;
      } else if (termUpdates.remainingTenure) {
        detailMsg += `\nNew Remaining Tenure: ${termUpdates.remainingTenure.value} ${termUpdates.remainingTenure.unit}`;
      }

      AppAlert.success(
        'Payment Recorded',
        detailMsg,
        [{ text: 'OK', onPress: closeAfterRecording }]
      );
    }
  };

  return (
    <ScreenContainer
      bottomAd
      scrollable
      header={
        <AppHeader
          title="Record Payment"
          subtitle={loan.name}
          leftAction={{ icon: ArrowLeft, onPress: () => navigation.goBack(), accessibilityLabel: 'Go back' }}
        />
      }
      useSafeAreaTop={false}
      useSafeAreaBottom={true}
      contentContainerStyle={styles.contentContainer}
    >
      <LoanPaymentForm
        form={form}
        onSave={handleSavePayment}
        onCancel={() => navigation.goBack()}
        currentLoanOutstanding={loan.currentOutstandingPrincipal}
      />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  contentContainer: {
    paddingTop: 12,
    paddingBottom: 40,
  },
  notFound: {
    padding: 32,
    alignItems: 'center',
  },
});

export default AddPaymentScreen;
