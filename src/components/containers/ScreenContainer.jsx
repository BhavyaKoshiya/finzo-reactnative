import React, { forwardRef, useState } from 'react';
import {
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../hooks/useAppTheme';
import { ScrollSignalContext, createScrollSignal } from '../../hooks/useNearViewport';
import BottomAdStrip from '../ads/BottomAdStrip';

export const ScreenContainer = forwardRef(({
  children,
  header = null,
  scrollable = false,
  backgroundColor,
  paddingHorizontal = 16,
  contentContainerStyle,
  style,
  keyboardVerticalOffset = 0,
  useSafeAreaTop = true,
  useSafeAreaBottom = true,
  scrollViewRef,
  /** Shows a slim ad under the page; for pages outside the tabs, which have their own */
  bottomAd = false,
  ...otherProps
}, ref) => {
  const insets = useSafeAreaInsets();
  const { currentTheme } = useAppTheme();
  const [scrollSignal] = useState(createScrollSignal);
  const [isBottomAdVisible, setIsBottomAdVisible] = useState(false);

  const containerBg = backgroundColor || currentTheme.background;
  const targetScrollRef = ref || scrollViewRef;

  const contentStyle = [
    styles.content,
    { paddingHorizontal },
    contentContainerStyle,
  ];

  const safeAreaInsetsStyle = {
    paddingTop: header ? 0 : useSafeAreaTop ? insets.top : 0,
    // The ad strip sits above the system bar itself
    paddingBottom: useSafeAreaBottom && !isBottomAdVisible ? insets.bottom : 0,
    paddingLeft: insets.left,
    paddingRight: insets.right,
  };

  const fixedHeaderStyle = {
    backgroundColor: containerBg,
  };

  return (
    <KeyboardAvoidingView
      style={[styles.keyboardView, { backgroundColor: containerBg }, style]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={keyboardVerticalOffset}
      {...otherProps}
    >
      {header && (
        <View style={[styles.fixedHeaderContainer, fixedHeaderStyle]}>
          {header}
        </View>
      )}

      <View style={[styles.safeAreaContainer, safeAreaInsetsStyle]}>
        {scrollable ? (
          <ScrollView
            ref={targetScrollRef}
            style={styles.scroll}
            contentContainerStyle={contentStyle}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onScroll={scrollSignal.notify}
            onContentSizeChange={scrollSignal.notify}
            scrollEventThrottle={100}
          >
            <ScrollSignalContext.Provider value={scrollSignal}>
              {children}
            </ScrollSignalContext.Provider>
          </ScrollView>
        ) : (
          <View style={[styles.staticContainer, contentStyle]}>
            {children}
          </View>
        )}
      </View>

      {bottomAd && (
        <BottomAdStrip bottomInset={insets.bottom} onVisibleChange={setIsBottomAdVisible} />
      )}
    </KeyboardAvoidingView>
  );
});

ScreenContainer.displayName = 'ScreenContainer';

const styles = StyleSheet.create({
  keyboardView: {
    flex: 1,
  },
  fixedHeaderContainer: {
    zIndex: 100,
    elevation: 4,
    width: '100%',
  },
  safeAreaContainer: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingVertical: 12,
  },
  staticContainer: {
    flex: 1,
  },
});

export default ScreenContainer;
