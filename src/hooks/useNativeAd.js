import { useEffect, useRef, useState } from 'react';
import { nativeAdManager } from 'react-native-marketing-plugin';

/**
 * Gets one Google native ad per mounted slot and destroys it on unmount.
 *
 * The plugin hands out a preloaded ad (hosted `nativePreloadCount`) or loads one: every
 * price floor first, then the next network in `priorityList`. It also reports the revenue.
 * @returns {object | null} The loaded ad, or null until it is ready (or if none is available)
 */
export const useNativeAd = ({ priorityList, onAdLoaded, onAdFailed }) => {
  const [nativeAd, setNativeAd] = useState(null);

  // Parents pass inline callbacks; a new one must not trigger another ad request
  const latest = useRef({});
  latest.current = { priorityList, onAdLoaded, onAdFailed };

  useEffect(() => {
    let isMounted = true;
    let shown = null;

    nativeAdManager
      .loadAd(latest.current.priorityList)
      .then((loaded) => {
        if (!isMounted) {
          // Left the screen before it arrived: keep it for the next slot
          nativeAdManager.returnUnusedAd(loaded);
          return;
        }
        shown = loaded;
        setNativeAd(loaded.ad);
        latest.current.onAdLoaded?.();
      })
      .catch((error) => {
        if (isMounted) latest.current.onAdFailed?.(error);
      });

    return () => {
      isMounted = false;
      shown?.ad.destroy();
    };
  }, []);

  return nativeAd;
};

export default useNativeAd;
