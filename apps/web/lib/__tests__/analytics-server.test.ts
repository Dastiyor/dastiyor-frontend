/** @jest-environment node */
import { captureServerEvent } from '@/lib/analytics-server';
import { logger } from '@/lib/logger';

jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn() } }));

describe('captureServerEvent', () => {
    const env = process.env as Record<string, string | undefined>;
    const fetchMock = jest.fn();
    const realFetch = global.fetch;
    const event = { event: 'subscription_renewed', distinctId: 'u1' };

    beforeEach(() => {
        jest.clearAllMocks();
        global.fetch = fetchMock;
        env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
    });
    afterAll(() => {
        global.fetch = realFetch;
        delete env.NEXT_PUBLIC_POSTHOG_KEY;
    });

    it('does nothing without a key', async () => {
        delete env.NEXT_PUBLIC_POSTHOG_KEY;
        await captureServerEvent(event);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('posts the event to PostHog', async () => {
        fetchMock.mockResolvedValue({ ok: true });
        await captureServerEvent(event);
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ api_key: 'phc_test', event: event.event, distinct_id: 'u1' });
        expect(logger.warn).not.toHaveBeenCalled();
    });

    it('never throws', async () => {
        fetchMock.mockResolvedValueOnce({ ok: false, status: 401 }).mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce('odd');
        for (let i = 0; i < 3; i++) await expect(captureServerEvent(event)).resolves.toBeUndefined();
        expect(logger.warn).toHaveBeenCalledTimes(3);
    });
});
