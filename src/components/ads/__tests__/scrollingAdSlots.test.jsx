/* eslint-env jest */
import React from 'react';
import { Dimensions, Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AdPlacement from '../AdPlacement';
import BottomAdStrip from '../BottomAdStrip';
import ScreenContainer from '../../containers/ScreenContainer';
import adService from '../../../services/adService';
import { BaseAdProvider } from '../../../services/ads/baseAdProvider';
import connectivityReducer, { setConnectivityState } from '../../../store/slices/connectivitySlice';
import rewardsReducer from '../../../store/slices/rewardsSlice';

jest.mock('../../../hooks/useAppTheme', () => ({
  useAppTheme: () => ({ currentTheme: { background: '#fff' } }),
}));

class ReadyProvider extends BaseAdProvider {
  getType() {
    return 'ready';
  }

  isConfigured() {
    return true;
  }

  isBannerAvailable() {
    return true;
  }

  renderBanner() {
    return <Text>banner ad</Text>;
  }
}

const metrics = { frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, bottom: 24, left: 0, right: 0 } };
const screenHeight = Dimensions.get('window').height;

/** Where the slot is on screen; the test renderer has no layout of its own. */
let slotY;

const render = async (element) => {
  const store = configureStore({ reducer: { connectivity: connectivityReducer, rewards: rewardsReducer } });
  store.dispatch(setConnectivityState({ status: 'online', isConnected: true, isInternetReachable: true }));
  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <Provider store={store}>
        <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>
      </Provider>
    );
  });
  return tree;
};

const adCount = (tree) => tree.root.findAllByType(Text).length;
const scroll = (tree) => act(async () => tree.root.findByType(ScrollView).props.onScroll({}));

beforeEach(() => {
  adService.setProviderOverride(new ReadyProvider());
  jest
    .spyOn(View.prototype, 'measureInWindow')
    .mockImplementation((callback) => callback(0, slotY, 400, 0));
});
afterEach(() => {
  adService.setProviderOverride(null);
  jest.restoreAllMocks();
});

describe('Ad slots in a scrolling page', () => {
  const page = (
    <ScreenContainer scrollable>
      <AdPlacement screen="home" placementId="home_banner" adType="banner" />
    </ScreenContainer>
  );

  test('request an ad only once the user is within a screen of them, and keep it', async () => {
    slotY = screenHeight * 5;
    const tree = await render(page);
    await scroll(tree);
    expect(adCount(tree)).toBe(0);

    slotY = screenHeight * 1.5;
    await scroll(tree);
    expect(adCount(tree)).toBe(1);

    slotY = screenHeight * 5;
    await scroll(tree);
    expect(adCount(tree)).toBe(1);
  });

  test('a slot already scrolled past waits until the user comes back', async () => {
    slotY = -300;
    const tree = await render(page);
    await scroll(tree);
    expect(adCount(tree)).toBe(0);

    slotY = 10;
    await scroll(tree);
    expect(adCount(tree)).toBe(1);
  });
});

describe('Strip below the page', () => {
  const setHeight = (tree, height) =>
    act(async () => {
      tree.root
        .findByType(BottomAdStrip)
        .findAllByType(View)
        .find((node) => node.props.onLayout)
        .props.onLayout({ nativeEvent: { layout: { height } } });
    });
  const outerStyle = (tree) =>
    StyleSheet.flatten(tree.root.findByType(BottomAdStrip).findAllByType(View)[0].props.style) ?? {};

  test('only pages that ask for it have one', async () => {
    expect(adCount(await render(<ScreenContainer />))).toBe(0);
    expect(adCount(await render(<ScreenContainer bottomAd />))).toBe(1);
  });

  test('takes over the space above the system bar once an ad has loaded', async () => {
    const tree = await render(<ScreenContainer bottomAd />);
    expect(outerStyle(tree).paddingBottom).toBeUndefined();

    await setHeight(tree, 60);
    expect(outerStyle(tree).paddingBottom).toBe(24);
  });

  test('is hidden while the keyboard is open', async () => {
    const listeners = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
      listeners[event] = listener;
      return { remove: jest.fn() };
    });
    const tree = await render(<ScreenContainer bottomAd />);
    await setHeight(tree, 60);

    await act(async () => listeners.keyboardDidShow());
    expect(outerStyle(tree).display).toBe('none');

    await act(async () => listeners.keyboardDidHide());
    expect(outerStyle(tree).display).toBeUndefined();
    expect(outerStyle(tree).paddingBottom).toBe(24);
  });
});
