/** @jest-environment node */
/** Offers, reviews, sourcing, subscription and the development seed. */
import { prismaMock } from '../../../__tests__/mocks/prisma';
import { POST as respond } from '../responses/route';
import { POST as reject } from '../responses/reject/route';
import { GET as listReviews, POST as review } from '../reviews/route';
import { GET as seed, dynamic as seedMode } from '../seed/route';
import { GET as listSourcing, POST as createSourcing } from '../sourcing/route';
import { GET as getSub, POST as buySub, DELETE as cancelSub } from '../subscription/route';
import { requireAuth } from '@/lib/require-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { sendTaskResponseNotification, sendOfferRejectedNotification, sendNewReviewNotification, sendSourcingRequestEmail } from '@/lib/notifications/email';
import { sendPushNotification } from '@/lib/web-push';
import { getCompany } from '@/lib/company';
import { subscriptionView as describeSubscription } from '@/lib/payments/subscription-view';

jest.mock('@/lib/require-auth', () => ({ requireAuth: jest.fn() }));
jest.mock('@/lib/rate-limit', () => ({
    checkRateLimit: jest.fn(),
    getClientIP: jest.fn(() => '1.2.3.4'),
    rateLimitExceededResponse: jest.fn(() => new Response(null, { status: 429 })),
}));
jest.mock('@/lib/notifications/email', () => ({
    sendTaskResponseNotification: jest.fn(), sendOfferRejectedNotification: jest.fn(),
    sendNewReviewNotification: jest.fn(), sendSourcingRequestEmail: jest.fn(),
}));
jest.mock('@/lib/web-push', () => ({ sendPushNotification: jest.fn() }));
jest.mock('@/lib/company', () => ({ getCompany: jest.fn() }));
jest.mock('@/lib/categories', () => ({ getCategories: jest.fn(async () => ['Ремонт']) }));
jest.mock('bcryptjs', () => ({ hash: jest.fn(async () => 'h') }));
jest.mock('@/lib/features', () => ({ ...jest.requireActual('@/lib/features'), SUBSCRIPTIONS_ENABLED: true }));

const ENV = { ...process.env };
const db = prismaMock as unknown as Record<string, Record<string, jest.Mock>>;
const auth = requireAuth as jest.Mock;
const limit = checkRateLimit as jest.Mock;
const req = (method = 'GET', body?: unknown, query = '') =>
    new Request(`https://self.test/api/x${query}`, {
        method, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    });
const settle = () => new Promise((r) => setTimeout(r, 0));
const mailFails = (fn: unknown) => (fn as jest.Mock).mockRejectedValue(new Error('mail'));

beforeEach(() => {
    process.env = { ...ENV, SUBSCRIPTION_GATE_ENABLED: 'false' };
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    auth.mockResolvedValue({ id: 'me' });
    limit.mockResolvedValue({ allowed: true, resetIn: 0 });
    (sendPushNotification as jest.Mock).mockResolvedValue(undefined);
});
afterAll(() => { process.env = ENV; });

describe('sending an offer', () => {
    const offer = { taskId: 'clz0000000000000000000001', message: 'I can do this job well tomorrow', price: '50' };
    beforeEach(() => {
        db.user.findUnique.mockResolvedValue({ id: 'me', role: 'PROVIDER', fullName: '', phoneVerified: true });
        db.task.findUnique.mockResolvedValue({ userId: 'owner', title: 'Job', status: 'OPEN', user: { email: 'o@b.tj', locale: 'ru' } });
        db.response.findFirst.mockResolvedValue(null);
        db.response.create.mockResolvedValue({ id: 'r1' });
        db.notification.create.mockResolvedValue({});
        (sendTaskResponseNotification as jest.Mock).mockResolvedValue(true);
    });

    it('is rate limited', async () => {
        limit.mockResolvedValue({ allowed: false, resetIn: 1 });
        expect((await respond(req('POST', offer))).status).toBe(429);
    });

    it('reports a vanished account, a closed task and an invalid text', async () => {
        db.user.findUnique.mockResolvedValueOnce(null);
        expect((await respond(req('POST', offer))).status).toBe(404);
        expect((await respond(req('POST', { ...offer, message: 'a' }))).status).toBe(400);
        db.task.findUnique.mockResolvedValue({ userId: 'owner', status: 'COMPLETED' });
        expect((await respond(req('POST', offer))).status).toBe(409);
        expect(db.response.create).not.toHaveBeenCalled();
    });

    it('names an unnamed provider, and survives a failed mail and push', async () => {
        delete process.env.NEXT_PUBLIC_APP_URL;
        mailFails(sendTaskResponseNotification);
        (sendPushNotification as jest.Mock).mockRejectedValue(new Error('push'));
        // ".5" is a positive price with no whole part to sort by.
        expect((await respond(req('POST', { ...offer, price: '.5' }))).status).toBeLessThan(300);
        await settle();
        expect(db.response.create.mock.calls[0][0].data.priceNum).toBeNull();
        expect(sendTaskResponseNotification).toHaveBeenCalledWith('o@b.tj', 'Job', 'Исполнитель', '.5', `https://dastiyor.com/tasks/${offer.taskId}`, 'ru');
    });

    it('links the mail to the configured site, and skips an owner without an address', async () => {
        process.env.NEXT_PUBLIC_APP_URL = 'https://app.test';
        db.user.findUnique.mockResolvedValue({ id: 'me', role: 'PROVIDER', fullName: 'Ali', phoneVerified: true });
        await respond(req('POST', offer));
        expect((sendTaskResponseNotification as jest.Mock).mock.calls[0][4]).toContain('https://app.test');
        (sendTaskResponseNotification as jest.Mock).mockClear();
        db.task.findUnique.mockResolvedValue({ userId: 'owner', title: 'Job', status: 'OPEN', user: null });
        await respond(req('POST', offer));
        expect(sendTaskResponseNotification).not.toHaveBeenCalled();
    });
});

describe('declining an offer', () => {
    const id = 'clz0000000000000000000002';
    beforeEach(() => {
        db.response.findUnique.mockResolvedValue({ id, userId: 'p', taskId: 't', status: 'PENDING', task: { userId: 'me', title: 'Job' } });
        db.response.update.mockResolvedValue({});
        db.notification.create.mockResolvedValue({});
        (sendOfferRejectedNotification as jest.Mock).mockResolvedValue(true);
    });

    it.each<[string, string]>([['https://app.test', 'https://app.test/tasks'], ['', 'https://dastiyor.com/tasks']])(
        'mails the provider (site %p) and survives a failed send', async (site, link) => {
            process.env.NEXT_PUBLIC_APP_URL = site;
            db.user.findUnique.mockResolvedValue({ email: 'p@b.tj', locale: 'tj' });
            mailFails(sendOfferRejectedNotification);
            (sendPushNotification as jest.Mock).mockRejectedValue(new Error('push'));
            expect((await reject(req('POST', { responseId: id }))).status).toBe(200);
            await settle();
            expect(sendOfferRejectedNotification).toHaveBeenCalledWith('p@b.tj', 'Job', link, 'tj');
        });

    it('sends no mail without an address', async () => {
        db.user.findUnique.mockResolvedValue(null);
        await reject(req('POST', { responseId: id }));
        expect(sendOfferRejectedNotification).not.toHaveBeenCalled();
    });

    it('answers 500 on failure', async () => {
        db.response.findUnique.mockRejectedValue(new Error('db'));
        expect((await reject(req('POST', { responseId: id }))).status).toBe(500);
    });
});

describe('reviews', () => {
    const body = { taskId: 'clz0000000000000000000003', rating: 5 };
    const task = { userId: 'me', status: 'COMPLETED', assignedUserId: 'p', review: null, title: 'Job' };
    beforeEach(() => {
        db.task.findUnique.mockResolvedValue(task);
        db.review.create.mockResolvedValue({ id: 'v', rating: 5, comment: null, createdAt: new Date(), reviewer: { id: 'me', fullName: 'Me' } });
        db.user.findUnique.mockResolvedValue({ email: 'p@b.tj', locale: 'ru' });
        (sendNewReviewNotification as jest.Mock).mockResolvedValue(true);
    });

    it.each([[{ comment: 5 }], [{ comment: 'x'.repeat(1001) }]])('rejects %#', async (over) => {
        expect((await review(req('POST', { ...body, ...over }))).status).toBe(400);
    });

    it('never lets someone review themselves, and needs an assigned provider', async () => {
        db.task.findUnique.mockResolvedValue({ ...task, assignedUserId: 'me' });
        expect((await review(req('POST', body))).status).toBe(403);
        db.task.findUnique.mockResolvedValue({ ...task, assignedUserId: null });
        expect((await review(req('POST', body))).status).toBe(400);
        expect(db.review.create).not.toHaveBeenCalled();
    });

    it.each<[string, string | undefined]>([['https://app.test', 'Great'], ['', undefined]])(
        'mails the provider (site %p) and survives a failed send', async (site, comment) => {
            process.env.NEXT_PUBLIC_APP_URL = site;
            mailFails(sendNewReviewNotification);
            expect((await review(req('POST', { ...body, comment }))).status).toBe(201);
            await settle();
            expect((sendNewReviewNotification as jest.Mock).mock.calls[0][4]).toBe(comment ?? null);
        });

    it('sends no mail without an address', async () => {
        db.user.findUnique.mockResolvedValue({ email: null });
        await review(req('POST', body));
        expect(sendNewReviewNotification).not.toHaveBeenCalled();
    });

    it('pages with defaults for text that is not a number, and answers 500 on failure', async () => {
        db.review.findMany.mockResolvedValue([]);
        db.review.count.mockResolvedValue(0);
        db.review.aggregate.mockResolvedValue({ _avg: { rating: null }, _count: { rating: 0 } });
        db.review.groupBy.mockResolvedValue([]);
        const ok = await listReviews(req('GET', undefined, '?userId=p&page=x&limit=x'));
        expect(ok.status).toBe(200);
        db.review.findMany.mockRejectedValue(new Error('db'));
        expect((await listReviews(req('GET', undefined, '?userId=p'))).status).toBe(500);
        auth.mockRejectedValue(new Error('db'));
        expect((await review(req('POST', body))).status).toBe(500);
    });
});

describe('sourcing', () => {
    const body = { category: 'Ремонт', city: 'Душанбе', headcount: 2, description: 'We need two plumbers for a week of work', contactName: 'Company', contactPhone: '+992905550101' };
    beforeEach(() => {
        db.sourcingRequest.create.mockResolvedValue({ id: 's' });
        (getCompany as jest.Mock).mockResolvedValue({ email: 'team@b.tj' });
        (sendSourcingRequestEmail as jest.Mock).mockResolvedValue(true);
    });

    it('stores every optional field and mails the team', async () => {
        const res = await createSourcing(req('POST', { ...body, experienceYears: 3, budget: '500', contactEmail: 'C@B.tj', deadline: '2099-01-01' }));
        expect(res.status).toBe(201);
        await settle();
        expect(db.sourcingRequest.create.mock.calls[0][0].data).toMatchObject({ experienceYears: 3, budget: '500', contactEmail: 'c@b.tj' });
        expect(sendSourcingRequestEmail).toHaveBeenCalled();
    });

    it('leaves them empty, ignores non-text, and sends nothing without a team address', async () => {
        (getCompany as jest.Mock).mockResolvedValue({ email: '' });
        expect((await createSourcing(req('POST', { ...body, budget: 7 }))).status).toBe(201);
        await settle();
        expect(db.sourcingRequest.create.mock.calls[0][0].data).toMatchObject({ experienceYears: null, budget: null, contactEmail: null, deadline: null });
        expect(sendSourcingRequestEmail).not.toHaveBeenCalled();
    });

    it('keeps the request when the mail fails, and answers 500 when saving does', async () => {
        (getCompany as jest.Mock).mockRejectedValue(new Error('db'));
        expect((await createSourcing(req('POST', body))).status).toBe(201);
        await settle();
        db.sourcingRequest.create.mockRejectedValue(new Error('db'));
        expect((await createSourcing(req('POST', body))).status).toBe(500);
    });

    it('lists requests with no proposals, and answers 500 on failure', async () => {
        db.sourcingRequest.findMany.mockResolvedValue([{ id: 's', proposedIds: [], createdAt: new Date() }]);
        expect((await listSourcing(req())).status).toBe(200);
        expect(db.user.findMany).not.toHaveBeenCalled();
        db.sourcingRequest.findMany.mockRejectedValue(new Error('db'));
        expect((await listSourcing(req())).status).toBe(500);
    });
});

describe('subscription', () => {
    it('answers 500 when anything underneath fails', async () => {
        auth.mockRejectedValue(new Error('db'));
        expect((await getSub(req())).status).toBe(500);
        expect((await buySub(req('POST', {}))).status).toBe(500);
        expect((await cancelSub(req('DELETE'))).status).toBe(500);
    });
});

it('shows a plan the code no longer knows by its stored name', () => {
    expect(describeSubscription({ plan: 'legacy', isActive: false, endDate: new Date(0) } as never)).toMatchObject({ plan: 'legacy', daysRemaining: 0 });
});

describe('development seed', () => {
    const run = (query = '?secret=s') => seed(req('GET', undefined, query));
    beforeEach(() => { process.env.SEED_SECRET = 's'; Object.assign(process.env, { NODE_ENV: 'development' }); });

    it('is closed in production, without a secret and with a wrong one', async () => {
        expect(seedMode).toBe('force-dynamic');
        Object.assign(process.env, { NODE_ENV: 'production' });
        expect((await run()).status).toBe(403);
        Object.assign(process.env, { NODE_ENV: 'development' });
        expect((await run('?secret=x')).status).toBe(401);
        delete process.env.SEED_SECRET;
        expect((await run()).status).toBe(404);
        expect(db.user.upsert).not.toHaveBeenCalled();
    });

    it('creates only the tasks that are missing', async () => {
        db.user.upsert.mockResolvedValue({ id: 'u' });
        db.subscription.upsert.mockResolvedValue({});
        db.task.findFirst.mockResolvedValueOnce({ id: 'there' }).mockResolvedValue(null);
        expect((await run()).status).toBe(200);
        expect(db.task.create).toHaveBeenCalledTimes(4);
    });

    it('answers 500 on failure', async () => {
        db.user.upsert.mockRejectedValue(new Error('db'));
        expect((await run()).status).toBe(500);
    });
});
