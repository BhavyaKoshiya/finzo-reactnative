import { useEffect, useRef, useState } from 'react';
import { NativeAd, NativeAdEventType } from 'react-native-google-mobile-ads';

/**
 * Loads one Google native ad per mounted slot and destroys it on unmount.
 * @returns {object | null} The loaded ad, or null until it is ready (or if it failed)
 */
export const useNativeAd = ({ adUnitId, requestOptions, onAdLoaded, onAdFailed, onPaid }) => {
  const [nativeAd, setNativeAd] = useState(null);

  // Parents pass inline callbacks; a new one must not trigger another ad request
  const latest = useRef({});
  latest.current = { requestOptions, onAdLoaded, onAdFailed, onPaid };

  useEffect(() => {
    let isMounted = true;
    let loadedAd = null;

    NativeAd.createForAdRequest(adUnitId, latest.current.requestOptions)
      .then((ad) => {
        if (!isMounted) {
          ad.destroy();
          return;
        }
        loadedAd = ad;
        ad.addAdEventListener(NativeAdEventType.PAID, (paid) => latest.current.onPaid?.(paid));
        setNativeAd(ad);
        latest.current.onAdLoaded?.();
      })
      .catch((error) => {
        if (isMounted) latest.current.onAdFailed?.(error);
      });

    return () => {
      isMounted = false;
      loadedAd?.destroy();
    };
  }, [adUnitId]);

  return nativeAd;
};

export default useNativeAd;
