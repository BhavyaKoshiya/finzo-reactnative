/* eslint-env jest */
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { NativeAd } from 'react-native-google-mobile-ads';
import { marketingPlugin } from 'react-native-marketing-plugin';
import { MarketingAdProvider } from '../../../services/ads/marketingAdProvider';
import firebaseAnalyticsService from '../../../services/firebaseAnalyticsService';

jest.mock('react-native-google-mobile-ads', () => ({
  AdEventType: {},
  NativeAd: { createForAdRequest: jest.fn() },
  NativeAdEventType: { PAID: 'paid' },
  NativeAdView: ({ children }) => children,
  NativeAsset: ({ children }) => children,
  NativeAssetType: {},
}));

jest.mock('react-native-marketing-plugin', () => ({
  marketingPlugin: { adModel: null },
  resolveAdBadge: () => ({ text: 'Ad', backgroundColor: '#F4B400', textColor: '#1F1300' }),
}));

jest.mock('../../../hooks/useAppTheme', () => ({
  useAppTheme: () => ({ currentTheme: require('../../../theme/colors').lightColors }),
}));

const adModel = {
  isad: true,
  isbannerenable: true,
  isnativeenable: true,
  isadManger: true,
  nativeAd: '/123/native',
  bannerAd: '/123/banner',
  nativeAdPriority: ['admanager', 'admob', 'qureka'],
  adKeywords: ['home loan'],
};

const makeAd = () => ({
  headline: 'Sponsor headline',
  advertiser: 'Sponsor',
  callToAction: 'Install',
  icon: null,
  addAdEventListener: jest.fn(),
  destroy: jest.fn(),
});

const renderBanner = async (props) => {
  const provider = new MarketingAdProvider();
  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(provider.renderBanner({ placementId: 'home_banner', ...props }));
  });
  return tree;
};

describe('Banner slots filled with a native ad', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    marketingPlugin.adModel = { ...adModel };
  });

  test('requests the native ad unit and always shows the Ad label', async () => {
    NativeAd.createForAdRequest.mockResolvedValue(makeAd());
    const onAdLoaded = jest.fn();

    const tree = await renderBanner({ onAdLoaded });

    expect(NativeAd.createForAdRequest).toHaveBeenCalledWith('/123/native', {
      requestNonPersonalizedAdsOnly: false,
      keywords: ['home loan'],
    });
    expect(onAdLoaded).toHaveBeenCalledTimes(1);
    const texts = tree.root.findAllByType(Text).map((node) => node.props.children);
    expect(texts).toEqual(['Ad', 'Sponsor', 'Sponsor headline', 'Install']);
  });

  test('re-rendering does not request another ad, and leaving the screen destroys it', async () => {
    const ad = makeAd();
    NativeAd.createForAdRequest.mockResolvedValue(ad);
    const tree = await renderBanner();

    await act(async () => {
      tree.update(new MarketingAdProvider().renderBanner({ placementId: 'home_banner' }));
    });
    expect(NativeAd.createForAdRequest).toHaveBeenCalledTimes(1);

    await act(async () => tree.unmount());
    expect(ad.destroy).toHaveBeenCalledTimes(1);
  });

  test('a failed load is reported and takes no space', async () => {
    const error = new Error('no-fill');
    NativeAd.createForAdRequest.mockRejectedValue(error);
    const onAdFailed = jest.fn();

    const tree = await renderBanner({ onAdFailed });

    expect(onAdFailed).toHaveBeenCalledWith(error);
    expect(tree.toJSON()).toBeNull();
  });

  test('paid impressions are logged as native ad revenue', async () => {
    const ad = makeAd();
    NativeAd.createForAdRequest.mockResolvedValue(ad);
    jest.spyOn(firebaseAnalyticsService, 'logAdImpression').mockResolvedValue(true);
    await renderBanner();

    const [, onPaid] = ad.addAdEventListener.mock.calls.find(([type]) => type === 'paid');
    onPaid({ value: 0.01, currencyCode: 'USD', precision: 3 });

    expect(firebaseAnalyticsService.logAdImpression).toHaveBeenCalledWith({
      format: 'native',
      network: 'admanager',
      adUnitId: '/123/native',
      value: 0.01,
      currency: 'USD',
    });
  });

  test.each(['isbannerenable', 'isnativeenable'])('turning off %s empties banner slots', (flag) => {
    marketingPlugin.adModel = { ...adModel, [flag]: false };
    expect(new MarketingAdProvider().renderBanner({ placementId: 'home_banner' })).toBeNull();
  });
});
