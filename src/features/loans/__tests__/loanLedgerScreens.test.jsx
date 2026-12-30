import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { configureStore } from '@reduxjs/toolkit';
import rootReducer from '../../../store/rootReducer';
import { addLoanProfile, selectLoanProfileById } from '../../../store/slices/loanProfilesSlice';
import AddPaymentScreen from '../screens/AddPaymentScreen';
import EditPaymentScreen from '../screens/EditPaymentScreen';
import AddRateRevisionScreen from '../screens/AddRateRevisionScreen';
import EditRateRevisionScreen from '../screens/EditRateRevisionScreen';
import LoanPrepaymentSimulatorScreen from '../screens/LoanPrepaymentSimulatorScreen';
import ManualBalanceUpdateModal from '../screens/ManualBalanceUpdateModal';
import LoanPaymentForm from '../components/LoanPaymentForm';
import MoneyInput from '../../../components/forms/MoneyInput';
import PrimaryButton from '../../../components/buttons/PrimaryButton';
import AppHeader from '../../../components/navigation/AppHeader';
import AppAlert from '../../../services/appAlert';
import { createLoanProfile } from '../types/loanProfileTypes';

jest.mock('../../../components/ads/AdPlacement', () => () => null);

const LOAN_ID = 'loan_1';
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const navigation = { goBack: jest.fn(), navigate: jest.fn(), addListener: jest.fn(() => jest.fn()) };
let store;
let trees;

const createLoan = (values = {}) => createLoanProfile({
  id: LOAN_ID, name: 'Home Loan', originalPrincipal: 5000000, currentOutstandingPrincipal: 5000000,
  annualInterestRate: 8.5, emiAmount: 43391, loanStartDate: '2026-01-01', ...values,
});
const open = (Screen, params) => {
  let tree;
  act(() => {
    tree = renderer.create(
      <SafeAreaProvider initialMetrics={metrics}>
        <Provider store={store}><Screen navigation={navigation} route={{ params }} /></Provider>
      </SafeAreaProvider>
    );
  });
  trees.push(tree);
  return tree.root;
};
const getLoan = () => selectLoanProfileById(store.getState(), LOAN_ID);
const getForm = (root) => root.findByType(LoanPaymentForm).props.form;
const pressDelete = (root) => {
  act(() => root.findByType(AppHeader).props.rightAction.onPress());
  const buttons = AppAlert.alert.mock.calls.pop()[2];
  act(() => buttons.find((b) => b.style === 'destructive').onPress());
};

beforeEach(() => {
  trees = [];
  jest.spyOn(AppAlert, 'alert').mockImplementation(() => {});
  jest.spyOn(AppAlert, 'success').mockImplementation(() => {});
  store = configureStore({ reducer: rootReducer });
  store.dispatch(addLoanProfile(createLoan()));
});

afterEach(() => {
  trees.forEach((tree) => act(() => tree.unmount()));
  jest.restoreAllMocks();
});

it('records, edits and deletes a prepayment that lowers the EMI', () => {
  const add = open(AddPaymentScreen, { loanId: LOAN_ID, initialValues: { paymentType: 'prepayment', amount: 1000000 } });
  act(() => getForm(add).setPrepaymentStrategy('reduce_emi'));
  act(() => add.findByType(LoanPaymentForm).props.onSave());
  expect(getLoan().currentOutstandingPrincipal).toBe(4000000);
  expect(getLoan().emiAmount).toBeLessThan(35000);
  expect(AppAlert.success.mock.calls[0][1]).toContain('New Monthly EMI');

  const [payment] = store.getState().loanPayments.payments;
  const edit = open(EditPaymentScreen, { paymentId: payment.id });
  act(() => getForm(edit).setExactNewEmi('34000'));
  act(() => edit.findByType(LoanPaymentForm).props.onSave());
  expect(getLoan().emiAmount).toBe(34000);

  pressDelete(open(EditPaymentScreen, { paymentId: payment.id }));
  expect(getLoan()).toMatchObject({ currentOutstandingPrincipal: 5000000, emiAmount: 43391 });
  expect(store.getState().loanPayments.payments).toHaveLength(0);
});

it('logs a rate revision, changes it and deletes it again', () => {
  const getRateField = (root) => root.findAll((n) => /Interest Rate/i.test(n.props.label || '') && n.props.onChangeText)[0];
  const save = (root) => act(() => root.findAllByType(PrimaryButton)[0].props.onPress());

  const add = open(AddRateRevisionScreen, { loanId: LOAN_ID });
  act(() => getRateField(add).props.onChangeText('9.5'));
  save(add);
  const raisedEmi = getLoan().emiAmount;
  expect(getLoan().annualInterestRate).toBe(9.5);
  expect(raisedEmi).toBeGreaterThan(43391);

  const [revision] = store.getState().loanRateRevisions.revisions;
  const params = { loanId: LOAN_ID, revisionId: revision.id };
  const edit = open(EditRateRevisionScreen, params);
  act(() => getRateField(edit).props.onChangeText('9'));
  save(edit);
  expect(getLoan().annualInterestRate).toBe(9);
  expect(getLoan().emiAmount).toBeLessThan(raisedEmi);
  expect(store.getState().loanRateRevisions.revisions[0].previousRate).toBe(8.5);

  pressDelete(open(EditRateRevisionScreen, params));
  expect(getLoan()).toMatchObject({ annualInterestRate: 8.5, emiAmount: 43391 });
});

it('explains an EMI below the interest in the simulator', () => {
  store = configureStore({ reducer: rootReducer });
  store.dispatch(addLoanProfile(createLoan({ emiAmount: 30000 })));
  const root = open(LoanPrepaymentSimulatorScreen, { loanId: LOAN_ID });
  const texts = root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children);
  expect(texts.some((t) => t.includes('does not cover the monthly interest'))).toBe(true);
  expect(texts.join(' ')).not.toMatch(/undefined|NaN/);
});

it('offers the current balance each time the bank balance dialog opens', () => {
  const render = (visible, balance) => (
    <Provider store={store}>
      <ManualBalanceUpdateModal
        visible={visible}
        onClose={jest.fn()}
        loan={createLoan({ currentOutstandingPrincipal: balance })}
      />
    </Provider>
  );
  let tree;
  act(() => { tree = renderer.create(render(false, 5000000)); });
  trees.push(tree);
  act(() => tree.update(render(false, 4000000)));
  act(() => tree.update(render(true, 4000000)));
  expect(tree.root.findByType(MoneyInput).props.value).toBe(4000000);

  act(() => tree.root.findByType(MoneyInput).props.onChangeValue(3900000));
  act(() => tree.update(render(false, 4000000)));
  act(() => tree.update(render(true, 4000000)));
  expect(tree.root.findByType(MoneyInput).props.value).toBe(4000000);
});
