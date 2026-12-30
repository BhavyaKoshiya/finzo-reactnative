import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import {
  NativeAdView,
  NativeAsset,
  NativeAssetType,
  NativeMediaView,
} from 'react-native-google-mobile-ads';
import { resolveAdBadge } from 'react-native-marketing-plugin';
import { useAppTheme } from '../../hooks/useAppTheme';
import { useNativeAd } from '../../hooks/useNativeAd';

/**
 * Native ad with media, placed between content sections.
 * Same layout as react-native-marketing-plugin's NativeAdComponent, whose colours are fixed
 * for light mode; this one follows the app theme. Renders nothing until an ad loads.
 */
export const InlineNativeAd = ({ ctaBackgroundColor, ctaTextColor, ...adRequest }) => {
  const { currentTheme } = useAppTheme();
  const nativeAd = useNativeAd(adRequest);

  if (!nativeAd) return null;

  const badge = resolveAdBadge();

  return (
    <NativeAdView
      nativeAd={nativeAd}
      style={[
        styles.container,
        { backgroundColor: currentTheme.background, borderColor: currentTheme.border },
      ]}
    >
      <View style={styles.attributionRow}>
        <View
          style={[styles.badge, { backgroundColor: badge.backgroundColor }]}
          accessible
          accessibilityLabel={badge.text}
        >
          <Text style={[styles.badgeText, { color: badge.textColor }]}>{badge.text}</Text>
        </View>
        {nativeAd.icon?.url ? (
          <NativeAsset assetType={NativeAssetType.ICON}>
            <Image source={{ uri: nativeAd.icon.url }} style={styles.icon} />
          </NativeAsset>
        ) : null}
        {nativeAd.advertiser ? (
          <NativeAsset assetType={NativeAssetType.ADVERTISER}>
            <Text numberOfLines={1} style={[styles.advertiser, { color: currentTheme.textSecondary }]}>
              {nativeAd.advertiser}
            </Text>
          </NativeAsset>
        ) : null}
      </View>

      <NativeAsset assetType={NativeAssetType.HEADLINE}>
        <Text numberOfLines={2} style={[styles.headline, { color: currentTheme.textPrimary }]}>
          {nativeAd.headline}
        </Text>
      </NativeAsset>

      {nativeAd.body ? (
        <NativeAsset assetType={NativeAssetType.BODY}>
          <Text numberOfLines={2} style={[styles.body, { color: currentTheme.textSecondary }]}>
            {nativeAd.body}
          </Text>
        </NativeAsset>
      ) : null}

      <NativeMediaView style={styles.media} resizeMode="cover" />

      {nativeAd.callToAction ? (
        <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
          {/* Must be a bare Text: on Android a View swallows the tap before the SDK sees it */}
          <Text
            style={[
              styles.cta,
              {
                backgroundColor: ctaBackgroundColor || currentTheme.primary,
                color: ctaTextColor || '#FFFFFF',
              },
            ]}
          >
            {nativeAd.callToAction}
          </Text>
        </NativeAsset>
      ) : null}
    </NativeAdView>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: 10,
    alignSelf: 'center',
    marginHorizontal: 16,
    marginVertical: 12,
  },
  attributionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginTop: 10,
  },
  badge: {
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginRight: 6,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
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
  },
  headline: {
    fontSize: 16,
    fontWeight: 'bold',
    marginHorizontal: 12,
    marginTop: 6,
    marginBottom: 4,
  },
  body: {
    fontSize: 14,
    marginHorizontal: 12,
    marginBottom: 8,
  },
  media: {
    width: 'auto',
    height: 160,
    borderRadius: 8,
    marginHorizontal: 12,
    marginBottom: 8,
    overflow: 'hidden',
  },
  cta: {
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    overflow: 'hidden',
    textAlign: 'center',
    marginHorizontal: 12,
    marginBottom: 12,
    fontSize: 16,
    fontWeight: '700',
  },
});

export default InlineNativeAd;
