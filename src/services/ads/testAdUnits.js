import { TestIds } from 'react-native-google-mobile-ads';
import { ConfigFetcher } from 'react-native-marketing-plugin';

/** Returns the remote ad config with every ad unit replaced by Google's test unit. */
export const withTestAdUnits = (adModel) =>
  adModel && {
    ...adModel,
    adOpen: TestIds.GAM_APP_OPEN,
    bannerAd: TestIds.GAM_BANNER,
    nativeAd: TestIds.GAM_NATIVE,
    interstitial: TestIds.GAM_INTERSTITIAL,
    rewardedAd: TestIds.GAM_REWARDED,
    admobadOpen: TestIds.APP_OPEN,
    admobbannerAd: TestIds.BANNER,
    admobnativeAd: TestIds.NATIVE,
    admobinterstitial: TestIds.INTERSTITIAL,
    admobrewardedAd: TestIds.REWARDED,
  };

/**
 * Makes the plugin load only Google test ads, so tapping ads while developing is never an
 * invalid click. The plugin requests ads as soon as its config arrives and has no test-ad
 * option, so the config is changed as it is fetched. Call before ads start.
 */
export const enableTestAds = () => {
  const fetchLiveConfig = ConfigFetcher.fetchData.bind(ConfigFetcher);
  ConfigFetcher.fetchData = async (...args) => withTestAdUnits(await fetchLiveConfig(...args));
};
