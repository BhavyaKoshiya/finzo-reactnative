/* eslint-env jest */
import { ConfigFetcher } from 'react-native-marketing-plugin';
import { enableTestAds } from '../ads/testAdUnits';

jest.mock('react-native-google-mobile-ads', () => ({
  // By file path: the package's `exports` doesn't expose this file
  TestIds: jest.requireActual('../../../node_modules/react-native-google-mobile-ads/src/TestIds').TestIds,
}));
jest.mock('react-native-marketing-plugin', () => ({ ConfigFetcher: { fetchData: jest.fn() } }));

describe('Test ads in debug builds', () => {
  const liveConfig = {
    isad: true,
    adTime: 3,
    adOpen: '/live/AppOpen',
    bannerAd: '/live/Banner',
    nativeAd: '/live/Native',
    interstitial: '/live/Interstitial',
    rewardedAd: '/live/Rewarded',
  };
  const fetchLive = ConfigFetcher.fetchData;

  beforeEach(() => {
    ConfigFetcher.fetchData = fetchLive;
  });

  test('no live ad unit is left and other settings stay', async () => {
    fetchLive.mockResolvedValue(liveConfig);
    enableTestAds();

    const config = await ConfigFetcher.fetchData('base', 'bundle');

    expect(fetchLive).toHaveBeenCalledWith('base', 'bundle');
    expect(config).toMatchObject({ isad: true, adTime: 3, nativeAd: '/21775744923/example/native' });
    expect(JSON.stringify(config)).not.toContain('/live/');
  });

  test('a failed config fetch still counts as failed', async () => {
    fetchLive.mockResolvedValue(null);
    enableTestAds();
    expect(await ConfigFetcher.fetchData()).toBeNull();
  });
});
