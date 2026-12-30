/**
 * MarketingAdProvider recovery when the remote ad configuration fails to load.
 * The provider starts the plugin a second time, which sets up every ad format.
 */

import { MarketingAdProvider } from '../ads/marketingAdProvider';
import { marketingPlugin } from 'react-native-marketing-plugin';

jest.mock('react-native-marketing-plugin', () => ({
  marketingPlugin: {
    adModel: null,
    initialize: jest.fn().mockResolvedValue(false),
  },
  BannerAdView: jest.fn().mockReturnValue(null),
  NativeAdComponent: jest.fn().mockReturnValue(null),
  bannerAdManager: { adModel: null, preloadAll: jest.fn() },
  nativeAdManager: { adModel: null, preloadAll: jest.fn() },
  interstitialAdManager: { adModel: null, preloadAds: jest.fn().mockResolvedValue(undefined) },
  rewardedAdManager: { adModel: null, preloadAds: jest.fn().mockResolvedValue(undefined) },
  MyAds: { nativeNormal: 'nativeNormal' },
}));

const remoteAdModel = {
  isad: true,
  isbannerenable: true,
  isnativeenable: true,
  isinterstitialenable: true,
  isrewarded: true,
  adTime: 3,
};

describe('MarketingAdProvider config recovery', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    marketingPlugin.adModel = null;
  });

  const failToFetch = async () => false;
  const fetchConfig = async () => {
    marketingPlugin.adModel = remoteAdModel;
    return true;
  };

  test('starts the plugin again when it came up without a config', async () => {
    marketingPlugin.initialize.mockImplementationOnce(failToFetch).mockImplementationOnce(fetchConfig);
    const provider = new MarketingAdProvider();

    await expect(provider.initialize()).resolves.toBe(true);

    expect(marketingPlugin.initialize).toHaveBeenCalledTimes(2);
    expect(provider.isBannerAvailable()).toBe(true);
  });

  test('reports failure and allows a later retry when the config is still unavailable', async () => {
    marketingPlugin.initialize
      .mockImplementationOnce(failToFetch)
      .mockImplementationOnce(failToFetch)
      .mockImplementationOnce(fetchConfig);
    const provider = new MarketingAdProvider();

    await expect(provider.initialize()).resolves.toBe(false);
    expect(provider.isInitialized).toBe(false);

    await expect(provider.initialize()).resolves.toBe(true);
    expect(marketingPlugin.initialize).toHaveBeenCalledTimes(3);
    expect(provider.isInitialized).toBe(true);
  });

  test('rewarded ads are unavailable until a config is loaded', () => {
    const provider = new MarketingAdProvider();
    expect(provider.isRewardedAvailable()).toBe(false);

    marketingPlugin.adModel = remoteAdModel;
    expect(provider.isRewardedAvailable()).toBe(true);
  });
});
