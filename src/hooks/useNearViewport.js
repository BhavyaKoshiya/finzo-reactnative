import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Dimensions } from 'react-native';

/** Tells ad slots that the page around them scrolled or changed height. */
export const ScrollSignalContext = createContext(null);

export const createScrollSignal = () => {
  const listeners = new Set();
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    notify: () => listeners.forEach((listener) => listener()),
  };
};

/**
 * Becomes true once the slot is on screen or less than one screen below it, and stays true.
 * Slots already scrolled past wait until the user comes back, so nothing above the reader
 * grows and moves the page. Outside a scrolling ScreenContainer it is always true.
 */
export const useNearViewport = () => {
  const signal = useContext(ScrollSignalContext);
  const slotRef = useRef(null);
  const [isNear, setIsNear] = useState(!signal);

  const check = useCallback(() => {
    slotRef.current?.measureInWindow?.((_x, y, width) => {
      const isLaidOut = width > 0;
      if (isLaidOut && y >= 0 && y < Dimensions.get('window').height * 2) setIsNear(true);
    });
  }, []);

  useEffect(() => {
    if (isNear || !signal) return undefined;
    return signal.subscribe(check);
  }, [isNear, signal, check]);

  return { slotRef, isNear, check };
};

export default useNearViewport;
