/**
 * Product events only the server sees, sent to the same PostHog project as the
 * website and the app (apps/web/lib/analytics.ts). Never throws.
 */
import { logger } from '@/lib/logger';

const CAPTURE_URL = 'https://us.i.posthog.com/capture/';
const TIMEOUT_MS = 3000;

export interface ServerEvent {
    event: string;
    distinctId: string;
    /** PostHog drops a second event with the same uuid, name, time and person. */
    uuid?: string;
    timestamp?: string;
    properties?: Record<string, string | undefined>;
}

export async function captureServerEvent({ event, distinctId, uuid, timestamp, properties }: ServerEvent): Promise<void> {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key) return;
    try {
        const res = await fetch(CAPTURE_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ api_key: key, event, distinct_id: distinctId, uuid, timestamp, properties }),
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) logger.warn('PostHog capture refused', { event, status: res.status });
    } catch (error) {
        logger.warn('PostHog capture failed', { event, error: error instanceof Error ? error.message : String(error) });
    }
}
