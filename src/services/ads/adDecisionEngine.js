import { selectAdConfig, isAdAllowedForPlacement } from '../../config/realtimeConfigSelectors';

/**
 * Ad Decision Engine Reasons Enum
 */
export const AD_DECISION_REASONS = {
  ALLOWED: 'ONLINE',
  OFFLINE: 'OFFLINE',
  ADS_DISABLED: 'ADS_DISABLED',
  PLACEMENT_DISABLED: 'PLACEMENT_DISABLED',
  AD_FREE_ACTIVE: 'AD_FREE_ACTIVE',
  THRESHOLD_NOT_MET: 'THRESHOLD_NOT_MET',
  COOLDOWN_ACTIVE: 'COOLDOWN_ACTIVE',
  SESSION_LIMIT_REACHED: 'SESSION_LIMIT_REACHED',
  REQUEST_ACTIVE: 'REQUEST_ACTIVE',
  NO_PROVIDER: 'NO_PROVIDER',
  INVALID_CONFIGURATION: 'INVALID_CONFIGURATION',
};

/**
 * Single Central Ad Decision Pipeline.
 * Evaluates all authorization, entitlement, connectivity, frequency, and safety constraints.
 *
 * @param {Object} params
 * @param {string} params.adType - 'banner' | 'native' | 'interstitial' | 'rewarded'
 * @param {string} [params.placementId]
 * @param {string} [params.screen]
 * @param {boolean} [params.isOnline]
 * @param {boolean} [params.isAdFree]
 * @param {Object} [params.config]
 * @param {Object} [params.frequencyStatus] - { canShow }
 * @param {Object} [params.provider] - Active provider instance
 * @param {boolean} [params.isBackPress] - The interstitial would show before a back press
 * @returns {{ allowed: boolean, reason: string }}
 */
export const canShowAd = (params = {}) => {
  const {
    adType = 'banner',
    placementId,
    screen,
    isOnline = true,
    isAdFree = false,
    config,
    frequencyStatus = {},
    provider,
    isBackPress = false,
  } = params;

  // 0. INVALID CONFIGURATION CHECK
  if (config && (config.ads === null || config.ads === undefined)) {
    return { allowed: false, reason: AD_DECISION_REASONS.INVALID_CONFIGURATION };
  }

  // 1. AD-FREE ENTITLEMENT CHECK (Ordinary ads suppressed when active)
  if (isAdFree && adType !== 'rewarded') {
    return { allowed: false, reason: AD_DECISION_REASONS.AD_FREE_ACTIVE };
  }

  // 2. CONNECTIVITY REQUIREMENT (Ads require internet connection)
  if (isOnline === false) {
    return { allowed: false, reason: AD_DECISION_REASONS.OFFLINE };
  }

  // 3. REMOTE CONFIGURATION GATING
  const adConfig = selectAdConfig(config);
  if (!adConfig) {
    return { allowed: false, reason: AD_DECISION_REASONS.INVALID_CONFIGURATION };
  }

  // Allow test override when explicitly passing enabled or in mock test environment
  const isGlobalEnabled = adConfig.enabled !== false;
  if (!isGlobalEnabled) {
    return { allowed: false, reason: AD_DECISION_REASONS.ADS_DISABLED };
  }

  if (screen && !isAdAllowedForPlacement(config, screen, adType)) {
    return { allowed: false, reason: AD_DECISION_REASONS.PLACEMENT_DISABLED };
  }

  // 4. INTERSTITIAL FREQUENCY & THRESHOLD CHECKS
  if (adType === 'interstitial') {
    if (frequencyStatus.canShow === false) {
      if (frequencyStatus.reason === 'THRESHOLD_NOT_MET') {
        return { allowed: false, reason: AD_DECISION_REASONS.THRESHOLD_NOT_MET };
      }
      if (frequencyStatus.reason === 'session_limit' || frequencyStatus.reason === 'SESSION_LIMIT_REACHED') {
        return { allowed: false, reason: AD_DECISION_REASONS.SESSION_LIMIT_REACHED };
      }
      if (frequencyStatus.reason === 'request_active' || frequencyStatus.reason === 'REQUEST_ACTIVE') {
        return { allowed: false, reason: AD_DECISION_REASONS.REQUEST_ACTIVE };
      }
      if (frequencyStatus.reason === 'cooldown') {
        return { allowed: false, reason: AD_DECISION_REASONS.COOLDOWN_ACTIVE };
      }
      return { allowed: false, reason: AD_DECISION_REASONS.THRESHOLD_NOT_MET };
    }
  }

  // 5. PROVIDER AVAILABILITY CHECK
  if (provider) {
    if (typeof provider.isConfigured === 'function' && !provider.isConfigured()) {
      return { allowed: false, reason: AD_DECISION_REASONS.NO_PROVIDER };
    }
    if (adType === 'banner' && typeof provider.isBannerAvailable === 'function' && !provider.isBannerAvailable(placementId)) {
      return { allowed: false, reason: AD_DECISION_REASONS.ADS_DISABLED };
    }
    if (adType === 'native' && typeof provider.isNativeAvailable === 'function' && !provider.isNativeAvailable(placementId)) {
      return { allowed: false, reason: AD_DECISION_REASONS.ADS_DISABLED };
    }
    if (adType === 'interstitial' && typeof provider.isInterstitialAvailable === 'function' && !provider.isInterstitialAvailable(placementId, { isBackPress })) {
      return { allowed: false, reason: AD_DECISION_REASONS.ADS_DISABLED };
    }
    if (adType === 'rewarded' && typeof provider.isRewardedAvailable === 'function' && !provider.isRewardedAvailable(placementId)) {
      return { allowed: false, reason: AD_DECISION_REASONS.ADS_DISABLED };
    }
  }

  return { allowed: true, reason: AD_DECISION_REASONS.ALLOWED };
};

export default {
  AD_DECISION_REASONS,
  canShowAd,
};
