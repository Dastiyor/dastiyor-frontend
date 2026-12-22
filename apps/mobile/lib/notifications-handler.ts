/**
 * Expo push notification handlers — foreground display + tap navigation.
 */

import { router } from 'expo-router';

/** A push payload, or a stored notification, whose unused fields are null. */
type NotificationData = {
  taskId?: string | null;
  partnerId?: string | null;
  link?: string | null;
  url?: string | null;
};

/**
 * The conversation currently on screen, if any. A push for the chat you are
 * already reading is noise -- and on iOS its banner sits over the navigation
 * header, so it also gets in the way of the back button.
 */
let activePartnerId: string | null = null;

export function setActiveConversation(partnerId: string | null) {
  activePartnerId = partnerId;
}

function isForActiveConversation(data: NotificationData | undefined): boolean {
  if (!activePartnerId || !data) return false;
  if (data.partnerId) return String(data.partnerId) === activePartnerId;
  const link = data.link ?? data.url ?? '';
  return link.includes(`userId=${activePartnerId}`);
}

/**
 * Open the screen a push or an in-app notification points at. False when it has
 * nowhere to go (an admin message without a link), so the list can show it.
 */
export function navigateFromNotificationData(data: NotificationData | undefined): boolean {
  if (!data) return false;

  if (data.taskId) {
    router.push(`/task/${data.taskId}`);
    return true;
  }

  if (data.partnerId) {
    router.push({
      pathname: '/chat/[partnerId]',
      params: { partnerId: String(data.partnerId) },
    });
    return true;
  }

  const link = data.link ?? data.url;
  if (!link) return false;
  if (link === '/create-task') {
    router.push('/create-task');
    return true;
  }
  const taskMatch = link.match(/\/tasks\/([^/?]+)/);
  if (taskMatch?.[1]) {
    router.push(`/task/${taskMatch[1]}`);
    return true;
  }
  const msgMatch = link.match(/\/conversations\/([^/?]+)/) ?? link.match(/userId=([^&]+)/);
  if (msgMatch?.[1]) {
    router.push({
      pathname: '/chat/[partnerId]',
      params: { partnerId: msgMatch[1] },
    });
    return true;
  }
  // Plan notices link to the website's subscription pages. The profile shows the
  // plan, and its row to the plans screen only when that screen may be offered.
  if (/\/subscription(?:[/?]|$)/.test(link)) {
    router.push('/profile');
    return true;
  }
  if (link.includes('/notifications')) {
    router.push('/notifications');
    return true;
  }
  return false;
}
/**
 * Expo Go (SDK 53+) stripped the remote-notifications native code out of
 * `expo-notifications`; merely touching the module there logs a red LogBox
 * "Console Error" on every cold start. It also can't deliver push in Expo Go
 * anyway, so skip it entirely there and only load it in a real build.
 */
function isExpoGo(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Constants = require('expo-constants')?.default;
    return (
      Constants?.executionEnvironment === 'storeClient' ||
      Constants?.appOwnership === 'expo'
    );
  } catch {
    return false;
  }
}

export function loadNotificationsModule(): any | null {
  if (isExpoGo()) return null;
  try {
    // Literal require so Metro bundles it and Hermes can compile the release build.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications');
  } catch {
    return null;
  }
}

let initialized = false;


/** Register notification handlers. Idempotent. Safe when native module absent. */
export async function initNotificationHandlers(): Promise<void> {
  if (initialized) return;
  initialized = true;

  const Notifications = loadNotificationsModule();
  if (!Notifications?.setNotificationHandler) return;

  // The OS shows this banner in its own window, so it can neither cover the
  // app's native header nor swallow touches. An in-app banner drawn at the top
  // of the screen does both -- it sat exactly over the header back button.
  Notifications.setNotificationHandler({
    handleNotification: async (notification: { request: { content: { data?: NotificationData } } }) => {
      const mine = isForActiveConversation(notification?.request?.content?.data);
      return {
        // Silent for the chat already open; the message is right there.
        shouldShowAlert: !mine,
        shouldShowBanner: !mine,
        shouldPlaySound: !mine,
        shouldSetBadge: true,
        shouldShowList: true,
      };
    },
  });

  // Cold start from notification tap
  const last = await Notifications.getLastNotificationResponseAsync?.();
  if (last?.notification?.request?.content?.data) {
    setTimeout(() => {
      navigateFromNotificationData(last.notification.request.content.data as NotificationData);
    }, 500);
  }

  Notifications.addNotificationResponseReceivedListener?.(
    (response: { notification: { request: { content: { data?: NotificationData } } } }) => {
      navigateFromNotificationData(response.notification.request.content.data);
    },
  );
}

/** Whether a notification tap started the app. */
export async function wasOpenedFromNotification(): Promise<boolean> {
  return !!(await loadNotificationsModule()?.getLastNotificationResponseAsync?.());
}

/** Forget the last tap, which would otherwise be followed again after the app reloads itself. */
export async function clearLastNotificationTap(): Promise<void> {
  try {
    await loadNotificationsModule()?.clearLastNotificationResponseAsync?.();
  } catch {
    /* the native module cannot clear it */
  }
}

/** Test-only reset. */
export function __resetNotificationHandlersForTests() {
  initialized = false;
}
