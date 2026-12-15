import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  NativeAd,
  NativeAdEventType,
  NativeAdView,
  NativeAsset,
  NativeAssetType,
} from 'react-native-google-mobile-ads';
import { resolveAdBadge } from 'react-native-marketing-plugin';
import AppText from '../common/AppText';
import { useAppTheme } from '../../hooks/useAppTheme';

/**
 * Native ad laid out as a slim, full-width banner strip.
 * The "Ad" label is mandatory (Google's native ads policy) and shares the app-wide
 * badge settings of react-native-marketing-plugin. Renders nothing until an ad loads.
 */
export const NativeBannerAd = ({ adUnitId, requestOptions, onAdLoaded, onAdFailed, onPaid }) => {
  const { currentTheme } = useAppTheme();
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

  if (!nativeAd) return null;

  const badge = resolveAdBadge();

  return (
    <NativeAdView
      nativeAd={nativeAd}
      style={[
        styles.container,
        { backgroundColor: currentTheme.surfaceSubtle, borderColor: currentTheme.border },
      ]}
    >
      <View style={styles.row}>
        {nativeAd.icon?.url ? (
          <NativeAsset assetType={NativeAssetType.ICON}>
            <Image source={{ uri: nativeAd.icon.url }} style={styles.icon} />
          </NativeAsset>
        ) : null}

        <View style={styles.textColumn}>
          <View style={styles.attributionRow}>
            <View
              style={[styles.badge, { backgroundColor: badge.backgroundColor }]}
              accessible
              accessibilityLabel={badge.text}
            >
              <AppText color={badge.textColor} style={styles.badgeText}>
                {badge.text}
              </AppText>
            </View>
            {nativeAd.advertiser ? (
              <NativeAsset assetType={NativeAssetType.ADVERTISER}>
                <AppText numberOfLines={1} color={currentTheme.textSecondary} style={styles.advertiser}>
                  {nativeAd.advertiser}
                </AppText>
              </NativeAsset>
            ) : null}
          </View>
          <NativeAsset assetType={NativeAssetType.HEADLINE}>
            <AppText numberOfLines={2} style={styles.headline}>
              {nativeAd.headline}
            </AppText>
          </NativeAsset>
        </View>

        {nativeAd.callToAction ? (
          <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
            {/* Must be a bare Text: on Android a View swallows the tap before the SDK sees it */}
            <AppText
              numberOfLines={1}
              color="#FFFFFF"
              style={[styles.cta, { backgroundColor: currentTheme.primary }]}
            >
              {nativeAd.callToAction}
            </AppText>
          </NativeAsset>
        ) : null}
      </View>
    </NativeAdView>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingVertical: 6,
    paddingLeft: 10,
    // Keeps the button clear of the AdChoices icon the SDK draws in the top right corner
    paddingRight: 26,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 6,
    marginRight: 10,
  },
  textColumn: {
    flex: 1,
  },
  attributionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  badge: {
    borderRadius: 3,
    paddingHorizontal: 5,
    marginRight: 6,
  },
  badgeText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
  },
  advertiser: {
    flexShrink: 1,
    fontSize: 11,
    lineHeight: 14,
  },
  headline: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
  },
  cta: {
    maxWidth: 110,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginLeft: 10,
    overflow: 'hidden',
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
});

export default NativeBannerAd;
