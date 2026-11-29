/** @jest-environment node */
import type { PrismaClient } from '@prisma/client';
import { mockDeep, DeepMockProxy } from 'jest-mock-extended';

let db: DeepMockProxy<PrismaClient>;
jest.mock('@/lib/prisma', () => ({ __esModule: true, get prisma() { return db; } }));

const webpush = { setVapidDetails: jest.fn(), sendNotification: jest.fn() };
jest.mock('web-push', () => ({ __esModule: true, default: webpush }));

type Mod = typeof import('@/lib/web-push');
const ENV = { ...process.env };
/** web-push.ts reads the VAPID keys at load; each load also gets an empty database. */
function load(env: Record<string, string>) {
    process.env = { ...ENV, NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv', ...env };
    db = mockDeep<PrismaClient>();
    let mod!: Mod;
    jest.isolateModules(() => { mod = require('@/lib/web-push'); });
    return { mod, db };
}
const sub = (id: string, userId = 'u') => ({ id, userId, endpoint: `https://push/${id}`, p256dh: 'p', auth: 'a' });
const payload = { title: 't', body: 'b' };
const reply = (data: unknown) => ({ json: async () => data }) as Response;
const dead = { status: 'error', details: { error: 'DeviceNotRegistered' } };
const realFetch = global.fetch;
let fetchMock: jest.Mock;

beforeEach(() => {
    webpush.sendNotification.mockReset().mockResolvedValue({});
    fetchMock = jest.fn().mockResolvedValue(reply({ data: [] }));
    global.fetch = fetchMock;
});
afterAll(() => { process.env = ENV; global.fetch = realFetch; });

describe.each(['one', 'many'])('push to %s', (kind) => {
    const run = (mod: Mod, p: { title: string; body: string; icon?: string; url?: string } = payload) =>
        kind === 'one' ? mod.sendPushNotification('u', p) : mod.sendPushToMany([{ userId: 'u', payload: p }]);

    it('drops subscriptions and tokens that are gone', async () => {
        const { mod, db } = load({ EXPO_ACCESS_TOKEN: 'x' });
        db.pushSubscription.findMany.mockResolvedValue([sub('ok'), sub('gone'), sub('missing'), sub('busy')] as never);
        webpush.sendNotification.mockImplementation(async (s: { endpoint: string }) => {
            const code = ({ gone: 410, missing: 404, busy: 500 } as Record<string, number>)[s.endpoint.split('/').pop()!];
            if (code) throw Object.assign(new Error('push'), { statusCode: code });
        });
        db.pushSubscription.deleteMany.mockRejectedValue(new Error('db'));
        db.deviceToken.findMany.mockResolvedValue([{ token: 'a', userId: 'u' }, { token: 'b', userId: 'u' }] as never);
        db.deviceToken.deleteMany.mockRejectedValue(new Error('db'));
        fetchMock.mockResolvedValue(reply({ data: [{ status: 'ok' }, dead] }));

        await expect(run(mod, { ...payload, icon: '/i.png', url: '/x' })).resolves.toBeUndefined();
        expect(db.pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['gone', 'missing'] } } });
        expect(db.deviceToken.deleteMany).toHaveBeenCalledWith({ where: { token: { in: ['b'] } } });
        expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer x');
    });

    it('does nothing with no subscriptions or devices', async () => {
        const { mod, db } = load({});
        db.pushSubscription.findMany.mockResolvedValue([]);
        db.deviceToken.findMany.mockResolvedValue([]);
        await run(mod);
        expect(webpush.sendNotification).not.toHaveBeenCalled();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
        ['a network error', () => Promise.reject(new Error('net'))],
        ['an unreadable reply', () => Promise.resolve({ json: () => Promise.reject(new Error('html')) } as unknown as Response)],
        ['a reply without tickets', () => Promise.resolve(reply({}))],
    ])('keeps tokens after %s', async (_name, answer) => {
        const { mod, db } = load({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: '', EXPO_ACCESS_TOKEN: '' });
        db.deviceToken.findMany.mockResolvedValue([{ token: 'a', userId: 'u' }] as never);
        fetchMock.mockImplementation(answer);
        await run(mod);
        expect(db.pushSubscription.findMany).not.toHaveBeenCalled();
        expect(db.deviceToken.deleteMany).not.toHaveBeenCalled();
        expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
    });

    it('sends web push with default icon and link', async () => {
        const { mod, db } = load({});
        db.pushSubscription.findMany.mockResolvedValue([sub('ok')] as never);
        db.deviceToken.findMany.mockResolvedValue([]);
        await run(mod);
        expect(JSON.parse(webpush.sendNotification.mock.calls[0][1])).toMatchObject({ icon: '/icon-192x192.png', data: { url: '/' } });
        expect(db.pushSubscription.deleteMany).not.toHaveBeenCalled();
    });
});

it('sets the VAPID details only with both keys', () => {
    webpush.setVapidDetails.mockClear();
    load({ VAPID_PRIVATE_KEY: '' });
    expect(webpush.setVapidDetails).not.toHaveBeenCalled();
    load({ VAPID_SUBJECT: 'mailto:x@y.z' });
    expect(webpush.setVapidDetails).toHaveBeenCalledWith('mailto:x@y.z', 'pub', 'priv');
});

it('ignores an empty batch', async () => {
    const { mod, db } = load({});
    await mod.sendPushToMany([]);
    expect(db.deviceToken.findMany).not.toHaveBeenCalled();
});
