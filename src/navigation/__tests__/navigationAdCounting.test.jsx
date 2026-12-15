/* eslint-env jest */
import React from 'react';
import { BackHandler } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import AppNavigator from '../AppNavigator';
import { navigationRef } from '../navigationRef';
import adService from '../../services/adService';

let mockPressCalculatorBack;

jest.mock('../../hooks/useAppTheme', () => ({
  useAppTheme: () => ({ currentTheme: require('../../theme/colors').lightColors, isDark: false }),
}));

jest.mock('../RootNavigator', () => {
  const ReactLib = require('react');
  const { useNavigationBuilder, StackRouter, createNavigatorFactory } = require('@react-navigation/native');
  const { useInterstitialAd } = require('../../hooks/useInterstitialAd');
  const PlainStack = (props) => {
    const { state, descriptors, NavigationContent } = useNavigationBuilder(StackRouter, props);
    return ReactLib.createElement(NavigationContent, null, descriptors[state.routes[state.index].key].render());
  };
  const Stack = createNavigatorFactory(PlainStack)();
  const Empty = () => null;
  const Calculator = () => {
    mockPressCalculatorBack = useInterstitialAd().handleBackWithAd;
    return null;
  };
  const Root = () =>
    ReactLib.createElement(
      Stack.Navigator,
      null,
      ReactLib.createElement(Stack.Screen, { name: 'Home', component: Empty }),
      ReactLib.createElement(Stack.Screen, { name: 'Calculator', component: Calculator }),
      ReactLib.createElement(Stack.Screen, { name: 'AddPayment', component: Empty })
    );
  return { __esModule: true, default: Root };
});

describe('Interstitial opportunities per navigation', () => {
  let tree;

  const countFor = async (navigate) => {
    adService.showInterstitial.mockClear();
    await act(async () => {
      await navigate();
    });
    const count = adService.showInterstitial.mock.calls.length;
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    return count;
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: jest.fn() });
    jest.spyOn(adService, 'showInterstitial').mockResolvedValue({ status: 'failed' });
    await act(async () => {
      tree = ReactTestRenderer.create(<AppNavigator />);
    });
  });

  afterEach(async () => {
    await act(async () => tree.unmount());
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('leaving a calculator counts once, and the next navigation still counts', async () => {
    expect(await countFor(() => navigationRef.navigate('Calculator'))).toBe(1);
    expect(await countFor(() => mockPressCalculatorBack())).toBe(1);
    expect(navigationRef.getCurrentRoute().name).toBe('Home');
    expect(await countFor(() => navigationRef.navigate('Calculator'))).toBe(1);
  });

  test('loan forms count like any other screen', async () => {
    expect(await countFor(() => navigationRef.navigate('AddPayment'))).toBe(1);
    expect(await countFor(() => navigationRef.goBack())).toBe(1);
  });
});
