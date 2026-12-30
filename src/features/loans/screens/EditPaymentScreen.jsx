import { View, StyleSheet } from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import { ArrowLeft, Trash2 } from 'lucide-react-native';
import ScreenContainer from '../../../components/containers/ScreenContainer';
import AppHeader from '../../../components/navigation/AppHeader';
import AppText from '../../../components/common/AppText';
import { selectLoanProfileById } from '../../../store/slices/loanProfilesSlice';
import { selectLoanPaymentById, selectPaymentsForLoan } from '../../../store/slices/loanPaymentsSlice';
import { selectRateRevisionsByLoanId } from '../../../store/slices/loanRateRevisionsSlice';
import { deleteLoanPaymentWithRecalculation, saveLoanPayment } from '../../../store/thunks/loanLedgerThunks';
import { useLoanPaymentForm } from '../hooks/useLoanPaymentForm';
import LoanPaymentForm from '../components/LoanPaymentForm';
import { describeTermsChange } from '../utils/loanTermsMessages';
import AppAlert from '../../../services/appAlert';

export const EditPaymentScreen = ({ route, navigation }) => {
  const dispatch = useDispatch();

  const paymentId = route?.params?.paymentId;
  const existingPayment = useSelector((state) => selectLoanPaymentById(state, paymentId));
  const loan = useSelector((state) => selectLoanProfileById(state, existingPayment?.loanId));
  const payments = useSelector((state) => selectPaymentsForLoan(state, loan?.id));
  const rateRevisions = useSelector((state) => selectRateRevisionsByLoanId(state, loan?.id));

  const form = useLoanPaymentForm({
    initialValues: existingPayment || {},
    currentLoanOutstanding: loan?.currentOutstandingPrincipal || 0,
    annualInterestRate: loan?.annualInterestRate || 0,
    setEmiAmount: loan?.emiAmount || 0,
    loan,
    payments,
    rateRevisions,
  });

  if (!existingPayment || !loan) {
    return (
      <ScreenContainer
        header={
          <AppHeader
            title="Edit Payment"
            leftAction={{ icon: ArrowLeft, onPress: () => navigation.goBack() }}
          />
        }
      >
        <View style={styles.notFound}>
          <AppText variant="bodyMedium">Payment record not found.</AppText>
        </View>
      </ScreenContainer>
    );
  }

  const handleUpdatePayment = () => {
    if (!form.validate()) return;

    const plan = dispatch(saveLoanPayment({ loanId: loan.id, payment: form.getPaymentPayload() }));

    AppAlert.success('Payment Updated', ['Payment record updated successfully.', describeTermsChange(plan)].filter(Boolean).join('\n'));
    navigation.goBack();
  };

  const handleDeletePayment = () => {
    AppAlert.alert(
      'Delete Payment?',
      'This will remove the payment from your loan history and recalculate the estimated outstanding balance.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Payment',
          style: 'destructive',
          onPress: () => {
            const plan = dispatch(deleteLoanPaymentWithRecalculation({ paymentId: existingPayment.id, loan }));
            AppAlert.success('Payment Deleted', ['Payment deleted and balance recalculated.', describeTermsChange(plan)].filter(Boolean).join('\n'));
            navigation.goBack();
          },
        },
      ]
    );
  };

  return (
    <ScreenContainer
      bottomAd
      scrollable
      header={
        <AppHeader
          title="Edit Payment"
          subtitle={loan.name}
          leftAction={{ icon: ArrowLeft, onPress: () => navigation.goBack(), accessibilityLabel: 'Go back' }}
          rightAction={{ icon: Trash2, onPress: handleDeletePayment, accessibilityLabel: 'Delete payment' }}
        />
      }
      useSafeAreaTop={false}
      useSafeAreaBottom={true}
      contentContainerStyle={styles.contentContainer}
    >
      <LoanPaymentForm
        form={form}
        onSave={handleUpdatePayment}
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

export default EditPaymentScreen;
