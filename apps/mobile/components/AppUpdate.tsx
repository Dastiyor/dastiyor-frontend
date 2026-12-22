import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as Updates from 'expo-updates';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { LogoMark } from '@/components/Logo';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import {
  attemptedUpdate, downloadUpdate, openedFromIcon, restartInto, updateKey, updatesEnabled,
  FOREGROUND_CHECK_MS, RESTART_MAX_MS, UPDATE_SCREEN_MAX_MS, UPDATE_SCREEN_WINDOW_MS,
} from '@/lib/app-update';

/**
 * watching: just launched, an update may still take over the screen.
 * updating: the update screen is up while the download finishes.
 * restarting: the update is ready and the app is about to reload.
 * done: the app is in use; it restarts only from the banner.
 */
type Phase = 'watching' | 'updating' | 'restarting' | 'done';

/** Wraps the navigator: shows the update screen at launch and the "update ready" banner later. */
export function AppUpdate({ children }: { children: ReactNode }) {
  const [enabled] = useState(updatesEnabled);
  return enabled ? <ActiveAppUpdate>{children}</ActiveAppUpdate> : <>{children}</>;
}

function ActiveAppUpdate({ children }: { children: ReactNode }) {
  const {
    isUpdateAvailable, isUpdatePending, isStartupProcedureRunning, availableUpdate, downloadedUpdate, currentlyRunning,
  } = Updates.useUpdates();
  const [phase, setPhase] = useState<Phase>('watching');
  // Null until storage and the launch source have answered.
  const [launch, setLaunch] = useState<{ fromIcon: boolean; attempted: string | null } | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const touched = useRef(false);
  const inTabs = (useSegments() as string[])[0] === '(tabs)';

  // isUpdatePending alone is not enough: native also sets it when a download ends with nothing new.
  const readyKey = isUpdatePending ? updateKey(downloadedUpdate) : null;
  const foundKey = readyKey ?? (isUpdateAvailable ? updateKey(availableUpdate) : null);
  const failedBefore = !!foundKey && foundKey === launch?.attempted;

  useEffect(() => {
    let mounted = true;
    Promise.all([openedFromIcon(), attemptedUpdate()]).then(([fromIcon, attempted]) => {
      if (mounted) setLaunch({ fromIcon, attempted });
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (phase !== 'watching' || !foundKey || !launch) return;
    if (!launch.fromIcon || failedBefore || touched.current || currentlyRunning.isEmergencyLaunch) return;
    if (AppState.currentState === 'background') return;
    // Sign-in may still be loading behind the splash, which would cover this screen.
    SplashScreen.hideAsync().catch(() => {});
    setPhase('updating');
  }, [phase, foundKey, launch, failedBefore, currentlyRunning.isEmergencyLaunch]);

  useEffect(() => {
    if (phase !== 'updating') return;
    if (readyKey) setPhase('restarting');
    else if (!isStartupProcedureRunning) setPhase('done'); // the download failed
  }, [phase, readyKey, isStartupProcedureRunning]);

  useEffect(() => {
    if (phase !== 'restarting' || !readyKey) return;
    restartInto(readyKey).catch(() => setPhase('done'));
  }, [phase, readyKey]);

  // Every phase but the last ends by itself.
  useEffect(() => {
    if (phase === 'done') return;
    const limit = { watching: UPDATE_SCREEN_WINDOW_MS, updating: UPDATE_SCREEN_MAX_MS, restarting: RESTART_MAX_MS }[phase];
    const timer = setTimeout(() => setPhase('done'), limit);
    return () => clearTimeout(timer);
  }, [phase]);

  // Many people never close the app, so the check at launch is not enough.
  const lastCheck = useRef(Date.now());
  const busy = isStartupProcedureRunning || isUpdatePending;
  useEffect(() => {
    if (busy) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || Date.now() - lastCheck.current < FOREGROUND_CHECK_MS) return;
      lastCheck.current = Date.now();
      void downloadUpdate();
    });
    return () => sub.remove();
  }, [busy]);

  // Only on the tabs: elsewhere a restart could lose a message or a form, and
  // the banner would cover their buttons.
  const showBanner = phase === 'done' && inTabs && !!launch && !!readyKey && !failedBefore && dismissed !== readyKey;

  return (
    <View
      style={styles.fill}
      onStartShouldSetResponderCapture={() => {
        touched.current = true;
        return false;
      }}
    >
      {children}
      {showBanner && <UpdateBanner onRestart={() => setPhase('restarting')} onDismiss={() => setDismissed(readyKey)} />}
      {(phase === 'updating' || phase === 'restarting') && <UpdateScreen />}
    </View>
  );
}

/** Looks like app/index and the splash, so the launch reads as one screen. */
function UpdateScreen() {
  const { t } = useLanguage();
  return (
    <View style={styles.screen} accessibilityViewIsModal accessibilityLiveRegion="polite">
      <StatusBar style="light" />
      <View style={styles.logoBox}>
        <LogoMark size={64} color="#2563EB" />
      </View>
      <Text style={styles.screenText}>{t.appUpdate.updating}</Text>
      <ActivityIndicator color="#FFFFFF" />
    </View>
  );
}

function UpdateBanner({ onRestart, onDismiss }: { onRestart: () => void; onDismiss: () => void }) {
  const { t } = useLanguage();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.banner,
        // Clears the tab bar and the "+" that rises above it.
        { bottom: Math.max(insets.bottom, 8) + 104, backgroundColor: colors.surface, borderColor: colors.border },
      ]}
      accessibilityLiveRegion="polite"
    >
      <Text style={[styles.bannerText, { color: colors.text }]}>{t.appUpdate.ready}</Text>
      <TouchableOpacity
        style={[styles.restart, { backgroundColor: colors.accent }]}
        onPress={onRestart}
        accessibilityRole="button"
      >
        <Text style={styles.restartText}>{t.appUpdate.restart}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={onDismiss} hitSlop={12} accessibilityRole="button" accessibilityLabel={t.appUpdate.later}>
        <Icon name="close" size={20} color={colors.textTertiary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10001,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
    padding: 32,
  },
  logoBox: {
    width: 120,
    height: 120,
    borderRadius: 28,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenText: { color: '#ffffff', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  banner: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#0F172A',
    shadowOpacity: 0.15,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  bannerText: { flex: 1, fontSize: 14, fontWeight: '600' },
  restart: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  restartText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
