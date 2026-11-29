/** @jest-environment node */
/** Task feed, publishing, search, favourites, uploads and payment callbacks. */
import { prismaMock } from '../../../__tests__/mocks/prisma';
import { GET as feed, POST as publish } from '../tasks/route';
import { GET as search } from '../tasks/search/route';
import { POST as toggleFavorite, GET as isFavorite } from '../tasks/favorite/route';
import { POST as upload } from '../upload/route';
import { POST as smartpay } from '../webhooks/smartpay/route';
import { POST as revenuecat } from '../webhooks/revenuecat/route';
import { requireAuth } from '@/lib/require-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { getTaskFeed } from '@/lib/task-feed';
import { logAction } from '@/lib/audit';
import { verifyWebhookSignature } from '@/lib/payments/smartpay';
import { sendPaymentReceiptEmail } from '@/lib/notifications/email';
import { sendPushNotification } from '@/lib/web-push';
import { put } from '@vercel/blob';
import fs from 'fs/promises';

jest.mock('@/lib/require-auth', () => ({ requireAuth: jest.fn() }));
jest.mock('@/lib/rate-limit', () => ({
    checkRateLimit: jest.fn(),
    getClientIP: jest.fn(() => '1.2.3.4'),
    rateLimitExceededResponse: jest.fn(() => new Response(null, { status: 429 })),
}));
jest.mock('@/lib/task-feed', () => ({ getTaskFeed: jest.fn() }));
jest.mock('@/lib/task-alerts', () => ({ queueTaskAlerts: jest.fn() }));
jest.mock('@/lib/categories', () => ({ getCategories: jest.fn(async () => ['Ремонт']) }));
jest.mock('@/lib/payments/smartpay', () => ({ verifyWebhookSignature: jest.fn() }));
jest.mock('@/lib/notifications/email', () => ({ sendPaymentReceiptEmail: jest.fn() }));
jest.mock('@/lib/web-push', () => ({ sendPushNotification: jest.fn() }));
jest.mock('@vercel/blob', () => ({ put: jest.fn() }));

const ENV = { ...process.env };
const db = prismaMock as unknown as Record<string, Record<string, jest.Mock>>;
const auth = requireAuth as jest.Mock;
const limit = checkRateLimit as jest.Mock;
const req = (body?: unknown, query = '', headers: Record<string, string> = {}) =>
    new Request(`https://self.test/api/x${query}`, body === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(body) });
const settle = () => new Promise((r) => setTimeout(r, 0));
const refuse = () => limit.mockResolvedValue({ allowed: false, resetIn: 1 });

beforeEach(() => {
    process.env = { ...ENV };
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    auth.mockResolvedValue({ id: 'me' });
    limit.mockResolvedValue({ allowed: true, resetIn: 0 });
});
afterAll(() => { process.env = ENV; });

describe('task feed', () => {
    it('is rate limited', async () => {
        refuse();
        expect((await feed(req())).status).toBe(429);
    });

    it.each([new Error('db'), 'db'])('answers 500 on failure (%p)', async (failure) => {
        (getTaskFeed as jest.Mock).mockRejectedValue(failure);
        expect((await feed(req())).status).toBe(500);
    });
});

describe('publishing a task', () => {
    const task = { title: 'Fix the kitchen tap', description: 'The tap in the kitchen has been dripping all week', category: 'Ремонт', city: 'Душанбе' };
    const saved = () => db.task.create.mock.calls[0][0].data;
    beforeEach(() => {
        db.user.findUnique.mockResolvedValue({ role: 'CUSTOMER', phoneVerified: true });
        db.task.create.mockResolvedValue({ id: 't', title: task.title });
    });

    it('is rate limited', async () => {
        refuse();
        expect((await publish(req(task))).status).toBe(429);
    });

    it('reports a vanished account, and holds an unverified Google account at the phone step', async () => {
        db.user.findUnique.mockResolvedValueOnce(null);
        expect((await publish(req(task))).status).toBe(404);
        db.user.findUnique.mockResolvedValue({ role: 'CUSTOMER', phoneVerified: false, googleId: 'g' });
        expect((await publish(req(task))).status).toBe(403);
        expect(db.task.create).not.toHaveBeenCalled();
    });

    it('saves every optional field', async () => {
        const res = await publish(req({ ...task, budget: 'Fixed', amount: '200', subcategory: 'Taps', address: 'Rudaki 1', images: ['https://x/a.png'], dueDate: '2099-01-01', urgency: 'urgent' }));
        expect(res.status).toBeLessThan(300);
        expect(saved()).toMatchObject({ budgetType: 'fixed', budgetAmount: '200', budgetAmountNum: 200, subcategory: 'Taps', address: 'Rudaki 1', images: '["https://x/a.png"]', urgency: 'urgent' });
        expect(saved().dueDate).toBeInstanceOf(Date);
    });

    it('reads a number sent as the budget as a fixed amount', async () => {
        expect((await publish(req({ ...task, budget: 150 }))).status).toBeLessThan(300);
        expect(saved()).toMatchObject({ budgetType: 'fixed', budgetAmount: '150', budgetAmountNum: 150 });
    });

    it('reads a number sent as text the same way', async () => {
        expect((await publish(req({ ...task, budget: '120' }))).status).toBeLessThan(300);
        expect(saved()).toMatchObject({ budgetType: 'fixed', budgetAmountNum: 120 });
    });

    it('saves a short form as negotiable with an empty description', async () => {
        expect((await publish(req({ ...task, description: undefined }))).status).toBeLessThan(300);
        expect(saved()).toMatchObject({ budgetType: 'negotiable', description: '', budgetAmount: null, budgetAmountNum: null, subcategory: null, dueDate: null });
    });

    it('records a task that reads like a service advertisement', async () => {
        await publish(req({ ...task, title: 'Сантехник', description: 'Предлагаю услуги сантехника, звоните в любое время' }));
        expect((logAction as jest.Mock).mock.calls.map((c) => c[0].action)).toContain('TASK_LOOKS_LIKE_AD');
    });

    it.each([new Error('db'), 'db'])('answers 500 on failure (%p)', async (failure) => {
        db.task.create.mockRejectedValue(failure);
        expect((await publish(req(task))).status).toBe(500);
    });
});

describe('search', () => {
    beforeEach(() => {
        db.task.findMany.mockResolvedValue([]);
        db.task.count.mockResolvedValue(0);
    });
    const budgetFilter = () => (db.task.findMany.mock.calls[0][0].where.AND as { OR?: { budgetAmountNum?: object }[] }[]).at(-1)!.OR![1].budgetAmountNum;

    it.each<[string, object]>([
        ['?q=tap&minBudget=10', { gte: 10 }], ['?q=tap&maxBudget=90', { lte: 90 }], ['?q=tap&minBudget=x&maxBudget=y', {}],
        ['?q=tap&minBudget=1&maxBudget=2', { gte: 1, lte: 2 }],
    ])('filters by budget %s', async (query, expected) => {
        expect((await search(req(undefined, `${query}&page=x&limit=x`))).status).toBe(200);
        expect(budgetFilter()).toEqual(expected);
    });
});

describe('favourites', () => {
    it('answers 500 when saving fails, and "no" when the check does', async () => {
        auth.mockRejectedValue(new Error('db'));
        expect((await toggleFavorite(req({ taskId: 't' }))).status).toBe(500);
        await expect((await isFavorite(req(undefined, '?taskId=t'))).json()).resolves.toEqual({ isFavorite: false });
    });
});

describe('uploading a picture', () => {
    // Spied, not module-mocked: nothing here may write into public/uploads.
    let mkdir: jest.SpyInstance;
    let writeFile: jest.SpyInstance;
    const send = (file?: Blob) => {
        const form = new FormData();
        if (file) form.set('file', file, 'a.png');
        return upload(new Request('https://self.test/api/upload', { method: 'POST', body: form }));
    };
    const png = () => new Blob(['x'], { type: 'image/png' });
    beforeEach(() => {
        delete process.env.BLOB_READ_WRITE_TOKEN;
        delete process.env.VERCEL;
        mkdir = jest.spyOn(fs, 'mkdir').mockResolvedValue(undefined);
        writeFile = jest.spyOn(fs, 'writeFile').mockResolvedValue(undefined);
    });
    afterEach(() => jest.restoreAllMocks());

    it.each([null, {}])('needs a session (%p)', async (payload) => {
        auth.mockResolvedValue(payload);
        expect((await send(png())).status).toBe(401);
    });

    it.each<[string, Blob | undefined]>([
        ['no file', undefined],
        ['a script', new Blob(['x'], { type: 'text/html' })],
        ['an oversized picture', new Blob([new Uint8Array(4 * 1024 * 1024 + 1)], { type: 'image/png' })],
    ])('rejects %s', async (_n, file) => {
        expect((await send(file)).status).toBe(400);
        expect(put).not.toHaveBeenCalled();
        expect(writeFile).not.toHaveBeenCalled();
    });

    it('stores in Blob under the owner id', async () => {
        process.env.BLOB_READ_WRITE_TOKEN = 't';
        (put as jest.Mock).mockResolvedValue({ url: 'https://blob/a.png' });
        const data = await (await send(png())).json();
        expect(data.url).toBe('https://blob/a.png');
        expect((put as jest.Mock).mock.calls[0][0]).toMatch(/^uploads\/me-\d+\.png$/);
    });

    it('says storage is missing on Vercel', async () => {
        process.env.VERCEL = '1';
        expect((await send(png())).status).toBe(503);
    });

    it('writes to the local folder in development, and answers 500 on failure', async () => {
        const data = await (await send(png())).json();
        expect(data.url).toMatch(/^\/uploads\/me-\d+\.png$/);
        expect(mkdir).toHaveBeenCalled();
        writeFile.mockRejectedValue(new Error('disk'));
        expect((await send(png())).status).toBe(500);
    });
});

describe('SmartPay callback', () => {
    it('handles a payment without an order id or bank, and survives a failed receipt', async () => {
        (verifyWebhookSignature as jest.Mock).mockReturnValue(true);
        db.payment.findUnique.mockResolvedValue({ id: 'p', amount: 10, userId: 'u', plan: 'unknown', description: 'd', user: { email: 'a@b.tj', fullName: 'A', locale: 'ru' } });
        db.payment.updateMany.mockResolvedValue({ count: 1 });
        db.payment.update.mockResolvedValue({});
        (sendPaymentReceiptEmail as jest.Mock).mockRejectedValue(new Error('mail'));
        (sendPushNotification as jest.Mock).mockResolvedValue(undefined);
        expect((await smartpay(req({ amount: 1000, payment_id: 7, status: 'Charged' }))).status).toBe(200);
        await settle();
        expect(db.payment.findUnique.mock.calls[0][0].where.smartpayOrderId).toBe('');
        expect(db.payment.update.mock.calls[0][0].data).toEqual({ transactionId: '7', paymentMethod: null });
        expect(sendPaymentReceiptEmail).toHaveBeenCalled();
    });
});

describe('RevenueCat callback', () => {
    it('refuses a request without the shared value', async () => {
        process.env.REVENUECAT_WEBHOOK_AUTH = 'secret';
        expect((await revenuecat(req({}))).status).toBe(401);
    });
});
