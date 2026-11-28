/**
 * A local notification a day after an unfinished task was last edited. Scheduled
 * on the phone, so it needs no server and works on every build. Only when push
 * is already allowed: leaving a form is no moment to ask for permission.
 */
import * as storage from '@/lib/storage';
import { getTranslations, type Locale } from '@/lib/i18n';
import { loadNotificationsModule } from '@/lib/notifications-handler';

const ID = 'task-draft-reminder';
export const DRAFT_REMINDER_SECONDS = 24 * 60 * 60;

// Saving and clearing can overlap (publishing right after a keystroke); run them
// in order, or a late schedule would outlive the cancel.
let queue: Promise<void> = Promise.resolve();
function inOrder(job: () => Promise<void>): Promise<void> {
  queue = queue.then(job).catch(() => {});
  return queue;
}

export function scheduleDraftReminder(): Promise<void> {
  return inOrder(async () => {
    const Notifications = loadNotificationsModule();
    if (!Notifications?.scheduleNotificationAsync) return;
    const permission = await Notifications.getPermissionsAsync();
    if (permission?.status !== 'granted') return;
    const stored = await storage.getItem('app_locale');
    const locale: Locale = stored === 'tj' || stored === 'en' ? stored : 'ru';
    const text = getTranslations(locale).draftReminder;
    // The same identifier replaces the earlier one. Nothing typed is shown on the lock screen.
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: { title: text.title, body: text.body, data: { link: '/create-task' } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes?.TIME_INTERVAL ?? 'timeInterval',
        seconds: DRAFT_REMINDER_SECONDS,
        channelId: 'default',
      },
    });
  });
}

export function cancelDraftReminder(): Promise<void> {
  return inOrder(async () => {
    await loadNotificationsModule()?.cancelScheduledNotificationAsync?.(ID);
  });
}
