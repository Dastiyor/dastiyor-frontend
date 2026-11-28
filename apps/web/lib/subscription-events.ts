/**
 * Turns a RevenueCat webhook event into the analytics events the app cannot see:
 * a renewal, and a cancellation (auto-renew switched off; the plan runs until
 * its end date). Purchases are sent by the app itself.
 */
import { after } from 'next/server';
import { captureServerEvent } from '@/lib/analytics-server';
import { normalizePlan } from '@/lib/plans';
import { AnalyticsEvent } from '@/lib/analytics-events';

export interface RevenueCatEvent {
    id?: string;
    type?: string;
    app_user_id?: string;
    entitlement_ids?: string[] | null;
    product_id?: string;
    store?: string;
    environment?: string;
    cancel_reason?: string;
    event_timestamp_ms?: number;
}

const NAMES: Record<string, string> = {
    RENEWAL: AnalyticsEvent.SubscriptionRenewed,
    CANCELLATION: AnalyticsEvent.SubscriptionCancelled,
};

const PLATFORMS: Record<string, string> = { APP_STORE: 'ios', PLAY_STORE: 'android' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Sends after the response, so the webhook never waits on analytics. */
export function trackSubscriptionEvent(event: RevenueCatEvent, userId: string): void {
    const name = NAMES[event.type ?? ''];
    // Sandbox purchases are App Review and our own testing.
    if (!name || event.environment === 'SANDBOX') return;
    const plan = (event.entitlement_ids ?? []).map((id) => normalizePlan(id)).find(Boolean);
    const send = () => captureServerEvent({
        event: name,
        distinctId: userId,
        uuid: event.id && UUID.test(event.id) ? event.id : undefined,
        timestamp: event.event_timestamp_ms ? new Date(event.event_timestamp_ms).toISOString() : undefined,
        properties: {
            plan: plan ?? event.product_id,
            platform: PLATFORMS[event.store ?? ''] ?? event.store?.toLowerCase(),
            cancel_reason: name === AnalyticsEvent.SubscriptionCancelled ? event.cancel_reason : undefined,
        },
    });
    try {
        after(send);
    } catch {
        // Outside a request scope (tests, scripts). Analytics never fails the webhook.
        void send();
    }
}
