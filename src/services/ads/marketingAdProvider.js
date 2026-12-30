import React from 'react';
import { BaseAdProvider } from './baseAdProvider';
import { AD_PROVIDER_TYPES, AD_STATES } from './adProviderTypes';
import { normalizeAdTime } from './interstitialFrequencyService';
import {
  marketingPlugin,
  NativeAdComponent,
  bannerAdManager,
  nativeAdManager,
  interstitialAdManager,
  rewardedAdManager,
  MyAds,
} from 'react-native-marketing-plugin';
import InlineNativeAd from '../../components/ads/InlineNativeAd';
import NativeBannerAd from '../../components/ads/NativeBannerAd';
import logger from '../logger';
import firebaseAnalyticsService from '../firebaseAnalyticsService';

/** Longest to wait for an interstitial to close, so a lost event can't block navigation. */
const AD_DISMISS_TIMEOUT_MS = 120000;

/** Ad units of a hosted AdMob field: one ID, or price floors separated by commas. */
const countAdmobUnits = (value) =>
  (value ?? '').split(',').filter((id) => id.trim().length > 0).length;

/**
 * Marketing Plugin Ad Provider Adapter.
 * Adapts react-native-marketing-plugin and react-native-google-mobile-ads
 * strictly behind LoanPilot's BaseAdProvider interface.
 *
 * Guarantees:
 * 1. Financial data firewall: zero financial data is passed to the SDK.
 * 2. enableAppOpenOnResume is strictly false.
 * 2a. Consent is gathered with Google's UMP before any ad is requested (GDPR / US states).
 * 2b. Paid impressions are logged as Firebase `ad_impression` (revenue only, no user data).
 * 3. LoanPilot adDecisionEngine remains authoritative for frequency, cooldowns, and screening.
 * 4. Preloaded ads NEVER automatically display; they remain cached for user-triggered / authorized requests.
 * 5. The startup app open ad only shows while the launch screen is up (see AppStartupGate).
 * 6. Interstitials load shortly before they are due (adService.prepareInterstitial), not at
 *    startup, unless the hosted `isinterstitialdefer` is false.
 * 7. Price floors, network order and fallback run in the plugin for every format.
 */
export class MarketingAdProvider extends BaseAdProvider {
  constructor(config = {}) {
    super();
    this.config = {
      baseUrl: config.baseUrl || 'https://binarykode-technologies.web.app/adconfigs',
      bundleId: config.bundleId || 'com.loanpilot.app',
      enableAppOpenOnResume: false, // Strictly disabled in LoanPilot to protect financial workflows
      ...config,
    };
    this.isInitialized = false;
    this.initPromise = null;
  }

  getType() {
    return AD_PROVIDER_TYPES.APPROVED_REAL;
  }

  isConfigured() {
    return Boolean(marketingPlugin.adModel);
  }

  /** An interstitial on every n-th action; `iseveryads` means on every action. */
  getAdTime() {
    if (marketingPlugin.adModel?.iseveryads) return 1;
    return normalizeAdTime(marketingPlugin.adModel?.adTime);
  }

  initialize() {
    if (this.isInitialized) return Promise.resolve(true);
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        if (__DEV__) {
          logger.info('MarketingAdProvider: Startup initialization started');
        }
        const isAdEnabled = await this._startPlugin();

        // No ad may be requested until consent allows it; initialize() is retried later.
        if (!this._canRequestAds()) {
          throw new Error('Ad consent not obtained');
        }

        // The config failed to download (e.g. a brief network drop): try once more now, and
        // again at the next initialize()
        if (!marketingPlugin.adModel) {
          await this._startPlugin();
          if (!marketingPlugin.adModel) throw new Error('Ad configuration unavailable');
        }

        this.isInitialized = true;
        if (__DEV__) {
          logger.info('MarketingAdProvider initialized successfully, preloading active', { isAdEnabled });
        }
        return true;
      } catch (error) {
        if (__DEV__) {
          logger.warn('MarketingAdProvider initialization failed:', { error: error.message });
        }
        this.isInitialized = false;
        this.initPromise = null; // allow a later retry (e.g. after reconnecting)
        return false;
      }
    })();

    return this.initPromise;
  }

  /** Fetches the ad config, sets up every format from it, and starts the ads due at launch. */
  _startPlugin() {
    return marketingPlugin.initialize({
      baseUrl: this.config.baseUrl,
      bundleId: this.config.bundleId,
      enableAppOpenOnResume: false,
      requestConsent: true,
      deferInterstitialPreload: true,
      // adService.preloadNativeAds() starts them, once it knows the user may see ads
      deferNativePreload: true,
      onAdRevenue: (event) => {
        firebaseAnalyticsService.logAdImpression(event);
      },
    });
  }

  /**
   * Plugin versions without consent support do not expose `canRequestAds`.
   * @returns {boolean}
   */
  _canRequestAds() {
    return marketingPlugin.canRequestAds !== false;
  }

  isPrivacyOptionsRequired() {
    return Boolean(marketingPlugin.isPrivacyOptionsRequired);
  }

  async showPrivacyOptionsForm() {
    if (typeof marketingPlugin.showPrivacyOptionsForm !== 'function') return false;
    return marketingPlugin.showPrivacyOptionsForm();
  }

  /**
   * Preloads supported ad inventory (Banner, Native, Interstitial, Rewarded).
   * Ensures preloaded ads are ready in memory for future authorized display.
   * NEVER triggers automatic display.
   * @returns {Promise<{ success: boolean }>}
   */
  async preloadAds() {
    if (!this.isInitialized) {
      const initialized = await this.initialize();
      if (!initialized) return { success: false };
    }

    try {
      if (__DEV__) {
        logger.info('MarketingAdProvider: Preload requested for Banner, Native, Interstitial, Rewarded');
      }

      // 1. Banner descriptors preload
      if (typeof bannerAdManager?.preloadAll === 'function') {
        bannerAdManager.preloadAll();
      }

      // 2. Native descriptors preload
      if (typeof nativeAdManager?.preloadAll === 'function') {
        const nativeVariant = MyAds?.nativeNormal || 'nativeNormal';
        nativeAdManager.preloadAll(nativeVariant);
      }

      // Interstitials are not preloaded here: they load shortly before they are due
      // (prepareInterstitial), so sessions that never reach one don't waste a request.

      // 4. Rewarded preload (if enabled in adModel)
      if (marketingPlugin.adModel?.isrewarded && typeof rewardedAdManager?.preloadAds === 'function') {
        await rewardedAdManager.preloadAds();
      }

      if (__DEV__) {
        logger.info('MarketingAdProvider: Preload completed / active in background');
      }
      return { success: true };
    } catch (err) {
      if (__DEV__) {
        logger.warn('MarketingAdProvider.preloadAds error:', { error: err?.message });
      }
      return { success: false, reason: err?.message };
    }
  }

  async waitForStartupAd(timeoutMs) {
    if (typeof marketingPlugin.waitForStartupAppOpen !== 'function') return;
    await marketingPlugin.waitForStartupAppOpen(timeoutMs);
  }

  getStartupAdWaitMs() {
    const seconds = Number(marketingPlugin.adModel?.appOpenWaitTime);
    if (!Number.isFinite(seconds) || seconds <= 0) return null;
    // Keep the launch screen between 3 and 15 seconds whatever the config says
    return Math.min(15, Math.max(3, seconds)) * 1000;
  }

  getInterstitialPrepareAhead() {
    const steps = Number(marketingPlugin.adModel?.interstitialPreloadAhead);
    if (!Number.isFinite(steps) || steps < 0) return null;
    return Math.floor(steps);
  }

  /** Loads native ads ahead of time, as many as the hosted `nativePreloadCount` says. */
  preloadNativeAds() {
    if (!this.isInitialized || !this.isNativeAvailable()) return;
    nativeAdManager.preloadAds?.();
  }

  /** Every price floor and network is tried in turn, so more ad units need more time. */
  getNativeAdUnitCount() {
    const model = marketingPlugin.adModel;
    const admobUnits = model?.isadmobad ? countAdmobUnits(model.admobnativeAd) : 0;
    const adManagerUnits = model?.isadManger && model.nativeAd ? 1 : 0;
    return Math.max(1, admobUnits + adManagerUnits);
  }

  endStartupAd() {
    if (typeof marketingPlugin.endAppOpenStartupWindow === 'function') {
      marketingPlugin.endAppOpenStartupWindow();
    }
  }

  // 1. BANNER AD API
  isBannerAvailable(_placementId) {
    // Banner slots are filled with native ads, so turning either format off empties them
    return Boolean(marketingPlugin.adModel?.isbannerenable && this.isNativeAvailable(_placementId));
  }

  async loadBanner(_placementId) {
    return { success: this.isBannerAvailable(_placementId), provider: this.getType() };
  }

  /**
   * Banner slots show a native ad in a banner-shaped layout instead of a banner ad.
   */
  renderBanner({ placementId, onAdLoaded, onAdFailed } = {}) {
    if (!this.isBannerAvailable(placementId)) return null;

    const model = marketingPlugin.adModel;
    return (
      <NativeBannerAd
        key={placementId}
        priorityList={model.bannerAdPriority ?? model.nativeAdPriority}
        {...this._getCustomButtonColors()}
        onAdLoaded={onAdLoaded}
        onAdFailed={onAdFailed}
      />
    );
  }

  /** Native ads use the app theme; hosted `iscustomeads` replaces only the button colours. */
  _getCustomButtonColors() {
    const model = marketingPlugin.adModel;
    if (!model?.iscustomeads) return {};
    return { ctaBackgroundColor: model.customButtoncolor, ctaTextColor: model.customTextcolor };
  }

  /** Qureka house ads are drawn by the plugin; true when they come before any Google network. */
  _isQurekaFirst() {
    const model = marketingPlugin.adModel;
    if (!model?.isqurekaads) return false;
    const isEnabled = { admob: model.isadmobad, admanager: model.isadManger, qureka: true };
    const priority = model.nativeAdPriority ?? ['admob', 'admanager', 'qureka'];
    return priority.find((network) => isEnabled[network]) === 'qureka';
  }

  async destroyBanner(_placementId) {
    return { success: true };
  }

  // 2. NATIVE AD API
  isNativeAvailable(_placementId) {
    return Boolean(marketingPlugin.adModel?.isad && marketingPlugin.adModel?.isnativeenable);
  }

  async loadNative(_placementId) {
    return { success: this.isNativeAvailable(_placementId), provider: this.getType() };
  }

  renderNative({ placementId, size = 'medium', style, onAdLoaded, onAdFailed } = {}) {
    if (!this.isNativeAvailable(placementId)) {
      return null;
    }

    if (this._isQurekaFirst()) {
      return (
        <NativeAdComponent
          key={placementId}
          size={size}
          onAdLoaded={onAdLoaded}
          onAdFailed={onAdFailed}
        />
      );
    }

    return (
      <InlineNativeAd
        key={placementId}
        priorityList={marketingPlugin.adModel.nativeAdPriority}
        {...this._getCustomButtonColors()}
        onAdLoaded={onAdLoaded}
        onAdFailed={onAdFailed}
      />
    );
  }

  async destroyNative(_placementId) {
    return { success: true };
  }

  // 3. INTERSTITIAL AD API
  isInterstitialAvailable(_placementId, { isBackPress = false } = {}) {
    const model = marketingPlugin.adModel;
    return Boolean(model?.isad && (isBackPress ? model.isBackAds : model.isinterstitialenable));
  }

  isBackPressAdEnabled() {
    return this.isInterstitialAvailable(undefined, { isBackPress: true });
  }

  async loadInterstitial(_placementId) {
    return { success: this.isInterstitialAvailable(_placementId), provider: this.getType() };
  }

  prepareInterstitial(_placementId) {
    // The plugin checks the on/off flags and skips networks that are loading or loaded
    if (!this.isInitialized || interstitialAdManager.isReady) return;
    interstitialAdManager.preloadAds();
  }

  isInterstitialReady(_placementId) {
    return Boolean(interstitialAdManager.isReady);
  }

  /** Shows the first loaded ad by `interstitialAdPriority`; resolves once it is closed. */
  async showInterstitial(placementId, _options = {}) {
    let timeoutId;
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      const wasShown = await Promise.race([
        // MIUI (Xiaomi) can leave the ad invisible unless it takes full window control
        interstitialAdManager.showNow({ immersiveModeEnabled: true }),
        new Promise((resolve) => {
          timeoutId = setTimeout(() => resolve(true), AD_DISMISS_TIMEOUT_MS);
        }),
      ]);

      return wasShown
        ? { status: AD_STATES.COMPLETED, provider: this.getType(), placementId }
        : { status: AD_STATES.FAILED, provider: this.getType(), reason: 'NOT_SHOWN' };
    } catch (error) {
      logger.warn('MarketingAdProvider showInterstitial error:', { error: error.message });
      return {
        status: AD_STATES.FAILED,
        provider: this.getType(),
        reason: error.message || 'Interstitial show failed',
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async destroyInterstitial(_placementId) {
    return { success: true };
  }

  // 4. REWARDED AD API
  isRewardedAvailable(_placementId) {
    // Without a config the plugin refuses to show rewarded ads, so report unavailable
    // and let callers keep polling until the config arrives.
    return Boolean(marketingPlugin.adModel?.isad && marketingPlugin.adModel?.isrewarded);
  }

  async loadRewarded(_placementId) {
    return { success: this.isRewardedAvailable(_placementId), provider: this.getType() };
  }

  async showRewarded(placementId, options = {}) {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      let completed = false;

      // Wrap and await the callback from marketingPlugin
      const earned = await marketingPlugin.showRewardAd(() => {
        completed = true;
        if (typeof options.onRewarded === 'function') {
          options.onRewarded();
        }
      });

      const isSuccess = Boolean(earned || completed);

      return {
        status: isSuccess ? AD_STATES.COMPLETED : AD_STATES.DISMISSED,
        provider: this.getType(),
        placementId,
        rewardGranted: isSuccess,
      };
    } catch (error) {
      logger.warn('MarketingAdProvider showRewarded error:', { error: error.message });
      return {
        status: AD_STATES.FAILED,
        provider: this.getType(),
        reason: error.message || 'Rewarded show failed',
      };
    }
  }

  async destroyRewarded(_placementId) {
    return { success: true };
  }
}

export default MarketingAdProvider;
