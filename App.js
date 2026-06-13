import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider, useDispatch } from 'react-redux';

import StartupBanner from './src/components/StartupBanner';
import AppNavigator from './src/navigation/AppNavigator.jsx';
import { hydrateSettings } from './src/redux/settingsSlice';
import { store } from './src/redux/store';
import { hydrateWorkoutState } from './src/redux/workoutSlice';
import { loadPersistedAppState, savePersistedAppState } from './src/services/storage';
import { createAppNavigationTheme, useAppTheme } from './src/theme';

function FitSyncAppShell({ onReady }) {
  const dispatch = useDispatch();
  const colors = useAppTheme();
  const navigationTheme = useMemo(() => createAppNavigationTheme(colors), [colors]);
  const shellStyles = useMemo(() => createShellStyles(colors), [colors]);
  const [startupVisible, setStartupVisible] = useState(false);
  const [startupMessage, setStartupMessage] = useState('FitSync Messaging Nodes Initialized');
  const bannerTimer = useRef(null);
  const hydrationReady = useRef(false);
  const saveTimer = useRef(null);
  const readyNotified = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      try {
        const persistedState = await loadPersistedAppState();

        if (cancelled) {
          return;
        }

        if (persistedState?.workout) {
          dispatch(hydrateWorkoutState(persistedState.workout));
        }

        if (persistedState?.settings) {
          dispatch(hydrateSettings(persistedState.settings));
        }
      } catch {
        // Keep the app usable even if local hydration fails.
      } finally {
        hydrationReady.current = true;

        if (!cancelled && !readyNotified.current) {
          readyNotified.current = true;
          onReady?.();
        }
      }
    };

    bootstrap();

    const unsubscribe = store.subscribe(() => {
      if (!hydrationReady.current || cancelled) {
        return;
      }

      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
      }

      saveTimer.current = setTimeout(() => {
        const currentState = store.getState();

        savePersistedAppState({
          workout: currentState.workout,
          settings: currentState.settings,
          aiPlan: currentState.workout?.aiPlan ?? null,
        }).catch(() => {
          // AsyncStorage failures should not block the UI.
        });
      }, 250);
    });

    return () => {
      cancelled = true;
      unsubscribe();
      if (bannerTimer.current) {
        clearTimeout(bannerTimer.current);
      }
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
      }
    };
  }, [dispatch, onReady]);

  useEffect(() => {
    if (!startupVisible) {
      return undefined;
    }

    bannerTimer.current = setTimeout(() => {
      setStartupVisible(false);
    }, 2200);

    return () => {
      if (bannerTimer.current) {
        clearTimeout(bannerTimer.current);
      }
    };
  }, [startupVisible]);

  return (
    <View style={shellStyles.appFrame}>
      <NavigationContainer theme={navigationTheme}>
        <AppNavigator />
      </NavigationContainer>
      <StartupBanner visible={startupVisible} message={startupMessage} />
    </View>
  );
}

export default function App() {
  return (
    <Provider store={store}>
      <AppRoot />
    </Provider>
  );
}

function AppRoot() {
  const colors = useAppTheme();
  const [isShellReady, setIsShellReady] = useState(false);
  const [minimumDelayDone, setMinimumDelayDone] = useState(false);
  const [isLaunchLogoReady, setIsLaunchLogoReady] = useState(false);

  useEffect(() => {
    if (!isLaunchLogoReady) {
      return undefined;
    }

    const timer = setTimeout(() => {
      setMinimumDelayDone(true);
    }, 3000);

    return () => clearTimeout(timer);
  }, [isLaunchLogoReady]);

  const showLaunchOverlay = !(isShellReady && minimumDelayDone && isLaunchLogoReady);

  const handleShellReady = useCallback(() => {
    setIsShellReady(true);
  }, []);

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: colors.background }]}>
      <SafeAreaProvider>
        <StatusBar style={showLaunchOverlay ? 'dark' : colors.mode === 'dark' ? 'light' : 'dark'} />
        <FitSyncAppShell onReady={handleShellReady} />
        {showLaunchOverlay ? (
          <View pointerEvents="none" style={styles.launchOverlay}>
            <Image
              source={require('./assets/images/FitSync1.png')}
              style={isLaunchLogoReady ? styles.launchLogo : styles.logoPreload}
              onLoadEnd={() => setIsLaunchLogoReady(true)}
            />
            {isLaunchLogoReady ? <Text style={styles.launchTitle}>Welcome Folks!</Text> : null}
            {isLaunchLogoReady ? <Text style={styles.launchSubtitle}>FitSync, your only fitness companion!</Text> : null}
          </View>
        ) : null}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  launchOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    zIndex: 100,
  },
  launchLogo: {
    width: 120,
    height: 120,
    borderRadius: 24,
    marginBottom: 20,
  },
  logoPreload: {
    width: 1,
    height: 1,
    opacity: 0,
  },
  launchTitle: {
    fontSize: 36,
    fontWeight: '900',
    color: '#0A0A0A',
    textAlign: 'center',
  },
  launchSubtitle: {
    marginTop: 8,
    fontSize: 18,
    color: '#38434D',
    textAlign: 'center',
  },
});

function createShellStyles(colors) {
  return StyleSheet.create({
    appFrame: {
      flex: 1,
      backgroundColor: colors.background,
    },
  });
}