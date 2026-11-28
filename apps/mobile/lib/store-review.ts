/**
 * The store's own rating sheet, asked for once, after something went well. The
 * system decides whether to show it. Builds without the native module do
 * nothing (the side menu still links to the store).
 */
import * as storage from '@/lib/storage';
import { hasNativeModule } from '@/lib/optional-native';

const ASKED_KEY = 'store_review_asked';

export async function askForStoreRating(): Promise<void> {
  try {
    if (!hasNativeModule('ExpoStoreReview')) return;
    if (await storage.getItem(ASKED_KEY)) return;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const StoreReview: typeof import('expo-store-review') = require('expo-store-review');
    if (!(await StoreReview.isAvailableAsync()) || !(await StoreReview.hasAction())) return;
    await storage.setItem(ASKED_KEY, '1');
    await StoreReview.requestReview();
  } catch {
    /* a rating prompt must never break the app */
  }
}
