import React from 'react';
import { BaseAdProvider } from './baseAdProvider';
import { AD_PROVIDER_TYPES, AD_STATES } from './adProviderTypes';
import { normalizeAdTime } from './interstitialFrequencyService';
import { AdEventType, NativeMediaAspectRatio } from 'react-native-google-mobile-ads';
import {
  marketingPlugin,
  NativeAdComponent,
  bannerAdManager,
  nativeAdManager,
  interstitialAdManager,
  rewardedAdManager,
  MyAds,
  ConfigFetcher,
} from 'react-native-marketing-plugin';
import InlineNativeAd from '../../components/ads/InlineNativeAd';
import NativeBannerAd from '../../components/ads/NativeBannerAd';
import logger from '../logger';
import firebaseAnalyticsService from '../firebaseAnalyticsService';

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
 * 6. Interstitials load shortly before they are due (adService.prepareInterstitial), not at startup.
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

  getAdTime() {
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
        const isAdEnabled = await marketingPlugin.initialize({
          baseUrl: this.config.baseUrl,
          bundleId: this.config.bundleId,
          enableAppOpenOnResume: false,
          requestConsent: true,
          deferInterstitialPreload: true,
          onAdRevenue: (event) => {
            firebaseAnalyticsService.logAdImpression(event);
          },
        });

        // No ad may be requested until consent allows it; initialize() is retried later.
        if (!this._canRequestAds()) {
          throw new Error('Ad consent not obtained');
        }

        // The plugin fetches its config only once; if that fetch failed it would stay
        // without ads for the whole session, so fetch it again ourselves.
        if (!marketingPlugin.adModel) {
          const loaded = await this._loadMissingAdModel();
          if (!loaded) {
            throw new Error('Ad configuration unavailable');
          }
          this.isInitialized = true;
          await this.preloadAds();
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
   * Re-fetches the remote ad configuration and hands it to the plugin's ad managers.
   * @returns {Promise<boolean>} Whether a configuration was loaded
   */
  async _loadMissingAdModel() {
    const adModel = await ConfigFetcher.fetchData(this.config.baseUrl, this.config.bundleId);
    if (!adModel) return false;

    marketingPlugin.adModel = adModel;
    bannerAdManager.adModel = adModel;
    nativeAdManager.adModel = adModel;
    interstitialAdManager.adModel = adModel;
    rewardedAdManager.adModel = adModel;
    return true;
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

    const source = this._getNativeAdSource();
    if (!source) return null;

    return (
      <NativeBannerAd
        key={placementId}
        adUnitId={source.adUnitId}
        requestOptions={this._getAdRequestOptions()}
        onAdLoaded={onAdLoaded}
        onAdFailed={onAdFailed}
        onPaid={(paid) => this._logNativeAdRevenue(source, paid)}
      />
    );
  }

  /**
   * First enabled Google network with a native ad unit, in the remote config's priority order.
   * @returns {{ network: string, adUnitId: string } | null}
   */
  _getNativeAdSource() {
    const model = marketingPlugin.adModel;
    const adUnitIds = {
      admob: model?.isadmobad ? model.admobnativeAd : null,
      admanager: model?.isadManger ? model.nativeAd : null,
    };
    const priority = model?.nativeAdPriority ?? ['admob', 'admanager'];
    const network = priority.find((name) => adUnitIds[name]);
    return network ? { network, adUnitId: adUnitIds[network] } : null;
  }

  /** Qureka house ads are drawn by the plugin; true when remote config ranks them above `network`. */
  _isQurekaRankedAbove(network) {
    const model = marketingPlugin.adModel;
    const priority = model?.nativeAdPriority ?? [];
    const qurekaRank = priority.indexOf('qureka');
    return Boolean(model?.isqurekaads) && qurekaRank !== -1 && qurekaRank < priority.indexOf(network);
  }

  _logNativeAdRevenue(source, paid) {
    return firebaseAnalyticsService.logAdImpression({
      format: 'native',
      network: source.network,
      adUnitId: source.adUnitId,
      value: paid.value,
      currency: paid.currencyCode,
    });
  }

  /** Same remote-config request options the plugin uses for its own ads (it doesn't export them). */
  _getAdRequestOptions() {
    const model = marketingPlugin.adModel;
    const keywords = (model?.adKeywords ?? []).filter(
      (keyword) => typeof keyword === 'string' && keyword.trim().length > 0
    );
    return {
      requestNonPersonalizedAdsOnly: model?.npaOnly === true,
      ...(keywords.length > 0 && { keywords }),
    };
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

    const source = this._getNativeAdSource();
    if (!source || this._isQurekaRankedAbove(source.network)) {
      return (
        <NativeAdComponent
          key={placementId}
          size={size}
          onAdLoaded={onAdLoaded}
          onAdFailed={onAdFailed}
        />
      );
    }

    const model = marketingPlugin.adModel;
    return (
      <InlineNativeAd
        key={placementId}
        adUnitId={source.adUnitId}
        requestOptions={{
          ...this._getAdRequestOptions(),
          aspectRatio: NativeMediaAspectRatio.ANY,
        }}
        ctaBackgroundColor={model.iscustomeads ? model.customButtoncolor : undefined}
        ctaTextColor={model.iscustomeads ? model.customTextcolor : undefined}
        onAdLoaded={onAdLoaded}
        onAdFailed={onAdFailed}
        onPaid={(paid) => this._logNativeAdRevenue(source, paid)}
      />
    );
  }

  async destroyNative(_placementId) {
    return { success: true };
  }

  // 3. INTERSTITIAL AD API
  isInterstitialAvailable(_placementId) {
    return Boolean(marketingPlugin.adModel?.isad && marketingPlugin.adModel?.isinterstitialenable);
  }

  async loadInterstitial(_placementId) {
    return { success: this.isInterstitialAvailable(_placementId), provider: this.getType() };
  }

  prepareInterstitial(placementId) {
    if (!this.isInitialized || !this.isInterstitialAvailable(placementId)) return;
    if (interstitialAdManager.isReady === true) return;
    interstitialAdManager.preloadAds?.();
  }

  isInterstitialReady(_placementId) {
    // Plugin versions without `isReady` can't tell; let the show attempt decide
    if (typeof interstitialAdManager.isReady !== 'boolean') return true;
    return interstitialAdManager.isReady;
  }

  async showInterstitial(placementId, _options = {}) {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      // Capture the currently loaded ad instance BEFORE calling show.
      // We need this reference to listen for the CLOSED event, since the plugin's
      // showInterstitial() resolves immediately after ad.show() — it doesn't wait
      // for the user to dismiss the ad. Without this, navigation.goBack() fires
      // while the ad is still visible, causing it to disappear.
      const activeAd = interstitialAdManager._admobInterstitial || interstitialAdManager._adManagerInterstitial;

      // LoanPilot adDecisionEngine has already authorized this show.
      // Pass a derived counter matching the plugin's adTime to ensure internal trigger conditions pass.
      const targetCounter = marketingPlugin.adModel?.adTime ?? 2;

      if (activeAd && activeAd.loaded) {
        // Wrap in a Promise that only resolves when the ad is CLOSED (user dismissed it)
        await new Promise((resolve) => {
          const AD_DISMISS_TIMEOUT_MS = 120000; // 2 minute safety timeout

          let settled = false;
          const settle = () => {
            if (settled) return;
            settled = true;
            clearTimeout(safetyTimer);
            resolve();
          };

          // Listen for the CLOSED event (user dismissed the ad)
          const unsubscribeClosed = activeAd.addAdEventListener(
            AdEventType.CLOSED,
            () => {
              unsubscribeClosed();
              if (unsubscribeError) unsubscribeError();
              settle();
            }
          );

          // Listen for ERROR event (ad failed to render)
          const unsubscribeError = activeAd.addAdEventListener(
            AdEventType.ERROR,
            () => {
              if (unsubscribeClosed) unsubscribeClosed();
              unsubscribeError();
              settle();
            }
          );

          // Safety timeout: don't block navigation forever if events don't fire
          const safetyTimer = setTimeout(() => {
            try { unsubscribeClosed(); } catch (_e) { /* ignore */ }
            try { unsubscribeError(); } catch (_e) { /* ignore */ }
            settle();
          }, AD_DISMISS_TIMEOUT_MS);

          // Show the ad directly with immersiveModeEnabled to fix rendering on
          // Xiaomi/MIUI devices. MIUI's custom window manager can cause the ad's
          // SurfaceView content to be invisible unless immersive mode forces the
          // ad Activity to take full window control.
          activeAd.show({ immersiveModeEnabled: true }).catch(() => {
            settle();
          });
        });
      } else if (typeof interstitialAdManager.isReady === 'boolean') {
        // Nothing loaded yet: start loading so the next opportunity can show it
        this.prepareInterstitial(placementId);
        return {
          status: AD_STATES.FAILED,
          provider: this.getType(),
          reason: 'NOT_READY',
        };
      } else {
        // Older plugin: let it try its own fallbacks
        await marketingPlugin.showInterstitial(targetCounter);
      }

      return {
        status: AD_STATES.COMPLETED,
        provider: this.getType(),
        placementId,
      };
    } catch (error) {
      logger.warn('MarketingAdProvider showInterstitial error:', { error: error.message });
      return {
        status: AD_STATES.FAILED,
        provider: this.getType(),
        reason: error.message || 'Interstitial show failed',
      };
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
