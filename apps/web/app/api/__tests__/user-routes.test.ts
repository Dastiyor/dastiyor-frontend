/** @jest-environment node */
/** Lists, profile, notifications, push registration and verification documents. */
import { prismaMock } from '../../../__tests__/mocks/prisma';
import { GET as myResponses } from '../my-responses/route';
import { GET as myTasks } from '../my-tasks/route';
import { GET as notifications, PUT as readAll } from '../notifications/route';
import { PUT as setLocale } from '../profile/locale/route';
import { GET as getProfile, PUT as putProfile } from '../profile/route';
import { POST as submitDocs, GET as docStatus } from '../provider/verify/route';
import { POST as addDevice, DELETE as removeDevice } from '../push/register-device/route';
import { POST as subscribe, DELETE as unsubscribe } from '../push/subscribe/route';
import { GET as vapidKey } from '../push/vapid-key/route';
import { dynamic as configMode } from '../config/route';
import { dynamic as healthMode } from '../health/route';
import { dynamic as analyticsMode } from '../provider/analytics/route';
import { requireAuth } from '@/lib/require-auth';

jest.mock('@/lib/require-auth', () => ({ requireAuth: jest.fn() }));

const ENV = { ...process.env };
const db = prismaMock as unknown as Record<string, Record<string, jest.Mock>>;
const auth = requireAuth as jest.Mock;
const req = (method = 'GET', body?: unknown, query = '') =>
    new Request(`https://self.test/api/x${query}`, {
        method, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    });
const failing = () => auth.mockRejectedValue(new Error('db'));

beforeEach(() => {
    process.env = { ...ENV };
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    auth.mockResolvedValue({ id: 'me' });
});
afterAll(() => { process.env = ENV; });

it('keeps the route caching settings', () => {
    expect([configMode, healthMode, analyticsMode]).toEqual(['force-dynamic', 'force-dynamic', 'force-dynamic']);
});

describe.each([
    ['responses', myResponses, 'response'],
    ['tasks', myTasks, 'task'],
] as const)('my %s', (key, GET, model) => {
    const row = {
        id: 'x', title: 'Job', category: 'Ремонт', city: 'Душанбе', status: 'OPEN', urgency: 'normal',
        budgetType: 'fixed', budgetAmount: '10', featured: false, createdAt: new Date('2026-11-01'),
        _count: { responses: 2 }, message: 'm', price: '5', estimatedTime: '1', task: { id: 't' },
    };

    it('needs a session', async () => {
        auth.mockResolvedValue(null);
        expect((await GET(req())).status).toBe(401);
        auth.mockResolvedValue({});
        expect((await GET(req())).status).toBe(401);
    });

    it.each([
        ['', 1, 20, true], ['?page=abc&limit=abc', 1, 20, true], ['?page=3&limit=500', 3, 50, false],
    ])('pages %p', async (query, page, limit, hasMore) => {
        db[model].findMany.mockResolvedValue([row]);
        db[model].count.mockResolvedValue(30);
        const data = await (await GET(req('GET', undefined, query))).json();
        expect(data[key]).toHaveLength(1);
        expect(data.pagination).toMatchObject({ page, limit, total: 30, hasMore });
    });

    it('answers 500 on failure', async () => {
        failing();
        expect((await GET(req())).status).toBe(500);
    });
});

describe('notifications', () => {
    it('rebuilds text from parameters and keeps old rows as stored', async () => {
        db.notification.findMany.mockResolvedValue([
            { id: '1', type: 'OFFER_ACCEPTED', params: '{"task":"Job"}', title: 'old', message: 'old' },
            { id: '2', type: 'SYSTEM', params: null, title: 'kept', message: 'kept' },
        ]);
        db.notification.count.mockResolvedValue(2);
        db.user.findUnique.mockResolvedValue({ locale: 'ru' });
        const data = await (await notifications(req('GET', undefined, '?page=x&limit=x'))).json();
        expect(data.notifications.map((n: { title: string }) => n.title)).toEqual(['Отклик принят!', 'kept']);
    });

    it('needs a session to mark as read, and answers 500 on failure', async () => {
        auth.mockResolvedValue(null);
        expect((await readAll(req('PUT'))).status).toBe(401);
        failing();
        expect((await notifications(req())).status).toBe(500);
        expect((await readAll(req('PUT'))).status).toBe(500);
    });
});

describe('language', () => {
    it('stores a default for anything but text', async () => {
        db.user.update.mockResolvedValue({});
        expect((await setLocale(req('PUT', { locale: 7 }))).status).toBe(200);
        expect(db.user.update.mock.calls[0][0].data.locale).toBe('ru');
    });

    it('answers 500 on an unreadable body', async () => {
        expect((await setLocale(req('PUT', '{'))).status).toBe(500);
    });
});

describe('profile', () => {
    const put = (body: object) => putProfile(req('PUT', { fullName: 'Ali', ...body }));

    it('answers 500 when reading fails', async () => {
        db.user.findUnique.mockRejectedValue(new Error('db'));
        expect((await getProfile(req())).status).toBe(500);
    });

    it.each([
        [{ fullName: 'a'.repeat(101) }], [{ bio: 'a'.repeat(501) }], [{ skills: 'a'.repeat(301) }],
        [{ categories: 'Ремонт' }], [{ email: '  ' }], [{ email: 'bad' }],
    ])('rejects %#', async (body) => {
        expect((await put(body)).status).toBe(400);
        expect(db.user.update).not.toHaveBeenCalled();
    });

    it('treats a phone that is not text as empty, and clears emptied fields', async () => {
        db.user.findUnique.mockResolvedValue({ phone: null });
        db.user.update.mockResolvedValue({ id: 'me' });
        expect((await put({ phone: 5, skills: '', bio: '' })).status).toBe(200);
        expect(db.user.update.mock.calls[0][0].data).toMatchObject({ skills: null, bio: null });
    });
});

describe('verification documents', () => {
    const submit = (documentUrls: unknown) => submitDocs(req('POST', { documentUrls }));

    it.each([null, {}])('needs a session (%p)', async (payload) => {
        auth.mockResolvedValue(payload);
        expect((await submit(['https://x/a'])).status).toBe(401);
        expect((await docStatus(req())).status).toBe(401);
    });

    it.each([null, { id: 'me', role: 'CUSTOMER' }])('is for providers (%p)', async (user) => {
        db.user.findUnique.mockResolvedValue(user);
        expect((await submit(['https://x/a'])).status).toBe(403);
    });

    it.each([[undefined], ['https://x'], [[]], [[5, 'nope', 'http://x/a']]])('rejects %p', async (urls) => {
        db.user.findUnique.mockResolvedValue({ id: 'me', role: 'PROVIDER' });
        expect((await submit(urls)).status).toBe(400);
        expect(db.user.update).not.toHaveBeenCalled();
    });

    it('stores only secure links and waits for approval', async () => {
        db.user.findUnique.mockResolvedValue({ id: 'me', role: 'PROVIDER' });
        db.user.update.mockResolvedValue({});
        expect((await submit(['https://x/a', 'http://x/b'])).status).toBe(200);
        expect(db.user.update.mock.calls[0][0].data).toEqual({ verificationDocuments: '["https://x/a"]', isVerified: false });
    });

    it('reports the status', async () => {
        db.user.findUnique.mockResolvedValue(null);
        expect((await docStatus(req())).status).toBe(404);
        db.user.findUnique.mockResolvedValue({ isVerified: false, verificationDocuments: null });
        await expect((await docStatus(req())).json()).resolves.toEqual({ isVerified: false, hasDocuments: false, documents: [] });
        db.user.findUnique.mockResolvedValue({ isVerified: true, verificationDocuments: '["https://x/a"]' });
        await expect((await docStatus(req())).json()).resolves.toMatchObject({ documents: ['https://x/a'] });
    });

    it.each([new Error('db'), 'db'])('answers 500 on failure (%p)', async (failure) => {
        auth.mockRejectedValue(failure);
        expect((await submit([])).status).toBe(500);
        expect((await docStatus(req())).status).toBe(500);
    });
});

describe('device tokens', () => {
    it('needs a token to unregister', async () => {
        expect((await removeDevice(req('DELETE', {}))).status).toBe(400);
    });

    it('answers 500 on failure', async () => {
        failing();
        expect((await addDevice(req('POST', {}))).status).toBe(500);
        expect((await removeDevice(req('DELETE', {}))).status).toBe(500);
    });
});

describe('web push subscriptions', () => {
    const sub = { endpoint: 'https://push/1', keys: { p256dh: 'p', auth: 'a' } };

    it.each([null, {}])('needs a session (%p)', async (payload) => {
        auth.mockResolvedValue(payload);
        expect((await subscribe(req('POST', sub))).status).toBe(401);
        expect((await unsubscribe(req('DELETE', sub))).status).toBe(401);
    });

    it.each([[{}], [{ endpoint: 'e' }], [{ endpoint: 'e', keys: { p256dh: 'p' } }]])('rejects %p', async (body) => {
        expect((await subscribe(req('POST', body))).status).toBe(400);
        expect(db.pushSubscription.upsert).not.toHaveBeenCalled();
    });

    it('saves and removes the caller\'s own subscription', async () => {
        expect((await subscribe(req('POST', sub))).status).toBe(200);
        expect(db.pushSubscription.upsert.mock.calls[0][0].create).toEqual({ endpoint: sub.endpoint, p256dh: 'p', auth: 'a', userId: 'me' });
        expect((await unsubscribe(req('DELETE', {}))).status).toBe(400);
        expect((await unsubscribe(req('DELETE', sub))).status).toBe(200);
        expect(db.pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { endpoint: sub.endpoint, userId: 'me' } });
    });

    it('answers 500 on failure', async () => {
        failing();
        expect((await subscribe(req('POST', sub))).status).toBe(500);
        expect((await unsubscribe(req('DELETE', sub))).status).toBe(500);
    });

    it('gives out the public key when there is one', async () => {
        delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        expect((await vapidKey()).status).toBe(503);
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = 'pub';
        await expect((await vapidKey()).json()).resolves.toEqual({ publicKey: 'pub' });
    });
});
