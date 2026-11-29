/** @jest-environment node */
import { prismaMock } from '../../__tests__/mocks/prisma';
import { verifyJWTWithVersion } from '@/lib/auth';
import { oauthAccountExists, upsertOAuthUser, oauthCookieOptions } from '@/lib/oauth';
import { consumeOtp, issueOtp, OTP_TTL_MS, OTP_MAX_LIVE } from '@/lib/otp';
import { isSafeAvatarUrl } from '@/lib/avatar-url';
import { sendWelcomeEmail } from '@/lib/notifications/email';
import { sendVerificationCode } from '@/lib/notifications/sms';
import { logAction } from '@/lib/audit';
import { jwtVerify } from 'jose';

jest.mock('@/lib/notifications/email', () => ({ sendWelcomeEmail: jest.fn() }));
jest.mock('@/lib/notifications/sms', () => ({ sendVerificationCode: jest.fn() }));

const ENV = { ...process.env };
const db = prismaMock as unknown as Record<string, Record<string, jest.Mock>>;
const account = { id: 'u1', email: 'a@b.tj', role: 'CUSTOMER', tokenVersion: 2, fullName: 'Ali' };

beforeEach(() => {
    process.env = { ...ENV };
    (logAction as jest.Mock).mockClear();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterAll(() => { process.env = ENV; });

it('refuses to start without a signing secret', () => {
    delete process.env.JWT_SECRET;
    expect(() => jest.isolateModules(() => { require('@/lib/auth'); })).toThrow('JWT_SECRET');
});

describe('revocation check', () => {
    const payload = (p: object) => (jwtVerify as jest.Mock).mockResolvedValueOnce({ payload: p });

    it('rejects an unreadable token or one without an account', async () => {
        await expect(verifyJWTWithVersion('')).resolves.toBeNull();
        payload({});
        await expect(verifyJWTWithVersion('a.b.c')).resolves.toBeNull();
    });

    it.each<[object, object | null, boolean]>([
        [{ id: 'u1', tv: 2 }, { tokenVersion: 2 }, true],
        [{ id: 'u1' }, { tokenVersion: 0 }, true],
        [{ id: 'u1', tv: 1 }, { tokenVersion: 2 }, false],
        [{ id: 'u1' }, null, false],
    ])('token %p against account %p', async (token, user, good) => {
        payload(token);
        db.user.findUnique.mockResolvedValue(user);
        await expect(verifyJWTWithVersion('a.b.c')).resolves.toEqual(good ? token : null);
    });
});

describe('OAuth accounts', () => {
    it.each(['google', 'apple'] as const)('knows an existing %s account by id or email', async (provider) => {
        db.user.findUnique.mockResolvedValueOnce({ id: 'u1' });
        await expect(oauthAccountExists({ provider, providerId: 'x', email: 'a@b.tj' })).resolves.toBe(true);
        db.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'u1' });
        await expect(oauthAccountExists({ provider, providerId: 'x', email: 'a@b.tj' })).resolves.toBe(true);
        db.user.findUnique.mockResolvedValue(null);
        await expect(oauthAccountExists({ provider, providerId: 'x', email: 'a@b.tj' })).resolves.toBe(false);
    });

    it.each(['google', 'apple'] as const)('signs an existing %s account in', async (provider) => {
        db.user.findUnique.mockResolvedValue(account);
        await expect(upsertOAuthUser({ provider, providerId: 'x', email: 'a@b.tj', name: 'A', role: 'provider' })).resolves.toMatchObject({ isNew: false, user: { role: 'CUSTOMER' } });
        expect(db.user.create).not.toHaveBeenCalled();
    });

    it.each([['google', { googleId: 'x' }], ['apple', { appleId: 'x' }]] as const)('links %s to the account with that email', async (provider, data) => {
        db.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(account);
        db.user.update.mockResolvedValue(account);
        await expect(upsertOAuthUser({ provider, providerId: 'x', email: 'a@b.tj', name: 'A' })).resolves.toMatchObject({ isNew: false });
        expect(db.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data });
    });

    it.each([
        ['google', 'provider', 'Ali', { fullName: 'Ali', role: 'PROVIDER', googleId: 'x' }],
        ['apple', undefined, '', { fullName: 'a', role: 'CUSTOMER', appleId: 'x' }],
    ] as const)('creates a %s account (%p)', async (provider, role, name, expected) => {
        db.user.findUnique.mockResolvedValue(null);
        db.user.create.mockResolvedValue(account);
        (sendWelcomeEmail as jest.Mock).mockRejectedValue(new Error('mail'));
        await expect(upsertOAuthUser({ provider, providerId: 'x', email: 'a@b.tj', name, role })).resolves.toMatchObject({ isNew: true });
        expect(db.user.create.mock.calls[0][0].data).toMatchObject(expected);
        await new Promise((r) => setTimeout(r, 0));
        expect(console.error).toHaveBeenCalled();
    });

    it('sets a secure cookie in production only', () => {
        expect(oauthCookieOptions().secure).toBe(false);
        Object.assign(process.env, { NODE_ENV: 'production' });
        expect(oauthCookieOptions().secure).toBe(true);
    });
});

describe('SMS codes', () => {
    it('keep a few live codes for ten minutes', () => {
        expect([OTP_TTL_MS, OTP_MAX_LIVE]).toEqual([600000, 3]);
    });

    it('go out by SMS', async () => {
        db.verificationCode.findMany.mockResolvedValue([]);
        (sendVerificationCode as jest.Mock).mockResolvedValue(true);
        await expect(issueOtp('+992905550101', 'LOGIN')).resolves.toBe(true);
        expect(sendVerificationCode).toHaveBeenCalled();
    });

    it('can be used once: the second of two requests loses', async () => {
        db.verificationCode.findFirst.mockResolvedValue({ id: 'c' });
        db.verificationCode.deleteMany.mockResolvedValue({ count: 0 });
        await expect(consumeOtp('+992905550101', '1', 'LOGIN')).resolves.toBe(false);
        expect(db.verificationCode.deleteMany).toHaveBeenCalledTimes(1);
    });

    it('still refuses when the refusal cannot be recorded', async () => {
        db.verificationCode.findFirst.mockResolvedValue(null);
        db.verificationCode.findMany.mockRejectedValue(new Error('db'));
        await expect(consumeOtp('+992905550101', '1', 'LOGIN')).resolves.toBe(false);
        expect(console.error).toHaveBeenCalled();
    });
});

describe('picture links', () => {
    it.each([
        'https://dastiyor.com/a.png', 'https://www.dastiyor.com/a.png', 'https://x.public.blob.vercel-storage.com/a',
        'https://supabase.co/a', 'https://x.supabase.co/a', 'https://supabase.in/a', 'https://x.supabase.in/a',
    ])('accepts %s', (url) => expect(isSafeAvatarUrl(url)).toBe(true));

    it.each([
        null, '', 5 as unknown as string, 'http://dastiyor.com/a', `https://dastiyor.com/${'a'.repeat(2000)}`,
        'https://evil-dastiyor.com/a', 'https://[',
    ])('refuses %p', (url) => expect(isSafeAvatarUrl(url)).toBe(false));
});
