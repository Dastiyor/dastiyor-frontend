/**
 * Over-the-air updates. At launch expo-updates itself checks for one and
 * downloads it (`checkAutomatically` ON_LOAD, the default); components/AppUpdate
 * follows that through useUpdates() and decides when to restart into it.
 */
import { Linking } from 'react-native';
import * as Updates from 'expo-updates';
import * as storage from '@/lib/storage';
import { clearLastNotificationTap, wasOpenedFromNotification } from '@/lib/notifications-handler';

/** An update found later than this after launch waits for the banner: the person is already using the app. */
export const UPDATE_SCREEN_WINDOW_MS = 3000;
/** The longest the update screen holds the app while the download runs. */
export const UPDATE_SCREEN_MAX_MS = 5000;
/** A restart that never comes must not leave the person on the update screen. */
export const RESTART_MAX_MS = 10000;
/** How often coming back to the app may look for an update. */
export const FOREGROUND_CHECK_MS = 30 * 60 * 1000;

const ATTEMPTED_KEY = 'update_restart_attempted';

export function updatesEnabled(): boolean {
  return !__DEV__ && Updates.isEnabled;
}

type UpdateInfo = NonNullable<ReturnType<typeof Updates.useUpdates>['downloadedUpdate']>;

/** Names an update; a rollback to the built-in version has no id. */
export function updateKey(update: UpdateInfo | undefined): string | null {
  if (!update) return null;
  return update.updateId ?? `rollback-${update.createdAt.getTime()}`;
}

/** The update the app last restarted for. If it is offered again, it failed to start. */
export function attemptedUpdate(): Promise<string | null> {
  return storage.getItem(ATTEMPTED_KEY).catch(() => null);
}

/** Opened from the icon. A restart would lose the page a link or a notification leads to. */
export async function openedFromIcon(): Promise<boolean> {
  try {
    const [url, fromNotification] = await Promise.all([Linking.getInitialURL(), wasOpenedFromNotification()]);
    return !url && !fromNotification;
  } catch {
    return false;
  }
}

/** Restart into the downloaded update. Rejects when the app could not restart. */
export async function restartInto(key: string): Promise<void> {
  // Before the restart, or an update that crashes would restart the app at every launch.
  await storage.setItem(ATTEMPTED_KEY, key);
  // The tap outlives the restart, and would open its page a second time.
  await clearLastNotificationTap();
  await Updates.reloadAsync({
    reloadScreenOptions: { backgroundColor: '#2563EB', spinner: { enabled: true, color: '#FFFFFF' } },
  });
}

/** Look for an update and download it; useUpdates() reports the result. */
export async function downloadUpdate(): Promise<void> {
  try {
    const { isAvailable, isRollBackToEmbedded } = await Updates.checkForUpdateAsync();
    if (isAvailable || isRollBackToEmbedded) await Updates.fetchUpdateAsync();
  } catch {
    /* offline, or the server did not answer: the next check tries again */
  }
}
