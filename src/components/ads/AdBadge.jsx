import React from 'react';
import { StyleSheet, View } from 'react-native';
import { resolveAdBadge } from 'react-native-marketing-plugin';
import AppText from '../common/AppText';
import { useAppTheme } from '../../hooks/useAppTheme';

/**
 * The "Ad" label in the app's colours. Google's native ads policy requires it on every
 * native ad, so there is no way to hide it; the plugin falls back to "Ad" for an empty text.
 */
export const AdBadge = () => {
  const { currentTheme } = useAppTheme();
  const { text } = resolveAdBadge();

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: currentTheme.primaryLight, borderColor: currentTheme.primary },
      ]}
      accessible
      accessibilityLabel={text}
    >
      <AppText color={currentTheme.textPrimary} style={styles.text}>
        {text}
      </AppText>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    marginRight: 6,
  },
  text: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
  },
});

export default AdBadge;
