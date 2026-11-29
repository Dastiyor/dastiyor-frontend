/** @jest-environment node */
import { GET as appleStart } from '../apple/route';
import { POST as appleCallback } from '../apple/callback/route';
import { POST as appleMobile } from '../apple/mobile/route';
import { GET as googleStart } from '../google/route';
import { GET as googleCallback } from '../google/callback/route';
import { POST as googleMobile } from '../google/mobile/route';
import { jwtVerify } from 'jose';
import { upsertOAuthUser, oauthAccountExists } from '@/lib/oauth';
import { persistRequestLocale } from '@/lib/persist-locale';
import { cookies } from 'next/headers';

jest.mock('jose', () => ({ createRemoteJWKSet: jest.fn(() => 'jwks'), jwtVerify: jest.fn() }));
jest.mock('@/lib/oauth', () => ({ ...jest.requireActual('@/lib/oauth'), upsertOAuthUser: jest.fn(), oauthAccountExists: jest.fn() }));
jest.mock('@/lib/persist-locale', () => ({ persistRequestLocale: jest.fn() }));
jest.mock('next/headers', () => ({ cookies: jest.fn() }));

const ENV = { ...process.env };
const APP = 'https://app.test';
const user = { id: 'u1', email: 'a@b.tj', fullName: 'Ali', role: 'CUSTOMER', locale: 'ru', phoneVerified: true };
const state = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
const location = (r: Response) => r.headers.get('location')!;
const upsert = upsertOAuthUser as jest.Mock;

beforeEach(() => {
    process.env = {
        ...ENV, NEXT_PUBLIC_APP_URL: APP, APPLE_CLIENT_ID: 'apple-id', APPLE_BUNDLE_ID: 'bundle',
        GOOGLE_CLIENT_ID: 'g-id', GOOGLE_CLIENT_SECRET: 'g-secret',
    };
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    upsert.mockResolvedValue({ user, token: 't', isNew: false });
    (persistRequestLocale as jest.Mock).mockResolvedValue('ru');
    (jwtVerify as jest.Mock).mockResolvedValue({ payload: { sub: 'apple-sub', email: 'a@b.tj' } });
    (cookies as jest.Mock).mockResolvedValue({ get: () => ({ value: 'n1' }) });
});
afterAll(() => { process.env = ENV; });

describe.each([
    ['Apple', appleStart, 'APPLE_CLIENT_ID', 'appleid.apple.com'],
    ['Google', googleStart, 'GOOGLE_CLIENT_ID', 'accounts.google.com'],
])('starting %s sign-in', (_name, start, key, host) => {
    it('sends the browser to the provider with a nonce, role and return path', async () => {
        const res = await start(new Request('https://self.test/api/auth/x?role=provider&redirect=/tasks'));
        const url = new URL(location(res));
        expect(url.host).toBe(host);
        const sent = JSON.parse(Buffer.from(url.searchParams.get('state')!, 'base64url').toString());
        expect(sent).toMatchObject({ role: 'provider', redirect: '/tasks' });
        expect(res.headers.get('set-cookie')).toContain(sent.nonce);
    });

    it('defaults to a customer, uses the request origin, and drops no return path', async () => {
        delete process.env.NEXT_PUBLIC_APP_URL;
        const url = new URL(location(await start(new Request('https://self.test/api/auth/x'))));
        expect(url.searchParams.get('redirect_uri')).toContain('https://self.test/');
        const sent = JSON.parse(Buffer.from(url.searchParams.get('state')!, 'base64url').toString());
        expect(sent.role).toBe('customer');
        expect(sent.redirect).toBeUndefined();
    });

    it('says it is unavailable without credentials', async () => {
        delete process.env[key];
        expect(location(await start(new Request('https://self.test/x')))).toBe(`${APP}/login?error=oauth_unavailable`);
    });
});

describe('Apple callback', () => {
    const call = (fields: Record<string, string>, cookie = 'a=1; oauth_state_nonce=n1') => {
        const form = new FormData();
        for (const [k, v] of Object.entries(fields)) form.set(k, v);
        return appleCallback(new Request('https://self.test/api/auth/apple/callback', { method: 'POST', body: form, headers: cookie ? { cookie } : {} }));
    };
    const ok = { code: 'c', id_token: 'i', state: state({ nonce: 'n1', role: 'provider' }) };

    it('signs in with the name Apple sends the first time', async () => {
        const res = await call({ ...ok, user: JSON.stringify({ name: { firstName: 'Ali', lastName: 'Karim' } }) });
        expect(res.status).toBeLessThan(400);
        expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ provider: 'apple', providerId: 'apple-sub', name: 'Ali Karim', role: 'provider' }));
        expect(location(res)).not.toContain('error=');
    });

    it.each([['no name', {}], ['an empty name', { user: '{"name":{}}' }], ['an unreadable name', { user: 'nope' }]])(
        'uses the email for %s', async (_n, extra) => {
            delete process.env.NEXT_PUBLIC_APP_URL;
            await call({ ...ok, state: state({ nonce: 'n1' }), ...extra });
            expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ name: 'a', role: 'customer' }));
        });

    it('still signs in without an email or when the language cannot be saved', async () => {
        (jwtVerify as jest.Mock).mockResolvedValue({ payload: { sub: 's', email: 5 } });
        (persistRequestLocale as jest.Mock).mockRejectedValue(new Error('db'));
        await call(ok);
        expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ email: '', name: 'User' }));
    });

    it.each([{ code: '', id_token: 'i' }, { code: 'c', id_token: '' }])('fails without %p', async (fields) => {
        expect(location(await call({ ...fields, state: ok.state }))).toContain('error=oauth_failed');
        expect(upsert).not.toHaveBeenCalled();
    });

    it.each<[string, Record<string, string>, string]>([
        ['another nonce', ok, 'oauth_state_nonce=other'],
        ['no cookie', ok, ''],
        ['a state without a nonce', { ...ok, state: state({ role: 'x' }) }, 'oauth_state_nonce=n1'],
        ['an unreadable state', { ...ok, state: '!!' }, 'oauth_state_nonce=n1'],
        ['no state', { code: 'c', id_token: 'i' }, 'oauth_state_nonce=n1'],
    ])('rejects %s', async (_n, fields, cookie) => {
        expect(location(await call(fields, cookie))).toBe(`${APP}/login?error=oauth_failed`);
        expect(upsert).not.toHaveBeenCalled();
    });

    it.each([
        ['no client id', () => { delete process.env.APPLE_CLIENT_ID; }],
        ['a token without a subject', () => { (jwtVerify as jest.Mock).mockResolvedValue({ payload: {} }); }],
        ['a numeric subject', () => { (jwtVerify as jest.Mock).mockResolvedValue({ payload: { sub: 1 } }); }],
        ['a bad signature', () => { (jwtVerify as jest.Mock).mockRejectedValue(new Error('sig')); }],
    ])('fails with %s', async (_n, arrange) => {
        arrange();
        expect(location(await call(ok))).toBe(`${APP}/login?error=oauth_failed`);
    });
});

describe('Google callback', () => {
    const realFetch = global.fetch;
    const answer = (body: unknown, good = true) => ({ ok: good, json: async () => body }) as Response;
    const call = (query: string) => googleCallback(new Request(`https://self.test/api/auth/google/callback${query}`));
    const good = `?code=c&state=${state({ nonce: 'n1' })}`;
    afterEach(() => { global.fetch = realFetch; });
    const provider = (profile: object = { sub: 'g', email: 'a@b.tj' }) => {
        global.fetch = jest.fn().mockResolvedValueOnce(answer({ access_token: 'x' })).mockResolvedValueOnce(answer(profile));
    };

    it('signs in as a customer named after the email when Google gives no name', async () => {
        delete process.env.NEXT_PUBLIC_APP_URL;
        provider();
        (persistRequestLocale as jest.Mock).mockRejectedValue(new Error('db'));
        const res = await call(good);
        expect(location(res)).not.toContain('error=');
        expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ name: 'a', role: 'customer' }));
    });

    it('keeps the Google name and the requested role', async () => {
        provider({ sub: 'g', email: 'a@b.tj', name: 'Ali' });
        await call(`?code=c&state=${state({ nonce: 'n1', role: 'provider' })}`);
        expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ali', role: 'provider' }));
    });

    it.each(['?error=access_denied&code=c', ''])('treats "%s" as cancelled', async (query) => {
        expect(location(await call(query))).toContain('error=oauth_cancelled');
    });

    it.each(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'])('is unavailable without %s', async (key) => {
        delete process.env[key];
        expect(location(await call(good))).toContain('oauth_unavailable');
    });

    it.each([
        ['no state', '?code=c'],
        ['an unreadable state', '?code=c&state=!!'],
        ['a state without a nonce', `?code=c&state=${state({})}`],
        ['another nonce', `?code=c&state=${state({ nonce: 'zz' })}`],
    ])('rejects %s', async (_n, query) => {
        expect(location(await call(query))).toBe(`${APP}/login?error=oauth_failed`);
        expect(upsert).not.toHaveBeenCalled();
    });

    it('rejects when the nonce cookie is gone', async () => {
        (cookies as jest.Mock).mockResolvedValue({ get: () => undefined });
        expect(location(await call(good))).toContain('oauth_failed');
    });

    it.each([
        ['the code exchange', [answer({}, false)]],
        ['the profile request', [answer({ access_token: 'x' }), answer({}, false)]],
    ])('fails when %s is refused', async (_n, answers) => {
        const mock = jest.fn();
        answers.forEach((a) => mock.mockResolvedValueOnce(a));
        global.fetch = mock;
        expect(location(await call(good))).toBe(`${APP}/login?error=oauth_failed`);
    });
});

describe('app sign-in', () => {
    const realFetch = global.fetch;
    afterEach(() => { global.fetch = realFetch; });
    const post = (body: unknown) => new Request('https://self.test/x', { method: 'POST', body: JSON.stringify(body) });

    it('Apple: needs a token and a complete profile', async () => {
        expect((await appleMobile(post({}))).status).toBe(400);
        (jwtVerify as jest.Mock).mockResolvedValue({ payload: { sub: 's' } });
        expect((await appleMobile(post({ identityToken: 't' }))).status).toBe(401);
        (jwtVerify as jest.Mock).mockResolvedValue({ payload: {} });
        expect((await appleMobile(post({ identityToken: 't', email: 'a@b.tj' }))).status).toBe(401);
    });

    it('Apple: takes the email and name the app kept, and asks the role of a new account', async () => {
        (jwtVerify as jest.Mock).mockResolvedValue({ payload: { sub: 's' } });
        (oauthAccountExists as jest.Mock).mockResolvedValue(false);
        await expect((await appleMobile(post({ identityToken: 't', email: 'kept@b.tj', deferRole: true }))).json()).resolves.toEqual({ roleRequired: true });
        await appleMobile(post({ identityToken: 't', email: 'kept@b.tj', fullName: 'Kept', role: 'provider' }));
        expect(upsert).toHaveBeenLastCalledWith(expect.objectContaining({ email: 'kept@b.tj', name: 'Kept', role: 'provider' }));
        (oauthAccountExists as jest.Mock).mockResolvedValue(true);
        await appleMobile(post({ identityToken: 't', email: 'kept@b.tj', deferRole: true }));
        expect(upsert).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'kept', role: 'customer' }));
    });

    it('Apple: is unavailable without a bundle id', async () => {
        delete process.env.APPLE_BUNDLE_ID;
        expect((await appleMobile(post({ identityToken: 't' }))).status).toBe(503);
    });

    it('Apple: answers 500 when saving fails', async () => {
        upsert.mockRejectedValue(new Error('db'));
        expect((await appleMobile(post({ identityToken: 't' }))).status).toBe(500);
    });

    it('Google: names a new account after the email, and answers 500 when saving fails', async () => {
        global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ sub: 'g', email: 'a@b.tj' }) });
        expect((await googleMobile(post({ accessToken: 't' }))).status).toBe(200);
        expect(upsert).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'a' }));
        upsert.mockRejectedValue(new Error('db'));
        expect((await googleMobile(post({ accessToken: 't' }))).status).toBe(500);
    });
});
