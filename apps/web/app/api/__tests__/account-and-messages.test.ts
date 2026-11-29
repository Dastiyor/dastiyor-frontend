/** @jest-environment node */
import { prismaMock } from '../../../__tests__/mocks/prisma';
import { DELETE as deleteAccount } from '../account/route';
import { GET as rolePreview, POST as changeRole } from '../account/role/route';
import { GET as conversations, DELETE as deleteConversation } from '../conversations/route';
import { GET as getMessages, POST as sendMessage } from '../messages/route';
import { GET as expire } from '../cron/expire-subscriptions/route';
import { GET as health } from '../health/route';
import { requireAuth } from '@/lib/require-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { switchRole, getRoleSwitchPreview } from '@/lib/role-switch';
import { sendNewMessageNotification, sendPlanEndingEmail } from '@/lib/notifications/email';
import { sendPushNotification } from '@/lib/web-push';

jest.mock('@/lib/require-auth', () => ({ requireAuth: jest.fn() }));
jest.mock('@/lib/rate-limit', () => ({
    checkRateLimit: jest.fn(),
    getClientIP: jest.fn(() => '1.2.3.4'),
    rateLimitExceededResponse: jest.fn(() => new Response(null, { status: 429 })),
}));
jest.mock('@/lib/role-switch', () => ({ switchRole: jest.fn(), getRoleSwitchPreview: jest.fn() }));
jest.mock('@/lib/notifications/email', () => ({ sendNewMessageNotification: jest.fn(), sendPlanEndingEmail: jest.fn() }));
jest.mock('@/lib/web-push', () => ({ sendPushNotification: jest.fn() }));

const ENV = { ...process.env };
const db = prismaMock as unknown as Record<string, Record<string, jest.Mock>>;
const transaction = prismaMock.$transaction as unknown as jest.Mock;
const auth = requireAuth as jest.Mock;
const limit = checkRateLimit as jest.Mock;
const req = (method = 'GET', body?: unknown, query = '', headers: Record<string, string> = {}) =>
    new Request(`https://self.test/api/x${query}`, {
        method, headers, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    });

beforeEach(() => {
    process.env = { ...ENV };
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    auth.mockResolvedValue({ id: 'me', role: 'CUSTOMER' });
    limit.mockResolvedValue({ allowed: true, resetIn: 0 });
    (sendNewMessageNotification as jest.Mock).mockResolvedValue(true);
    (sendPushNotification as jest.Mock).mockResolvedValue(undefined);
});
afterAll(() => { process.env = ENV; });

describe('deleting an account', () => {
    beforeEach(() => {
        transaction.mockImplementation(async (run: (tx: unknown) => Promise<void>) => run(prismaMock));
        db.task.findMany.mockResolvedValue([{ id: 't1' }]);
    });

    it('needs a session', async () => {
        auth.mockResolvedValue(null);
        expect((await deleteAccount(req('DELETE'))).status).toBe(401);
        expect(transaction).not.toHaveBeenCalled();
    });

    it.each([['+992900000001', 1], [null, 0]])('removes everything of an account with phone %p', async (phone, codeDeletes) => {
        db.user.findUnique.mockResolvedValue({ phone });
        expect((await deleteAccount(req('DELETE'))).status).toBe(200);
        expect(db.verificationCode.deleteMany).toHaveBeenCalledTimes(codeDeletes);
        for (const model of ['taskFavorite', 'review', 'message', 'response', 'report', 'notification', 'passwordReset', 'payment', 'subscription', 'pushSubscription', 'deviceToken']) {
            expect(db[model].deleteMany).toHaveBeenCalled();
        }
        expect(db.actionLog.updateMany).toHaveBeenCalledWith({ where: { userId: 'me' }, data: { userId: null } });
        expect(db.task.updateMany).toHaveBeenCalledWith({ where: { assignedUserId: 'me' }, data: { assignedUserId: null } });
        expect(db.user.delete).toHaveBeenCalledWith({ where: { id: 'me' } });
    });

    it('answers 500 when the deletion fails', async () => {
        transaction.mockRejectedValue(new Error('db'));
        expect((await deleteAccount(req('DELETE'))).status).toBe(500);
    });
});

describe('switching role', () => {
    it('answers 500 when the preview or the switch fails', async () => {
        (getRoleSwitchPreview as jest.Mock).mockRejectedValue(new Error('db'));
        expect((await rolePreview(req())).status).toBe(500);
        (switchRole as jest.Mock).mockRejectedValue(new Error('db'));
        expect((await changeRole(req('POST', { role: 'PROVIDER' }))).status).toBe(500);
    });

    it('treats an unreadable body as no role, and reports a vanished account', async () => {
        (switchRole as jest.Mock).mockResolvedValue({ ok: true, role: 'PROVIDER', cancelledTasks: 0 });
        db.user.findUnique.mockResolvedValue(null);
        auth.mockResolvedValue({ id: 'me' });
        expect((await changeRole(req('POST', '{'))).status).toBe(404);
        expect(switchRole).toHaveBeenCalledWith('me', undefined);
    });

    it('records no previous role when the token carries none', async () => {
        auth.mockResolvedValue({ id: 'me' });
        (switchRole as jest.Mock).mockResolvedValue({ ok: true, role: 'PROVIDER', cancelledTasks: 0 });
        db.user.findUnique.mockResolvedValue({ id: 'me', email: 'a@b.tj', fullName: 'A', role: 'PROVIDER', tokenVersion: 1 });
        expect((await changeRole(req('POST', { role: 'PROVIDER' }))).status).toBe(200);
    });
});

describe('conversations', () => {
    const person = (id: string, skills: string | null) => ({ id, fullName: id, role: 'PROVIDER', skills, avatar: null });
    const message = (over: object) => ({ senderId: 'me', receiverId: 'p1', sender: person('me', null), receiver: person('p1', 'Plumbing, Paint'), taskId: null, task: null, content: 'hi', imageUrl: null, isRead: true, createdAt: new Date('2026-11-01'), ...over });

    it('groups by partner and task, newest first, with a badge and unread count', async () => {
        db.message.findMany.mockResolvedValue([
            message({}),
            message({ senderId: 'p2', receiverId: 'me', sender: person('p2', null), receiver: person('me', null), taskId: 't1', task: { id: 't1', title: 'Job', category: 'Ремонт' }, isRead: false, createdAt: new Date('2026-11-02') }),
        ]);
        const { conversations: list } = await (await conversations(req())).json();
        expect(list.map((c: { partnerId: string }) => c.partnerId)).toEqual(['p2', 'p1']);
        expect(list[0].unreadCount).toBe(1);
    });

    it('refuses to delete a chat with oneself, and reports failures', async () => {
        expect((await deleteConversation(req('DELETE', undefined, '?userId=me'))).status).toBe(400);
        transaction.mockRejectedValue(new Error('db'));
        expect((await deleteConversation(req('DELETE', undefined, '?userId=p1'))).status).toBe(500);
    });
});

describe('messages', () => {
    const send = (body: object) => sendMessage(req('POST', { receiverId: 'p1', ...body }));
    beforeEach(() => {
        db.user.findUnique.mockResolvedValue({ id: 'p1', email: 'p@b.tj', locale: 'tj' });
        db.message.create.mockResolvedValue({ id: 'm1', sender: { id: 'me', fullName: 'Me' } });
        db.message.findFirst.mockResolvedValue(null);
    });

    it.each(['5', 'abc'])('reads with limit=%s', async (limitParam) => {
        db.message.findMany.mockResolvedValue([]);
        db.message.updateMany.mockResolvedValue({ count: 0 });
        expect((await getMessages(req('GET', undefined, `?userId=p1&limit=${limitParam}`))).status).toBe(200);
        expect(db.message.findMany.mock.calls[0][0].take).toBeGreaterThanOrEqual(5);
    });

    it('is rate limited', async () => {
        limit.mockResolvedValue({ allowed: false, resetIn: 1 });
        expect((await send({ content: 'hi' })).status).toBe(429);
    });

    it.each([
        [{ content: 'x'.repeat(2001) }], [{ content: 'a', imageUrl: 'javascript:1' }], [{ content: 'a', imageUrl: 5 }],
        [{ content: 'a', imageUrl: `https://x/${'a'.repeat(2000)}` }], [{ content: '   ' }],
    ])('rejects %#', async (body) => {
        expect((await send(body)).status).toBe(400);
        expect(db.message.create).not.toHaveBeenCalled();
    });

    it('emails the receiver once, linking to the task thread', async () => {
        process.env.NEXT_PUBLIC_APP_URL = 'https://app.test';
        db.task.findUnique.mockResolvedValue({ userId: 'me', assignedUserId: 'p1', responses: [] });
        (sendNewMessageNotification as jest.Mock).mockRejectedValue(new Error('mail'));
        expect((await send({ content: 'hi', taskId: 't1' })).status).toBe(201);
        await new Promise((r) => setTimeout(r, 0));
        expect(sendNewMessageNotification).toHaveBeenCalledWith('p@b.tj', 'Me', 'hi', 'https://app.test/messages?userId=me&taskId=t1', 'tj');
    });

    it('uses the default site address, and sends no email for a picture alone', async () => {
        delete process.env.NEXT_PUBLIC_APP_URL;
        await send({ content: 'hi' });
        expect((sendNewMessageNotification as jest.Mock).mock.calls[0][3]).toBe('https://dastiyor.com/messages?userId=me');
        (sendNewMessageNotification as jest.Mock).mockClear();
        expect((await send({ imageUrl: 'https://x/a.png' })).status).toBe(201);
        expect(sendNewMessageNotification).not.toHaveBeenCalled();
    });

    it('is not failed by a push that does not go out', async () => {
        (sendPushNotification as jest.Mock).mockRejectedValue(new Error('push'));
        expect((await send({ content: 'hi' })).status).toBe(201);
        expect(sendPushNotification).toHaveBeenCalled();
    });

    it('answers 500 when saving fails', async () => {
        db.message.create.mockRejectedValue(new Error('db'));
        expect((await send({ content: 'hi' })).status).toBe(500);
    });
});

describe('subscription cron', () => {
    const run = () => expire(req('GET', undefined, '', { authorization: 'Bearer secret' }));

    it('is disabled without a secret', async () => {
        delete process.env.CRON_SECRET;
        expect((await run()).status).toBe(503);
    });

    it('reminds an owner of an unknown plan by its stored name, without an email address', async () => {
        process.env.CRON_SECRET = 'secret';
        db.subscription.updateMany.mockResolvedValue({ count: 0 });
        db.verificationCode.deleteMany.mockResolvedValue({ count: 0 });
        db.passwordReset.deleteMany.mockResolvedValue({ count: 0 });
        db.subscription.findMany.mockResolvedValue([{ userId: 'u', plan: 'legacy', endDate: new Date(), user: { locale: 'ru', email: null, fullName: 'A' } }]);
        await expect((await run()).json()).resolves.toMatchObject({ reminded: 1 });
        expect((sendPushNotification as jest.Mock).mock.calls[0][1].body).toContain('legacy');
        expect(sendPlanEndingEmail).not.toHaveBeenCalled();
    });
});

describe('health', () => {
    it('reports the database', async () => {
        (prismaMock.$queryRaw as unknown as jest.Mock).mockResolvedValue([1]);
        const up = await health();
        expect(up.status).toBe(200);
        await expect(up.json()).resolves.toMatchObject({ status: 'ok' });
        (prismaMock.$queryRaw as unknown as jest.Mock).mockRejectedValue(new Error('db'));
        const down = await health();
        expect(down.status).toBe(503);
        await expect(down.json()).resolves.toMatchObject({ status: 'degraded', db: { ok: false } });
    });
});
