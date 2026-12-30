/* eslint-env jest */
/**
 * Native ads in both layouts (content card and banner strip), against the real marketing
 * plugin: only Google's SDK is faked.
 */
import { StyleSheet, Text, View } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { NativeAd, NativeAdView } from 'react-native-google-mobile-ads';
import {
  ConfigFetcher,
  marketingPlugin,
  NativeAdComponent,
  nativeAdManager,
} from 'react-native-marketing-plugin';
import { MarketingAdProvider } from '../../../services/ads/marketingAdProvider';
import { darkColors, lightColors } from '../../../theme/colors';
import firebaseAnalyticsService from '../../../services/firebaseAnalyticsService';

jest.unmock('react-native-marketing-plugin');
jest.mock('react-native-google-mobile-ads', () => ({
  __esModule: true,
  default: () => ({ initialize: jest.fn().mockResolvedValue([]) }),
  AdEventType: {},
  AdsConsent: {
    gatherConsent: jest.fn().mockResolvedValue({ canRequestAds: true }),
    getConsentInfo: jest.fn().mockResolvedValue({ canRequestAds: true }),
  },
  AdsConsentPrivacyOptionsRequirementStatus: {},
  BannerAdSize: {},
  NativeAd: { createForAdRequest: jest.fn() },
  NativeAdEventType: { PAID: 'paid' },
  NativeAdView: jest.fn(({ children }) => children),
  NativeMediaAspectRatio: { ANY: 1 },
  NativeMediaView: () => null,
  NativeAsset: ({ children }) => children,
  NativeAssetType: {},
  TestIds: {},
}));

let mockTheme;
jest.mock('../../../hooks/useAppTheme', () => ({
  useAppTheme: () => ({ currentTheme: mockTheme }),
}));

const hostedConfig = {
  isad: true,
  isbannerenable: true,
  isnativeenable: true,
  isadManger: true,
  isadmobad: true,
  nativeAd: '/123,456/native', // Ad Manager paths can contain a comma
  admobnativeAd: 'high, medium ,all',
  nativeAdPriority: ['admob', 'admanager'],
  bannerAdPriority: ['admanager', 'admob'],
  adKeywords: ['home loan'],
};

const makeAd = () => ({
  headline: 'Sponsor headline',
  advertiser: 'Sponsor',
  body: null,
  callToAction: 'Install',
  icon: null,
  addAdEventListener: jest.fn(),
  destroy: jest.fn(),
});

/** Google has an ad only for these units; the others answer "no-fill". */
const fillOnly = (...adUnitIds) =>
  NativeAd.createForAdRequest.mockImplementation(async (adUnitId) => {
    if (adUnitIds.includes(adUnitId)) return makeAd();
    throw new Error('no-fill');
  });

const requestedUnits = () => NativeAd.createForAdRequest.mock.calls.map(([adUnitId]) => adUnitId);

const texts = (tree) => tree.root.findAllByType(Text).map((node) => node.props.children);

const startProvider = async (overrides) => {
  jest.spyOn(ConfigFetcher, 'fetchData').mockResolvedValue({ ...hostedConfig, ...overrides });
  marketingPlugin.isInitialized = false;
  nativeAdManager.dispose();
  const provider = new MarketingAdProvider();
  await provider.initialize();
  return provider;
};

const render = async (provider, method, props) => {
  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(provider[method]({ placementId: 'slot', ...props }));
  });
  return tree;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockTheme = lightColors;
});

describe.each([
  ['renderNative', ['high', 'medium', 'all', '/123,456/native']],
  ['renderBanner', ['/123,456/native', 'high', 'medium', 'all']],
])('%s', (method, unitsInOrder) => {
  test('tries every price floor and then the next network, in the hosted order', async () => {
    fillOnly();
    const onAdFailed = jest.fn();
    const tree = await render(await startProvider(), method, { onAdFailed });

    expect(requestedUnits()).toEqual(unitsInOrder);
    expect(onAdFailed).toHaveBeenCalledTimes(1);
    expect(tree.toJSON()).toBeNull();
  });

  test.each([0, 1, 2, 3])('stops at the first ad unit that has an ad (position %i)', async (index) => {
    fillOnly(unitsInOrder[index]);
    const onAdLoaded = jest.fn();
    const onAdFailed = jest.fn();
    const tree = await render(await startProvider(), method, { onAdLoaded, onAdFailed });

    expect(requestedUnits()).toEqual(unitsInOrder.slice(0, index + 1));
    expect(onAdLoaded).toHaveBeenCalledTimes(1);
    expect(onAdFailed).not.toHaveBeenCalled();
    expect(texts(tree)).toEqual(['Ad', 'Sponsor', 'Sponsor headline', 'Install']);
  });

  test('a network that is off is never requested', async () => {
    fillOnly();
    await render(await startProvider({ isadmobad: false }), method);
    expect(requestedUnits()).toEqual(['/123,456/native']);

    NativeAd.createForAdRequest.mockClear();
    await render(await startProvider({ isadManger: false }), method);
    expect(requestedUnits()).toEqual(['high', 'medium', 'all']);
  });

  test('uses the app theme in light and dark mode without reloading the ad', async () => {
    fillOnly('high', '/123,456/native');
    const provider = await startProvider();
    const cardStyle = (tree) => StyleSheet.flatten(tree.root.findByType(NativeAdView).findAllByType(View)[0].props.style);
    const buttonStyle = (tree) => StyleSheet.flatten(tree.root.findAllByType(Text).at(-1).props.style);

    const tree = await render(provider, method);
    const requests = requestedUnits().length;
    for (const theme of [lightColors, darkColors]) {
      mockTheme = theme;
      await act(async () => tree.update(provider[method]({ placementId: 'slot' })));
      expect(cardStyle(tree)).toMatchObject({
        backgroundColor: theme.card,
        borderColor: theme.cardBorder,
      });
      expect(buttonStyle(tree).backgroundColor).toBe(theme.primary);
    }
    expect(requestedUnits()).toHaveLength(requests);
  });

  test('iscustomeads replaces the button colours', async () => {
    fillOnly('high', '/123,456/native');
    const colors = { customButtoncolor: '#05178c', customTextcolor: '#ffff00' };
    const button = async (iscustomeads) => {
      const tree = await render(await startProvider({ ...colors, iscustomeads }), method);
      return StyleSheet.flatten(tree.root.findAllByType(Text).at(-1).props.style);
    };
    expect(await button(true)).toMatchObject({ backgroundColor: '#05178c', color: '#ffff00' });
    expect(await button(false)).toMatchObject({ backgroundColor: lightColors.primary, color: '#FFFFFF' });
  });

  test('the Ad label stays even with an empty label text', async () => {
    fillOnly('high', '/123,456/native');
    const provider = await startProvider();
    marketingPlugin.setNativeAdBadge({ text: '' });
    expect(texts(await render(provider, method))[0]).toBe('Ad');
  });

  test('sends the hosted keywords and personalization setting', async () => {
    fillOnly(unitsInOrder[0]);
    await render(await startProvider({ npaOnly: true }), method);
    expect(NativeAd.createForAdRequest).toHaveBeenCalledWith(
      unitsInOrder[0],
      expect.objectContaining({ requestNonPersonalizedAdsOnly: true, keywords: ['home loan'] })
    );
  });

  test('revenue is logged once, for the ad unit that served the ad', async () => {
    const ad = makeAd();
    NativeAd.createForAdRequest.mockImplementation(async (adUnitId) => {
      if (adUnitId === unitsInOrder[1]) return ad;
      throw new Error('no-fill');
    });
    const log = jest.spyOn(firebaseAnalyticsService, 'logAdImpression').mockResolvedValue(true);
    await render(await startProvider(), method);

    ad.addAdEventListener.mock.calls
      .filter(([type]) => type === 'paid')
      .forEach(([, onPaid]) => onPaid({ value: 0.01, currencyCode: 'USD', precision: 3 }));
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ format: 'native', adUnitId: unitsInOrder[1], value: 0.01, currency: 'USD' })
    );
  });

  test('leaving the screen destroys the ad', async () => {
    const ad = makeAd();
    NativeAd.createForAdRequest.mockResolvedValue(ad);
    const tree = await render(await startProvider(), method);
    await act(async () => tree.unmount());
    expect(ad.destroy).toHaveBeenCalledTimes(1);
  });
});

describe('nativePreloadCount', () => {
  const allFilled = () => fillOnly('high', '/123,456/native');

  test.each([
    [undefined, 0],
    [0, 0],
    [2, 2],
    ['1', 1],
    [50, 5],
    ['abc', 0],
  ])('%p loads %i ads ahead of time', async (nativePreloadCount, expected) => {
    allFilled();
    const provider = await startProvider({ nativePreloadCount });
    expect(NativeAd.createForAdRequest).not.toHaveBeenCalled(); // waits for the app's go-ahead
    await act(async () => provider.preloadNativeAds());
    expect(NativeAd.createForAdRequest).toHaveBeenCalledTimes(expected);
  });

  test('a slot shows a preloaded ad, and another one is loaded in its place', async () => {
    allFilled();
    const provider = await startProvider({ nativePreloadCount: 2 });
    await act(async () => provider.preloadNativeAds());

    await render(provider, 'renderNative');
    expect(NativeAd.createForAdRequest).toHaveBeenCalledTimes(3);
  });

  test('without fill, preloading adds no requests beyond the slot itself', async () => {
    fillOnly();
    const provider = await startProvider({ nativePreloadCount: 2, isadmobad: false });
    await act(async () => provider.preloadNativeAds());
    expect(NativeAd.createForAdRequest).toHaveBeenCalledTimes(2);

    await render(provider, 'renderNative');
    await render(provider, 'renderNative');
    expect(NativeAd.createForAdRequest).toHaveBeenCalledTimes(4);
  });

  test('an ad older than 55 minutes is replaced instead of shown', async () => {
    const old = makeAd();
    NativeAd.createForAdRequest.mockResolvedValue(old);
    const provider = await startProvider({ nativePreloadCount: 1 });
    const now = Date.now();
    await act(async () => provider.preloadNativeAds());

    jest.spyOn(Date, 'now').mockReturnValue(now + 56 * 60 * 1000);
    allFilled();
    await render(provider, 'renderNative');
    Date.now.mockRestore();
    expect(old.destroy).toHaveBeenCalledTimes(1);
  });

  test.each([
    [1, 'kept for the next slot'],
    [0, 'destroyed'],
  ])('with a count of %i, an ad that arrives after the user left is %s', async (nativePreloadCount) => {
    let arrive;
    const late = makeAd();
    late.headline = 'Late ad';
    NativeAd.createForAdRequest
      .mockReturnValueOnce(
        new Promise((resolve) => {
          arrive = resolve;
        })
      )
      .mockImplementation(() => new Promise(() => {})); // nothing else ever arrives
    const provider = await startProvider({ nativePreloadCount });
    const tree = await render(provider, 'renderNative');
    await act(async () => tree.unmount());
    await act(async () => arrive(late));

    const next = await render(provider, 'renderNative');
    if (nativePreloadCount > 0) {
      expect(texts(next)).toContain('Late ad');
      expect(late.destroy).not.toHaveBeenCalled();
    } else {
      expect(next.toJSON()).toBeNull();
      expect(late.destroy).toHaveBeenCalledTimes(1);
    }
  });
});

describe('On/off flags', () => {
  test.each([
    ['isad', 'renderNative'],
    ['isad', 'renderBanner'],
    ['isnativeenable', 'renderNative'],
    ['isnativeenable', 'renderBanner'], // banner slots are filled with native ads
    ['isbannerenable', 'renderBanner'],
  ])('%s: false empties %s and requests nothing', async (flag, method) => {
    fillOnly('high');
    const provider = await startProvider({ [flag]: false, nativePreloadCount: 2 });
    provider.preloadNativeAds();
    NativeAd.createForAdRequest.mockClear();

    expect(provider[method]({ placementId: 'slot' })).toBeNull();
    expect(NativeAd.createForAdRequest).not.toHaveBeenCalled();
  });

  test('isbannerenable: false leaves native ads on', async () => {
    fillOnly('high');
    const provider = await startProvider({ isbannerenable: false });
    expect(texts(await render(provider, 'renderNative'))).toContain('Ad');
  });

  test('Qureka ads are still drawn by the plugin when they come first', async () => {
    const provider = await startProvider({
      isqurekaads: true,
      nativeAdPriority: ['qureka', 'admanager'],
    });
    expect(provider.renderNative({ placementId: 'slot' }).type).toBe(NativeAdComponent);
  });
});
