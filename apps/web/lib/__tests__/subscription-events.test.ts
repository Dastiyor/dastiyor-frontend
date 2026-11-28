/** @jest-environment node */
import { trackSubscriptionEvent } from '@/lib/subscription-events';
import { captureServerEvent } from '@/lib/analytics-server';

const mockAfter = jest.fn((job: () => void) => job());
jest.mock('next/server', () => ({ after: (job: () => void) => mockAfter(job) }));
jest.mock('@/lib/analytics-server', () => ({ captureServerEvent: jest.fn() }));
const capture = captureServerEvent as jest.Mock;
const ID = '12345678-1234-1234-1234-123456789ABC';

describe('trackSubscriptionEvent', () => {
    beforeEach(() => capture.mockClear());

    it('sends a renewal with plan, platform and a stable id', () => {
        trackSubscriptionEvent({
            id: ID, type: 'RENEWAL', entitlement_ids: ['pro_plus'], store: 'APP_STORE',
            environment: 'PRODUCTION', cancel_reason: 'ignored', event_timestamp_ms: 0 + 1_700_000_000_000,
        }, 'u1');
        expect(capture).toHaveBeenCalledWith({
            event: 'subscription_renewed', distinctId: 'u1', uuid: ID,
            timestamp: new Date(1_700_000_000_000).toISOString(),
            properties: { plan: 'pro_plus', platform: 'ios', cancel_reason: undefined },
        });
    });

    it('sends a cancellation with its reason, falling back to the product id', () => {
        trackSubscriptionEvent({ id: 'not-a-uuid', type: 'CANCELLATION', product_id: 'dastiyor_x', store: 'PROMOTIONAL', cancel_reason: 'UNSUBSCRIBE' }, 'u1');
        expect(capture).toHaveBeenCalledWith(expect.objectContaining({
            event: 'subscription_cancelled', uuid: undefined, timestamp: undefined,
            properties: { plan: 'dastiyor_x', platform: 'promotional', cancel_reason: 'UNSUBSCRIBE' },
        }));
    });

    it('ignores other events and sandbox purchases', () => {
        trackSubscriptionEvent({ type: 'INITIAL_PURCHASE' }, 'u1');
        trackSubscriptionEvent({}, 'u1');
        trackSubscriptionEvent({ type: 'RENEWAL', environment: 'SANDBOX' }, 'u1');
        expect(capture).not.toHaveBeenCalled();
    });

    it('still sends outside a request scope', () => {
        mockAfter.mockImplementationOnce(() => { throw new Error('outside a request'); });
        trackSubscriptionEvent({ type: 'RENEWAL' }, 'u1');
        expect(capture).toHaveBeenCalledTimes(1);
    });
});
