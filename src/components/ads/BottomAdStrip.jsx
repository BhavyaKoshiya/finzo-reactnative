import React, { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import AdPlacement from './AdPlacement';
import { AD_PLACEMENTS } from '../../services/ads/adPlacementConstants';

/**
 * Slim native ad fixed under a page opened from the tabs. Hidden while the keyboard is open,
 * so it never sits next to the keys. Takes no space until an ad has loaded.
 */
export const BottomAdStrip = ({ bottomInset = 0, onVisibleChange }) => {
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [hasAd, setHasAd] = useState(false);

  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', () => setIsKeyboardOpen(true)),
      Keyboard.addListener('keyboardDidHide', () => setIsKeyboardOpen(false)),
    ];
    return () => subscriptions.forEach((subscription) => subscription?.remove?.());
  }, []);

  const isVisible = hasAd && !isKeyboardOpen;
  useEffect(() => {
    onVisibleChange?.(isVisible);
  }, [isVisible, onVisibleChange]);

  return (
    <View style={[isVisible && { paddingBottom: bottomInset }, isKeyboardOpen && styles.hidden]}>
      <View
        onLayout={({ nativeEvent }) => {
          if (!isKeyboardOpen) setHasAd(nativeEvent.layout.height > 0);
        }}
      >
        <AdPlacement screen="tabs" placementId={AD_PLACEMENTS.PAGE_BOTTOM_BANNER} adType="banner" />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  hidden: {
    display: 'none',
  },
});

export default BottomAdStrip;
