/** @jest-environment node */
/** History, own offer, accept, cancel, complete and the category counts. */
import { prismaMock } from '../../../__tests__/mocks/prisma';
import { GET as history } from '../tasks/[id]/history/route';
import { GET as myResponse } from '../tasks/[id]/my-response/route';
import { GET as taskDetail } from '../tasks/[id]/route';
import { POST as accept } from '../tasks/accept/route';
import { POST as cancel } from '../tasks/cancel/route';
import { POST as complete } from '../tasks/complete/route';
import { GET as categoryCounts } from '../tasks/category-counts/route';
import { requireAuth } from '@/lib/require-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { sendPushNotification } from '@/lib/web-push';
import { sendOfferAcceptedNotification, sendTaskCancelledNotification, sendTaskCompletedNotification } from '@/lib/notifications/email';

jest.mock('@/lib/require-auth', () => ({ requireAuth: jest.fn() }));
jest.mock('@/lib/rate-limit', () => ({
    checkRateLimit: jest.fn(),
    getClientIP: jest.fn(() => '1.2.3.4'),
    rateLimitExceededResponse: jest.fn(() => new Response(null, { status: 429 })),
}));
jest.mock('@/lib/notifications/email', () => ({
    sendOfferAcceptedNotification: jest.fn(), sendTaskCancelledNotification: jest.fn(), sendTaskCompletedNotification: jest.fn(),
}));
jest.mock('@/lib/web-push', () => ({ sendPushNotification: jest.fn(async () => {}) }));

const ENV = { ...process.env };
const db = prismaMock as unknown as Record<string, Record<string, jest.Mock>>;
const transaction = prismaMock.$transaction as unknown as jest.Mock;
const auth = requireAuth as jest.Mock;
const ID = 'clz0000000000000000000001';
const PRO = 'clz0000000000000000000002';
const req = (body?: unknown) => new Request('https://self.test/api/x', body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) });
const params = { params: Promise.resolve({ id: ID }) };
const settle = () => new Promise((r) => setTimeout(r, 0));
const mailFails = (fn: unknown) => (fn as jest.Mock).mockRejectedValue(new Error('mail'));
const sites: [string, string][] = [['https://app.test', 'https://app.test'], ['', 'https://dastiyor.com']];

beforeEach(() => {
    process.env = { ...ENV };
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    auth.mockResolvedValue({ id: 'me' });
    (checkRateLimit as jest.Mock).mockResolvedValue({ allowed: true, resetIn: 0 });
    transaction.mockImplementation(async (run: (tx: unknown) => unknown) => run(prismaMock));
});
afterAll(() => { process.env = ENV; });

describe('task history', () => {
    const task = (status: string, assignedUserId: string | null = null) => ({ id: ID, status, userId: 'me', assignedUserId, createdAt: new Date(1), updatedAt: new Date(2) });
    const statuses = async () => (await (await history(req(), params)).json()).history.map((h: { status: string }) => h.status);

    it.each<[string, string | null, string[]]>([
        ['OPEN', null, ['OPEN']],
        ['OPEN', 'p', ['OPEN']],
        ['IN_PROGRESS', 'p', ['OPEN', 'IN_PROGRESS']],
        ['COMPLETED', 'p', ['OPEN', 'IN_PROGRESS', 'COMPLETED']],
        ['CANCELLED', null, ['OPEN', 'CANCELLED']],
    ])('of a %s task assigned to %p', async (status, assignee, expected) => {
        db.task.findUnique.mockResolvedValue(task(status, assignee));
        await expect(statuses()).resolves.toEqual(expected);
    });

    it('is only for the author and the assigned provider', async () => {
        auth.mockResolvedValue({ id: 'p' });
        db.task.findUnique.mockResolvedValue(task('IN_PROGRESS', 'p'));
        expect((await history(req(), params)).status).toBe(200);
        auth.mockResolvedValue({ id: 'other' });
        expect((await history(req(), params)).status).toBe(403);
        db.task.findUnique.mockResolvedValue(null);
        expect((await history(req(), params)).status).toBe(404);
        auth.mockResolvedValue({});
        expect((await history(req(), params)).status).toBe(401);
        auth.mockResolvedValue(null);
        expect((await history(req(), params)).status).toBe(401);
        auth.mockRejectedValue(new Error('db'));
        expect((await history(req(), params)).status).toBe(500);
    });
});

describe('own offer on a task', () => {
    it.each([[{ id: 'r' }], [null]])('answers %p', async (row) => {
        db.response.findFirst.mockResolvedValue(row);
        await expect((await myResponse(req(), params)).json()).resolves.toEqual({ response: row });
    });

    it('needs a session and answers 500 on failure', async () => {
        auth.mockResolvedValue(null);
        expect((await myResponse(req(), params)).status).toBe(401);
        auth.mockResolvedValue({});
        expect((await myResponse(req(), params)).status).toBe(401);
        auth.mockRejectedValue(new Error('db'));
        expect((await myResponse(req(), params)).status).toBe(500);
    });
});

describe('task detail pictures', () => {
    it.each(['not json', '{"a":1}'])('shows none for %p', async (images) => {
        db.task.findUnique.mockResolvedValue({ id: ID, images, createdAt: new Date(), user: { id: 'u', fullName: 'A', createdAt: new Date() }, _count: { responses: 0 }, budgetType: 'fixed' });
        const res = await taskDetail(req(), params);
        expect(res.status).toBe(200);
        expect(JSON.stringify(await res.json())).toContain('"images":[]');
    });
});

describe('choosing a provider', () => {
    const run = () => accept(req({ taskId: ID, providerId: PRO }));
    const task = { id: ID, userId: 'me', status: 'OPEN', assignedUserId: null, title: 'Job' };
    beforeEach(() => {
        db.task.findUnique.mockResolvedValue(task);
        db.task.updateMany.mockResolvedValue({ count: 1 });
        db.response.findFirst.mockResolvedValue({ id: 'r' });
        db.user.findUnique.mockResolvedValue({ email: 'p@b.tj', locale: 'ru' });
        (sendOfferAcceptedNotification as jest.Mock).mockResolvedValue(true);
    });

    it('is closed once the task is over, and needs a waiting offer', async () => {
        db.task.findUnique.mockResolvedValueOnce({ ...task, status: 'COMPLETED' });
        expect((await run()).status).toBe(400);
        db.response.findFirst.mockResolvedValue(null);
        expect((await run()).status).toBe(400);
        expect(transaction).not.toHaveBeenCalled();
    });

    it('refuses when someone else claimed the task first, and answers 500 otherwise', async () => {
        db.task.updateMany.mockResolvedValue({ count: 0 });
        expect((await run()).status).toBe(400);
        transaction.mockRejectedValue(new Error('db'));
        expect((await run()).status).toBe(500);
        transaction.mockRejectedValue('db');
        expect((await run()).status).toBe(500);
    });

    it.each(sites)('mails the provider (site %p) and survives a failed send', async (site, base) => {
        process.env.NEXT_PUBLIC_APP_URL = site;
        mailFails(sendOfferAcceptedNotification);
        expect((await run()).status).toBe(200);
        await settle();
        expect(sendOfferAcceptedNotification).toHaveBeenCalledWith('p@b.tj', 'Job', `${base}/tasks/${ID}`, 'ru');
    });

    it('sends no mail without an address', async () => {
        db.user.findUnique.mockResolvedValue(null);
        await run();
        expect(sendOfferAcceptedNotification).not.toHaveBeenCalled();
    });
});

describe('a push that fails', () => {
    it('never fails choosing or completing', async () => {
        (sendPushNotification as jest.Mock).mockRejectedValue(new Error('push'));
        db.task.updateMany.mockResolvedValue({ count: 1 });
        db.response.findFirst.mockResolvedValue({ id: 'r' });
        db.user.findUnique.mockResolvedValue(null);
        db.task.findUnique.mockResolvedValue({ id: ID, userId: 'me', status: 'OPEN', assignedUserId: null, title: 'Job' });
        expect((await accept(req({ taskId: ID, providerId: PRO }))).status).toBe(200);
        db.task.findUnique.mockResolvedValue({ id: ID, userId: 'me', status: 'IN_PROGRESS', assignedUserId: PRO, title: 'Job' });
        expect((await complete(req({ taskId: ID }))).status).toBe(200);
        await settle();
        expect(sendPushNotification).toHaveBeenCalledTimes(2);
    });
});

describe('cancelling', () => {
    beforeEach(() => {
        db.task.findUnique.mockResolvedValue({ id: ID, userId: 'me', status: 'OPEN', title: 'Job' });
        db.response.findMany.mockResolvedValue([{ user: { email: 'p@b.tj', locale: 'ru' } }, { user: null }]);
        (sendTaskCancelledNotification as jest.Mock).mockResolvedValue(true);
    });

    it.each(sites)('tells those who offered (site %p), surviving a failed send', async (site, base) => {
        process.env.NEXT_PUBLIC_APP_URL = site;
        mailFails(sendTaskCancelledNotification);
        expect((await cancel(req({ taskId: ID }))).status).toBe(200);
        await settle();
        expect(sendTaskCancelledNotification).toHaveBeenCalledTimes(1);
        expect(sendTaskCancelledNotification).toHaveBeenCalledWith('p@b.tj', 'Job', `${base}/tasks`, 'ru');
    });
});

describe('completing', () => {
    const run = () => complete(req({ taskId: ID }));
    const task = { id: ID, userId: 'me', status: 'IN_PROGRESS', assignedUserId: PRO, title: 'Job', budgetType: 'fixed', budgetAmountNum: 100 };
    beforeEach(() => {
        db.task.findUnique.mockResolvedValue(task);
        db.task.updateMany.mockResolvedValue({ count: 1 });
        db.user.findUnique.mockResolvedValue({ email: 'p@b.tj', locale: 'ru' });
        (sendTaskCompletedNotification as jest.Mock).mockResolvedValue(true);
    });

    it.each<[string, string, object, string | undefined]>([
        ['https://app.test', 'https://app.test', {}, '100'],
        ['', 'https://dastiyor.com', { budgetType: 'negotiable' }, undefined],
    ])('mails the provider (site %p), surviving a failed send', async (site, base, over, earnings) => {
        process.env.NEXT_PUBLIC_APP_URL = site;
        db.task.findUnique.mockResolvedValue({ ...task, ...over });
        mailFails(sendTaskCompletedNotification);
        expect((await run()).status).toBe(200);
        await settle();
        expect(sendTaskCompletedNotification).toHaveBeenCalledWith('p@b.tj', 'Job', `${base}/tasks/${ID}`, earnings, 'ru');
    });

    it('answers 500 when saving fails', async () => {
        transaction.mockRejectedValue(new Error('db'));
        expect((await run()).status).toBe(500);
    });
});

describe('category counts', () => {
    it('is rate limited', async () => {
        (checkRateLimit as jest.Mock).mockResolvedValue({ allowed: false, resetIn: 1 });
        expect((await categoryCounts(req())).status).toBe(429);
    });

    it.each([new Error('db'), 'db'])('answers 500 on failure (%p)', async (failure) => {
        db.task.groupBy.mockRejectedValue(failure);
        expect((await categoryCounts(req())).status).toBe(500);
    });
});
