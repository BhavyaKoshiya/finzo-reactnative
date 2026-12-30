import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  NativeAdView,
  NativeAsset,
  NativeAssetType,
} from 'react-native-google-mobile-ads';
import AppText from '../common/AppText';
import AdBadge from './AdBadge';
import { useAppTheme } from '../../hooks/useAppTheme';
import { useNativeAd } from '../../hooks/useNativeAd';

/**
 * Native ad laid out as a slim, full-width banner strip.
 * Follows the app theme and always shows the "Ad" label. Renders nothing until an ad loads.
 */
export const NativeBannerAd = ({ ctaBackgroundColor, ctaTextColor, ...adRequest }) => {
  const { currentTheme } = useAppTheme();
  const nativeAd = useNativeAd(adRequest);

  if (!nativeAd) return null;

  return (
    <NativeAdView nativeAd={nativeAd} style={styles.adView}>
      {/* NativeAdView itself doesn't draw borders or rounded corners */}
      <View
        style={[
          styles.container,
          { backgroundColor: currentTheme.card, borderColor: currentTheme.cardBorder },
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
              <AdBadge />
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
                color={ctaTextColor || '#FFFFFF'}
                style={[styles.cta, { backgroundColor: ctaBackgroundColor || currentTheme.primary }]}
              >
                {nativeAd.callToAction}
              </AppText>
            </NativeAsset>
          ) : null}
        </View>
      </View>
    </NativeAdView>
  );
};

const styles = StyleSheet.create({
  adView: {
    width: '100%',
  },
  container: {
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
