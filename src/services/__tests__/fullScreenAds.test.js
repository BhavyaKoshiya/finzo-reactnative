/* eslint-env jest */
/**
 * Interstitial and rewarded ads through adService and the real marketing plugin: only
 * Google's SDK is faked.
 */
import {
  AdEventType,
  GAMInterstitialAd,
  InterstitialAd,
  RewardedAd,
} from 'react-native-google-mobile-ads';
import {
  appOpenAdManager,
  ConfigFetcher,
  interstitialAdManager,
  marketingPlugin,
  rewardedAdManager,
} from 'react-native-marketing-plugin';
import adService from '../adService';
import { interstitialFrequencyService } from '../ads/interstitialFrequencyService';
import { MarketingAdProvider } from '../ads/marketingAdProvider';
import { store } from '../../store';
import { setConnectivityState } from '../../store/slices/connectivitySlice';
import { AD_PLACEMENTS } from '../ads/adPlacementConstants';

jest.unmock('react-native-marketing-plugin');

/** Ad units without an ad, and ad units whose ad fails to show although it loaded. */
let mockNoFill;
let mockBrokenShow;
/** Every ad request, and every ad that appeared, in order. */
let mockRequested;
let mockShown;

jest.mock('react-native-google-mobile-ads', () => {
  class MockAd {
    constructor(adUnitId) {
      this.adUnitId = adUnitId;
      this.loaded = false;
      this.listeners = [];
    }

    addAdEventListener(type, listener) {
      const entry = { type, listener };
      this.listeners.push(entry);
      return () => {
        this.listeners = this.listeners.filter((item) => item !== entry);
      };
    }

    emit(type, payload) {
      if (type === 'loaded') this.loaded = true;
      if (type === 'closed' || type === 'error') this.loaded = false;
      [...this.listeners].filter((item) => item.type === type).forEach((item) => item.listener(payload));
    }

    load() {
      mockRequested.push(this.adUnitId);
      const hasAd = !mockNoFill.includes(this.adUnitId);
      Promise.resolve().then(() => this.emit(hasAd ? 'loaded' : 'error', new Error('no-fill')));
    }

    async show(options) {
      this.showOptions = options;
      if (mockBrokenShow.includes(this.adUnitId)) {
        Promise.resolve().then(() => this.emit('error', new Error('show failed')));
        return;
      }
      mockShown.push(this.adUnitId);
      this.emit('opened');
      this.emit('earned_reward');
      this.emit('closed');
    }
  }
  const adClass = () => ({ createForAdRequest: jest.fn((adUnitId) => new MockAd(adUnitId)) });
  return {
    __esModule: true,
    default: () => ({ initialize: jest.fn().mockResolvedValue([]) }),
    AdEventType: { LOADED: 'loaded', ERROR: 'error', OPENED: 'opened', CLOSED: 'closed', PAID: 'paid' },
    RewardedAdEventType: { LOADED: 'loaded', EARNED_REWARD: 'earned_reward' },
    AdsConsent: {
      gatherConsent: jest.fn(() => Promise.resolve({ canRequestAds: true })),
      getConsentInfo: jest.fn(() => Promise.resolve({ canRequestAds: true })),
    },
    AdsConsentPrivacyOptionsRequirementStatus: {},
    AppOpenAd: adClass(),
    InterstitialAd: adClass(),
    GAMInterstitialAd: adClass(),
    RewardedAd: adClass(),
    BannerAdSize: {},
    NativeAd: { createForAdRequest: jest.fn().mockRejectedValue(new Error('no-fill')) },
    NativeAdEventType: {},
    NativeMediaAspectRatio: {},
    TestIds: {},
  };
});

const hostedConfig = {
  isad: true,
  isadmobad: true,
  isadManger: true,
  isinterstitialenable: true,
  isBackAds: true,
  isrewarded: true,
  isopenenable: true,
  isinterstitialdefer: true,
  adTime: 3,
  interstitialPreloadAhead: 1,
  admobinterstitial: 'high,medium,all',
  interstitial: '/123,456/gam',
  admobrewardedAd: 'r-high,r-all',
  rewardedAd: '/123,456/r-gam',
  admobadOpen: 'o-high,o-all',
  adOpen: '/123,456/o-gam',
  interstitialAdPriority: ['admanager', 'admob'],
  rewardedAdPriority: ['admob', 'admanager'],
  appOpenAdPriority: ['admob', 'admanager'],
};

const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

const start = async (overrides) => {
  jest.spyOn(ConfigFetcher, 'fetchData').mockResolvedValue({ ...hostedConfig, ...overrides });
  marketingPlugin.isInitialized = false;
  interstitialAdManager.dispose();
  rewardedAdManager.dispose();
  appOpenAdManager._startupPhase = 'idle';
  appOpenAdManager._startupWindowClosed = false;
  interstitialFrequencyService.resetSession();
  store.dispatch(setConnectivityState({ status: 'online', isConnected: true, isInternetReachable: true }));
  adService.setProviderOverride(new MarketingAdProvider());
  await adService.initialize();
  await flush();
};

const action = async (options) => {
  const result = await adService.showInterstitial(AD_PLACEMENTS.CALCULATOR_INTERSTITIAL, {
    screen: 'calculators',
    isOnline: true,
    isAdFree: false,
    ...options,
  });
  await flush();
  return result;
};

const requested = (prefix) => mockRequested.filter((adUnitId) => adUnitId.startsWith(prefix));
const interstitialUnits = ['high', 'medium', 'all', '/123,456/gam'];
const requestedInterstitials = () => mockRequested.filter((adUnitId) => interstitialUnits.includes(adUnitId));

beforeEach(() => {
  jest.clearAllMocks();
  mockNoFill = [];
  mockBrokenShow = [];
  mockRequested = [];
  mockShown = [];
});

afterEach(() => {
  // Stops retry timers
  interstitialAdManager.dispose();
  rewardedAdManager.dispose();
  adService.setProviderOverride(null);
});

const shownInterstitials = () => mockShown.filter((adUnitId) => interstitialUnits.includes(adUnitId));

describe('Interstitial networks', () => {
  test.each([
    [['admanager', 'admob'], '/123,456/gam'],
    [['admob', 'admanager'], 'high'],
  ])('follows the priority %p', async (interstitialAdPriority, expected) => {
    await start({ interstitialAdPriority });
    for (let i = 0; i < 3; i += 1) await action();
    expect(shownInterstitials()).toEqual([expected]);
  });

  test('Ad Manager has no ad: the AdMob ad shows, from the highest floor with one', async () => {
    mockNoFill = ['/123,456/gam', 'high'];
    await start();
    for (let i = 0; i < 3; i += 1) await action();
    expect(shownInterstitials()).toEqual(['medium']);
  });

  test('a loaded ad that fails to show is replaced by the next network', async () => {
    mockBrokenShow = ['/123,456/gam'];
    await start();
    await action();
    await action();
    expect((await action()).status).toBe('COMPLETED');
    expect(shownInterstitials()).toEqual(['high']);
  });

  test('when every ad fails to show, it is not counted and stays due', async () => {
    mockBrokenShow = interstitialUnits;
    await start();
    await action();
    await action();
    expect((await action()).status).toBe('FAILED');
    expect(interstitialFrequencyService.getSessionCount()).toBe(0);

    mockBrokenShow = [];
    expect((await action()).status).toBe('COMPLETED');
  });
});

describe('Interstitial timing', () => {
  test.each([
    [0, 3], // only once it is due
    [1, 2],
    [2, 1],
    [3, 0], // right after ads start
  ])('interstitialPreloadAhead %i with adTime 3 starts loading at action %i', async (ahead, loadsAt) => {
    await start({ interstitialPreloadAhead: ahead });
    for (let count = 0; count <= 3; count += 1) {
      if (count > 0) await action();
      expect(requestedInterstitials().length > 0).toBe(count >= loadsAt);
    }
  });

  test('adTime 3 shows on every 3rd action', async () => {
    await start();
    const shownAt = [];
    for (let i = 1; i <= 9; i += 1) {
      if ((await action()).status === 'COMPLETED') shownAt.push(i);
    }
    expect(shownAt).toEqual([3, 6, 9]);
  });

  test.each([{ iseveryads: true }, { adTime: 1 }])('%p shows on every action', async (overrides) => {
    await start(overrides);
    const statuses = [];
    for (let i = 0; i < 3; i += 1) statuses.push((await action()).status);
    expect(statuses).toEqual(['COMPLETED', 'COMPLETED', 'COMPLETED']);
  });

  test('isinterstitialdefer: false loads one at startup', async () => {
    await start({ isinterstitialdefer: false });
    expect(requestedInterstitials().length).toBeGreaterThan(0);
  });

  test('nothing more is loaded once the session limit is reached', async () => {
    await start({ adTime: 1, isadmobad: false });
    for (let i = 0; i < 5; i += 1) await action();
    expect(shownInterstitials()).toHaveLength(3);
    expect(requestedInterstitials()).toHaveLength(3);
  });
});

describe('Full-screen on/off flags', () => {
  test.each([
    // flags                                              screen change, back press
    [{}, true, true],
    [{ isBackAds: false }, true, false],
    [{ isinterstitialenable: false }, false, true],
    [{ isinterstitialenable: false, isBackAds: false }, false, false],
    [{ isad: false }, false, false],
  ])('%p: screen change %p, back press %p', async (overrides, onScreenChange, onBackPress) => {
    await start({ ...overrides, adTime: 1 });
    expect((await action()).status === 'COMPLETED').toBe(onScreenChange);
    expect(adService.isBackPressAdEnabled()).toBe(onBackPress);
    expect((await action({ isBackPress: true })).status === 'COMPLETED').toBe(onBackPress);
    if (!onScreenChange && !onBackPress) expect(requestedInterstitials()).toEqual([]);
  });

  test.each([
    ['isadmobad', ['/123,456/gam', '/123,456/r-gam', '/123,456/o-gam']],
    ['isadManger', ['high', 'r-high', 'o-high']],
  ])('%s: false requests nothing from that network, in any format', async (flag, allowed) => {
    await start({ [flag]: false });
    for (let i = 0; i < 3; i += 1) await action();
    expect([...new Set(mockRequested)].sort()).toEqual([...allowed].sort());
  });

  test('isopenenable and isrewarded: false request nothing', async () => {
    await start({ isopenenable: false, isrewarded: false });
    expect(mockRequested).toEqual([]);
  });
});

describe('App open ad', () => {
  test('tries every floor and then the next network, and shows the first ad it gets', async () => {
    mockNoFill = ['o-high', 'o-all'];
    await start();
    expect(requested('o-').concat(requested('/123,456/o-'))).toEqual(['o-high', 'o-all', '/123,456/o-gam']);
    expect(mockShown).toContain('/123,456/o-gam');
  });
});

describe('Rewarded ad', () => {
  const watch = () => rewardedAdManager.showRewardedAd();

  test('falls back to a lower floor, then to the next network', async () => {
    mockNoFill = ['r-high'];
    await start();
    await expect(watch()).resolves.toBe(true);
    expect(mockShown).toContain('r-all');

    mockNoFill = ['r-high', 'r-all'];
    mockShown = [];
    await start();
    await expect(watch()).resolves.toBe(true);
    expect(mockShown).toContain('/123,456/r-gam');
  });

  test('a loaded ad that fails to show is replaced by the next network, rewarding once', async () => {
    mockBrokenShow = ['r-high'];
    await start();
    const onReward = jest.fn();
    await expect(rewardedAdManager.showRewardedAd(onReward)).resolves.toBe(true);
    expect(mockShown).toContain('/123,456/r-gam');
    expect(onReward).toHaveBeenCalledTimes(1);
  });

  test('no reward when no network can show an ad', async () => {
    mockBrokenShow = ['r-high', '/123,456/r-gam'];
    await start();
    const onReward = jest.fn();
    await expect(rewardedAdManager.showRewardedAd(onReward)).resolves.toBe(false);
    expect(onReward).not.toHaveBeenCalled();
  });
});

test('interstitials use immersive mode', async () => {
  await start({ adTime: 1, isadmobad: false });
  await action();
  const [ad] = GAMInterstitialAd.createForAdRequest.mock.results.map((result) => result.value);
  expect(ad.showOptions).toEqual({ immersiveModeEnabled: true });
  expect(AdEventType.OPENED).toBe('opened');
  expect(InterstitialAd.createForAdRequest).not.toHaveBeenCalled();
  expect(RewardedAd.createForAdRequest).toHaveBeenCalledTimes(1);
});
