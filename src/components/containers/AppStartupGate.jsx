import React, { useCallback, useState, useEffect, useRef } from 'react';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { useDispatch, useSelector, useStore } from 'react-redux';
import BootSplash from 'react-native-bootsplash';
import connectivityService from '../../services/connectivityService';
import { selectIsOnline, setConnectivityState } from '../../store/slices/connectivitySlice';
import { applyDetectedCurrency, selectCurrencySetupDone } from '../../store/slices/settingsSlice';
import { detectDeviceCurrency } from '../../services/currencyDetectionService';
import adService from '../../services/adService';
import { realtimeConfigService } from '../../config/realtimeConfigService';
import { selectIsAdFree } from '../../store/slices/rewardsSlice';
import logger from '../../services/logger';

/**
 * Longest the launch screen waits for ads to start and the startup (app open) ad to
 * load, unless the remote ad config sets `appOpenWaitTime`. An ad that loads later is
 * dropped, so no ad ever appears over a screen the user is already using.
 */
export const AD_STARTUP_TIMEOUT_MS = 8000;

/**
 * - STARTING: the launch screen is up while ads start and the startup ad shows
 * - WAITING_FOR_INTERNET: launched offline; the "Internet Connection Required" screen is up
 *   and the startup ad is still owed once the device is online
 * - READY: the app is on screen; no startup ad may appear any more
 */
const PHASES = {
  STARTING: 'starting',
  WAITING_FOR_INTERNET: 'waiting_for_internet',
  READY: 'ready',
};

const isAdFreeNow = (state) => {
  try {
    return Boolean(selectIsAdFree(state));
  } catch (_err) {
    // Missing or migrated rewards state: treat as not ad-free
    return false;
  }
};

/**
 * Starts ads and remote config, then waits for the startup (app open) ad to finish.
 * The whole wait is bounded by AD_STARTUP_TIMEOUT_MS (or the remote `appOpenWaitTime`).
 */
const runOnlineStartup = async (isAdFree) => {
  const startedAt = Date.now();
  const remainingTime = (budgetMs) => Math.max(0, budgetMs - (Date.now() - startedAt));

  if (__DEV__) {
    logger.info('AppStartupGate: Starting ad initialization and preloading (8s max Splash wait)');
  }

  const startupTasksPromise = Promise.allSettled([
    adService.initialize(),
    realtimeConfigService.initialize(),
  ]);

  let timerId = null;
  let timedOut = false;
  const timeoutPromise = new Promise((resolve) => {
    timerId = setTimeout(() => {
      timedOut = true;
      if (__DEV__) {
        logger.info('AppStartupGate: ad startup wait limit reached; continuing app startup while ads continue loading in background');
      }
      resolve('TIMEOUT');
    }, AD_STARTUP_TIMEOUT_MS);
  });

  try {
    await Promise.race([startupTasksPromise, timeoutPromise]);
  } finally {
    clearTimeout(timerId);
  }

  // Keep the launch screen up while the startup ad loads and shows, within the same budget
  // (the remote ad config, now loaded, may shorten or lengthen it)
  if (!timedOut && !isAdFree) {
    await adService.waitForStartupAd(remainingTime(adService.getStartupAdWaitMs(AD_STARTUP_TIMEOUT_MS)));
  }
};

export const AppStartupGate = ({ children }) => {
  const dispatch = useDispatch();
  const store = useStore();
  const isOnline = useSelector(selectIsOnline);
  const [phase, setPhase] = useState(PHASES.STARTING);
  const phaseRef = useRef(PHASES.STARTING);
  const isMountedRef = useRef(true);

  const changePhase = useCallback((nextPhase) => {
    phaseRef.current = nextPhase;
    if (isMountedRef.current) setPhase(nextPhase);
  }, []);

  /** Runs the online startup, then opens the app whatever happened. */
  const startOnline = useCallback(async () => {
    const isAdFree = isAdFreeNow(store.getState());
    // Ad-free time also covers the startup ad
    if (isAdFree) adService.endStartupAd();

    try {
      await runOnlineStartup(isAdFree);
    } catch (err) {
      if (__DEV__) {
        logger.warn('AppStartupGate: Tolerated startup initialization error', { error: err?.message });
      }
    } finally {
      // No startup ad may appear once the app is on screen
      adService.endStartupAd();
      changePhase(PHASES.READY);
    }
  }, [store, changePhase]);

  useEffect(() => {
    isMountedRef.current = true;

    const performStartupInit = async () => {
      // Fresh install only: pick the currency once from the device (offline, instant)
      if (!selectCurrencySetupDone(store.getState())) {
        dispatch(applyDetectedCurrency(detectDeviceCurrency()));
      }

      const initialConn = await connectivityService.getConnectivityState();
      if (isMountedRef.current) {
        dispatch(setConnectivityState(initialConn));
      }

      // Connected to a network without working internet counts as offline (see connectivityService)
      if (initialConn?.isConnected && initialConn.isInternetReachable !== false) {
        await startOnline();
      } else if (isAdFreeNow(store.getState())) {
        adService.endStartupAd();
        changePhase(PHASES.READY);
      } else {
        // Don't start ads or end the startup ad here: the plugin allows one startup ad per
        // launch, and a failed offline start would use it up.
        if (__DEV__) {
          logger.info('AppStartupGate: Device is offline at startup; startup ad waits for internet');
        }
        changePhase(PHASES.WAITING_FOR_INTERNET);
      }

      if (isMountedRef.current) {
        try {
          await BootSplash.hide({ fade: true });
        } catch (splashErr) {
          // Tolerated in unit test environment
        }
      }
    };

    performStartupInit();

    // Global subscriber for live NetInfo changes
    const unsubscribe = connectivityService.subscribeToConnectivity((connState) => {
      if (isMountedRef.current) {
        dispatch(setConnectivityState(connState));
      }
      // Retry ads and remote config on reconnect, in case they failed to start earlier.
      // Both calls are no-ops when already initialized or in progress.
      if (isMountedRef.current && connState?.isConnected && phaseRef.current === PHASES.READY) {
        adService.initialize();
        realtimeConfigService.initialize();
      }
    });

    return () => {
      isMountedRef.current = false;
      unsubscribe();
    };
  }, [dispatch, store, startOnline, changePhase]);

  // Launched offline and now online: go through the normal startup before opening the app
  const isResumingStartup = phase === PHASES.WAITING_FOR_INTERNET && isOnline;
  useEffect(() => {
    if (!isResumingStartup) return;
    changePhase(PHASES.STARTING);
    startOnline();
  }, [isResumingStartup, changePhase, startOnline]);

  if (phase === PHASES.STARTING || isResumingStartup) {
    // Covered by the native BootSplash on a normal launch; after an offline launch the splash
    // is already gone, so the spinner shows that the app is loading
    return (
      <View style={styles.gateContainer}>
        <ActivityIndicator size="large" color="#FFFFFF" />
      </View>
    );
  }

  return children;
};

const styles = StyleSheet.create({
  gateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0055FD', // LoanPilot brand background matching the launcher icon and splash
  },
});

export default AppStartupGate;
