/**
 * Themed replacement for React Native's Alert. Popups are queued here and drawn one at a time
 * by AppAlertHost, which is mounted once at the app root.
 */
export const ALERT_TONES = {
  INFO: 'info',
  SUCCESS: 'success',
  WARNING: 'warning',
  ERROR: 'error',
};

const DEFAULT_BUTTONS = [{ text: 'OK' }];

let queue = [];
let nextId = 1;
const listeners = new Set();

const setQueue = (newQueue) => {
  queue = newQueue;
  listeners.forEach((listener) => listener());
};

const show = (tone, title, message = '', buttons = DEFAULT_BUTTONS) => {
  const alert = {
    id: nextId,
    tone,
    title: title || '',
    message: message || '',
    buttons: buttons?.length ? buttons : DEFAULT_BUTTONS,
  };
  nextId += 1;
  setQueue([...queue, alert]);
};

export const AppAlert = {
  /** Same arguments as Alert.alert. A destructive button makes it a warning. */
  alert: (title, message, buttons) => {
    const isWarning = buttons?.some((button) => button.style === 'destructive');
    show(isWarning ? ALERT_TONES.WARNING : ALERT_TONES.INFO, title, message, buttons);
  },
  success: (title, message, buttons) => show(ALERT_TONES.SUCCESS, title, message, buttons),
  error: (title, message, buttons) => show(ALERT_TONES.ERROR, title, message, buttons),

  /**
   * Closes a popup and then runs the button's action, so that a popup opened by the action comes
   * next. A second tap on the same popup does nothing.
   */
  press: (id, button) => {
    if (!queue.some((alert) => alert.id === id)) return;
    setQueue(queue.filter((alert) => alert.id !== id));
    button?.onPress?.();
  },

  getCurrent: () => queue[0] || null,
  subscribe: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export default AppAlert;
