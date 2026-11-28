/**
 * Where an install came from: the Google Play install referrer (Android, once)
 * and utm_* parameters on links that open the app. Sent to PostHog; the first
 * value stays on the person. The App Store passes no referrer.
 */
import { Linking, Platform } from 'react-native';
import * as storage from '@/lib/storage';
import { track, AnalyticsEvent } from '@/lib/analytics';
import { hasNativeModule } from '@/lib/optional-native';

const SENT_KEY = 'install_referrer_sent';
const PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid'];

/** The campaign parameters in a URL or a bare query string; nothing else leaves the phone. */
export function campaignParams(input: string): Record<string, string> {
  const query = input.includes('?') ? input.slice(input.indexOf('?') + 1) : input.includes('://') ? '' : input;
  const found: Record<string, string> = {};
  for (const pair of query.split('#')[0].split('&')) {
    const [key, ...rest] = pair.split('=');
    if (!PARAMS.includes(key) || !rest.length) continue;
    const raw = rest.join('=').replace(/\+/g, ' ');
    try {
      found[key] = decodeURIComponent(raw).slice(0, 200);
    } catch {
      found[key] = raw.slice(0, 200);
    }
  }
  return found;
}

function initialValues(params: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(params).map(([k, v]) => [`initial_${k}`, v]));
}

async function sendInstallReferrer(): Promise<void> {
  if (Platform.OS !== 'android' || !hasNativeModule('ExpoApplication')) return;
  if (await storage.getItem(SENT_KEY)) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Application: typeof import('expo-application') = require('expo-application');
  const params = campaignParams(await Application.getInstallReferrerAsync());
  track(AnalyticsEvent.InstallAttributed, { ...params, $set_once: initialValues(params) });
  await storage.setItem(SENT_KEY, '1');
}

function sendLink(url: string | null | undefined): void {
  const params = url ? campaignParams(url) : {};
  if (Object.keys(params).length === 0) return;
  track(AnalyticsEvent.DeepLinkOpened, { ...params, $set_once: initialValues(params) });
}

let started = false;

export function initAttribution(): void {
  if (started) return;
  started = true;
  sendInstallReferrer().catch(() => {});
  Linking.getInitialURL().then(sendLink).catch(() => {});
  Linking.addEventListener('url', (event) => sendLink(event.url));
}
