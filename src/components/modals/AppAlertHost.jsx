import React, { useRef, useSyncExternalStore } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';
import { CheckCircle2, CircleAlert, Info, TriangleAlert } from 'lucide-react-native';
import AppText from '../common/AppText';
import AppIcon from '../common/AppIcon';
import PrimaryButton from '../buttons/PrimaryButton';
import SecondaryButton from '../buttons/SecondaryButton';
import { useAppTheme } from '../../hooks/useAppTheme';
import AppAlert, { ALERT_TONES } from '../../services/appAlert';

const TONE_ICONS = {
  [ALERT_TONES.INFO]: Info,
  [ALERT_TONES.SUCCESS]: CheckCircle2,
  [ALERT_TONES.WARNING]: TriangleAlert,
  [ALERT_TONES.ERROR]: CircleAlert,
};

// Longer labels do not fit next to each other on small phones
const MAX_SIDE_BY_SIDE_LABEL = 12;

const isCancel = (button) => button.style === 'cancel';

const getToneColors = (tone, theme) => ({
  [ALERT_TONES.INFO]: { color: theme.primary, background: theme.primaryLight },
  [ALERT_TONES.SUCCESS]: { color: theme.success, background: theme.successLight },
  [ALERT_TONES.WARNING]: { color: theme.error, background: theme.errorLight },
  [ALERT_TONES.ERROR]: { color: theme.error, background: theme.errorLight },
}[tone]);

const AlertCard = ({ alert }) => {
  const { currentTheme } = useAppTheme();
  const { id, tone, title, message, buttons } = alert;
  const toneColors = getToneColors(tone, currentTheme);

  // The last button that is not a cancel is the main action
  const mainButton = [...buttons].reverse().find((button) => !isCancel(button)) || buttons[0];
  const otherButtons = buttons.filter((button) => button !== mainButton);
  const isSideBySide = buttons.length === 2
    && buttons.every((button) => button.text.length <= MAX_SIDE_BY_SIDE_LABEL);
  const buttonStyle = isSideBySide ? styles.sideBySideButton : styles.stackedButton;

  const main = (
    <PrimaryButton
      key="main"
      title={mainButton.text}
      onPress={() => AppAlert.press(id, mainButton)}
      style={[buttonStyle, mainButton.style === 'destructive' && { backgroundColor: currentTheme.error }]}
    />
  );
  const others = otherButtons.map((button) => (
    <SecondaryButton
      key={button.text}
      title={button.text}
      onPress={() => AppAlert.press(id, button)}
      style={buttonStyle}
    />
  ));

  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <View
        accessibilityRole="alert"
        style={[styles.card, { backgroundColor: currentTheme.surface, borderColor: currentTheme.border }]}
      >
        <View style={[styles.iconCircle, { backgroundColor: toneColors.background }]}>
          <AppIcon icon={TONE_ICONS[tone]} size={28} color={toneColors.color} />
        </View>

        {title ? (
          <AppText variant="sectionTitle" align="center" accessibilityRole="header" style={styles.title}>
            {title}
          </AppText>
        ) : null}

        {message ? (
          <ScrollView style={styles.messageScroll} alwaysBounceVertical={false}>
            <AppText variant="body" align="center" color={currentTheme.textSecondary}>
              {message}
            </AppText>
          </ScrollView>
        ) : null}

        <View style={[styles.buttons, isSideBySide && styles.buttonsSideBySide]}>
          {isSideBySide ? [...others, main] : [main, ...others]}
        </View>
      </View>
    </View>
  );
};

/** Draws the popups opened with AppAlert. */
export const AppAlertHost = () => {
  const current = useSyncExternalStore(AppAlert.subscribe, AppAlert.getCurrent);

  // Keeps the closed popup on screen while it fades out
  const lastShown = useRef(null);
  if (current) lastShown.current = current;
  const shown = current || lastShown.current;

  if (Platform.OS === 'ios') {
    // iOS cannot open a second Modal over one that is already open, such as the save goal sheet
    return current ? <FullWindowOverlay><AlertCard alert={current} /></FullWindowOverlay> : null;
  }

  const handleBack = () => {
    if (!current) return;
    const { id, buttons } = current;
    const backButton = buttons.length === 1 ? buttons[0] : buttons.find(isCancel);
    if (backButton) AppAlert.press(id, backButton);
  };

  return (
    <Modal
      visible={Boolean(current)}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={handleBack}
    >
      {shown ? <AlertCard key={shown.id} alert={shown} /> : null}
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '85%',
    padding: 24,
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    marginBottom: 8,
  },
  messageScroll: {
    width: '100%',
    flexGrow: 0,
    flexShrink: 1,
  },
  buttons: {
    width: '100%',
    gap: 10,
    marginTop: 24,
  },
  buttonsSideBySide: {
    flexDirection: 'row',
  },
  sideBySideButton: {
    flex: 1,
  },
  stackedButton: {
    width: '100%',
  },
});

export default AppAlertHost;
