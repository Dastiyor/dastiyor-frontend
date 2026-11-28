/**
 * Registers this phone for push and remembers the token, so logout can
 * unregister it. The permission prompt waits for the first useful action
 * (publishing a task, responding, sending a message, switching on task alerts);
 * sign-in and app start only register a phone that already allowed push.
 * Never throws: push must never get in the way.
 */
import * as storage from '@/lib/storage';
import { canAskForPush, registerForPushNotifications, unregisterPushNotifications } from '@/lib/push';

const PUSH_TOKEN_KEY = 'expo_push_token';

export async function syncPushRegistration(options?: { prompt?: boolean }): Promise<void> {
  try {
    const token = await registerForPushNotifications(options);
    if (token) await storage.setItem(PUSH_TOKEN_KEY, token);
  } catch {
    /* ignore */
  }
}

/**
 * After a useful action by a signed-in person: ask, if the system would still
 * show the prompt. Once per launch (Android allows a second prompt after a
 * refusal), and nothing to do for a phone that allowed push: sign-in and app
 * start already registered it.
 */
let asked = false;

export async function enablePush(): Promise<void> {
  if (asked || !(await canAskForPush())) return;
  asked = true;
  await syncPushRegistration({ prompt: true });
}

export async function clearPushRegistration(): Promise<void> {
  try {
    const token = await storage.getItem(PUSH_TOKEN_KEY);
    await unregisterPushNotifications(token);
    await storage.deleteItem(PUSH_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}
