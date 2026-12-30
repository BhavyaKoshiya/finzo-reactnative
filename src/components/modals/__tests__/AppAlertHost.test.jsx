import React from 'react';
import { Modal, Platform } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import rootReducer from '../../../store/rootReducer';
import { setThemeMode } from '../../../store/slices/settingsSlice';
import { darkColors, lightColors } from '../../../theme/colors';
import AppAlert from '../../../services/appAlert';
import PrimaryButton from '../../buttons/PrimaryButton';
import SecondaryButton from '../../buttons/SecondaryButton';
import AppText from '../../common/AppText';
import AppAlertHost from '../AppAlertHost';

const originalOS = Platform.OS;
let store;
let tree;

const getButton = (title) => tree.root
  .findAll((n) => (n.type === PrimaryButton || n.type === SecondaryButton) && n.props.title === title)[0];
const press = (title) => act(() => getButton(title).props.onPress());
const pressBack = () => act(() => tree.root.findByType(Modal).props.onRequestClose());
const isOpen = () => tree.root.findByType(Modal).props.visible;
const getTitle = () => tree.root.findAllByType(AppText)[0].props.children;
const getBackground = (title) => [getButton(title).props.style].flat(3).reduce((all, s) => ({ ...all, ...s }), {}).backgroundColor;

beforeEach(() => {
  Platform.OS = 'android';
  store = configureStore({ reducer: rootReducer });
  store.dispatch(setThemeMode('light'));
  act(() => {
    tree = renderer.create(<Provider store={store}><AppAlertHost /></Provider>);
  });
});

afterEach(() => {
  while (AppAlert.getCurrent()) {
    const { id } = AppAlert.getCurrent();
    act(() => AppAlert.press(id));
  }
  act(() => tree.unmount());
  Platform.OS = originalOS;
});

it('shows a message with an OK button until it is pressed', () => {
  expect(isOpen()).toBe(false);
  act(() => AppAlert.success('Loan Created', 'Your loan profile has been saved.'));
  expect(isOpen()).toBe(true);
  expect(getTitle()).toBe('Loan Created');
  press('OK');
  expect(isOpen()).toBe(false);
});

it('uses the colors of the selected theme', () => {
  act(() => AppAlert.alert('Delete?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive' }]));
  expect(getBackground('Delete')).toBe(lightColors.error);
  act(() => { store.dispatch(setThemeMode('dark')); });
  expect(getBackground('Delete')).toBe(darkColors.error);
});

it('shows a popup opened by a button next and runs each action once', () => {
  const remove = jest.fn(() => AppAlert.success('Deleted'));
  act(() => AppAlert.alert('Delete?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: remove }]));
  const { onPress } = getButton('Delete').props;
  act(() => { onPress(); onPress(); });
  expect(remove).toHaveBeenCalledTimes(1);
  expect(getTitle()).toBe('Deleted');
  press('OK');
  expect(isOpen()).toBe(false);
});

it('handles the back button', () => {
  const onOk = jest.fn();
  act(() => AppAlert.success('Payment Recorded', '', [{ text: 'OK', onPress: onOk }]));
  pressBack();
  expect(onOk).toHaveBeenCalledTimes(1);

  const onDelete = jest.fn();
  act(() => AppAlert.alert('Delete?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onDelete }]));
  pressBack();
  expect(isOpen()).toBe(false);
  expect(onDelete).not.toHaveBeenCalled();

  // Neither answer is a cancel, so the question has to be answered
  act(() => AppAlert.alert('Mark Loan Paid Off?', '', [{ text: 'Keep Active' }, { text: 'Mark Completed' }]));
  pressBack();
  expect(isOpen()).toBe(true);
});

it('is drawn above open modals on iOS', () => {
  Platform.OS = 'ios';
  act(() => AppAlert.error('Update Failed', 'Please try again.'));
  act(() => tree.update(<Provider store={store}><AppAlertHost key="ios" /></Provider>));
  expect(tree.root.findAllByType(Modal)).toHaveLength(0);
  expect(getTitle()).toBe('Update Failed');
});
