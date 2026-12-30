import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  NativeAdView,
  NativeAsset,
  NativeAssetType,
  NativeMediaView,
} from 'react-native-google-mobile-ads';
import AppText from '../common/AppText';
import AdBadge from './AdBadge';
import { useAppTheme } from '../../hooks/useAppTheme';
import { useNativeAd } from '../../hooks/useNativeAd';

/**
 * Native ad with media, placed between content sections.
 * Looks like the app's own cards (AppCard, PrimaryButton) in light and dark mode, with the
 * mandatory "Ad" label. Renders nothing until an ad loads.
 */
export const InlineNativeAd = ({ ctaBackgroundColor, ctaTextColor, ...adRequest }) => {
  const { currentTheme } = useAppTheme();
  const nativeAd = useNativeAd(adRequest);

  if (!nativeAd) return null;

  return (
    <NativeAdView nativeAd={nativeAd}>
      {/* NativeAdView itself doesn't draw borders or rounded corners */}
      <View
        style={[
          styles.container,
          { backgroundColor: currentTheme.card, borderColor: currentTheme.cardBorder },
        ]}
      >
        <View style={styles.attributionRow}>
          <AdBadge />
          {nativeAd.icon?.url ? (
            <NativeAsset assetType={NativeAssetType.ICON}>
              <Image source={{ uri: nativeAd.icon.url }} style={styles.icon} />
            </NativeAsset>
          ) : null}
          {nativeAd.advertiser ? (
            <NativeAsset assetType={NativeAssetType.ADVERTISER}>
              <AppText numberOfLines={1} color={currentTheme.textSecondary} style={styles.advertiser}>
                {nativeAd.advertiser}
              </AppText>
            </NativeAsset>
          ) : null}
        </View>

        <NativeAsset assetType={NativeAssetType.HEADLINE}>
          <AppText variant="cardTitle" numberOfLines={2} style={styles.headline}>
            {nativeAd.headline}
          </AppText>
        </NativeAsset>

        {nativeAd.body ? (
          <NativeAsset assetType={NativeAssetType.BODY}>
            <AppText variant="bodySmall" numberOfLines={2} style={styles.body}>
              {nativeAd.body}
            </AppText>
          </NativeAsset>
        ) : null}

        <NativeMediaView style={styles.media} resizeMode="cover" />

        {nativeAd.callToAction ? (
          <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
            {/* Must be a bare Text: on Android a View swallows the tap before the SDK sees it */}
            <AppText
              variant="button"
              numberOfLines={1}
              color={ctaTextColor || '#FFFFFF'}
              style={[styles.cta, { backgroundColor: ctaBackgroundColor || currentTheme.primary }]}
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
    borderWidth: 1,
    borderRadius: 16,
  },
  attributionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginTop: 10,
  },
  icon: {
    width: 18,
    height: 18,
    borderRadius: 4,
    marginRight: 6,
  },
  advertiser: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  headline: {
    marginHorizontal: 12,
    marginTop: 6,
    marginBottom: 4,
  },
  body: {
    marginHorizontal: 12,
    marginBottom: 8,
  },
  media: {
    // NativeMediaView takes the picture's own shape, so the width follows from the height
    height: 160,
    maxWidth: '100%',
    alignSelf: 'center',
    borderRadius: 8,
    marginHorizontal: 12,
    marginBottom: 8,
    overflow: 'hidden',
  },
  cta: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    overflow: 'hidden',
    textAlign: 'center',
    marginHorizontal: 12,
    marginBottom: 12,
  },
});

export default InlineNativeAd;
