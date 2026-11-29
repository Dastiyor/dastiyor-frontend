/** @jest-environment node */
/** The refusals and failure paths of the auth routes that their own tests leave out. */
import { prismaMock } from '../../../../__tests__/mocks/prisma';
import { POST as logout } from '../logout/route';
import { GET as me } from '../me/route';
import { POST as verifyPhone } from '../verify-phone/route';
import { POST as register } from '../register/route';
import { POST as login } from '../login/route';
import { POST as codeLogin } from '../login/code/route';
import { POST as forgotWeb } from '../forgot-password/route';
import { POST as forgotMobile } from '../forgot-password/mobile/route';
import { POST as resetWeb, GET as checkReset } from '../reset-password/route';
import { POST as resetMobile } from '../reset-password/mobile/route';
import { POST as verifyCheck } from '../verify-check/route';
import { POST as verifySend } from '../verify-send/route';
import { requireAuth } from '@/lib/require-auth';
import { verifyJWT } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { consumeOtp, issueOtp, isDesignatedTestPhone } from '@/lib/otp';
import { findPhoneResetAccount } from '@/lib/phone-account';
import { sendPasswordResetEmail, sendPasswordResetCodeEmail, sendWelcomeEmail } from '@/lib/notifications/email';
import { persistRequestLocale } from '@/lib/persist-locale';
import { cookies } from 'next/headers';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';

jest.mock('@/lib/require-auth', () => ({ requireAuth: jest.fn() }));
jest.mock('@/lib/auth', () => ({
    ...jest.requireActual('@/lib/auth'),
    verifyJWT: jest.fn(),
    signJWT: jest.fn(async () => 'jwt'),
}));
jest.mock('@/lib/rate-limit', () => ({
    checkRateLimit: jest.fn(),
    getClientIP: jest.fn(() => '1.2.3.4'),
    rateLimitExceededResponse: jest.fn(() => new Response(null, { status: 429 })),
}));
jest.mock('@/lib/otp', () => ({ consumeOtp: jest.fn(), issueOtp: jest.fn(), isDesignatedTestPhone: jest.fn() }));
jest.mock('@/lib/phone-account', () => ({ findPhoneResetAccount: jest.fn() }));
jest.mock('@/lib/notifications/email', () => ({
    sendPasswordResetEmail: jest.fn(async () => true),
    sendPasswordResetCodeEmail: jest.fn(async () => true),
    sendWelcomeEmail: jest.fn(async () => true),
}));
jest.mock('@/lib/persist-locale', () => ({ persistRequestLocale: jest.fn() }));
jest.mock('next/headers', () => ({ cookies: jest.fn() }));
jest.mock('bcryptjs', () => ({ hash: jest.fn(async () => 'hash'), compare: jest.fn() }));

const ENV = { ...process.env };
const PHONE = '+992905550101';
const limit = checkRateLimit as jest.Mock;
const db = prismaMock as unknown as Record<string, Record<string, jest.Mock>>;
const post = (body: unknown, headers: Record<string, string> = {}) =>
    new Request('https://self.test/api/auth/x', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers });
const allow = () => limit.mockResolvedValue({ allowed: true, resetIn: 0 });
const refuse = () => limit.mockResolvedValue({ allowed: false, resetIn: 1000 });
/** Allows the first (per address) check and refuses the second (per number). */
const refuseSecond = () => limit.mockResolvedValueOnce({ allowed: true, resetIn: 0 }).mockResolvedValue({ allowed: false, resetIn: 1 });
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
    process.env = { ...ENV, JWT_SECRET: 's' };
    jest.clearAllMocks();
    limit.mockReset();
    allow();
    (consumeOtp as jest.Mock).mockReset();
    (issueOtp as jest.Mock).mockReset();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    (persistRequestLocale as jest.Mock).mockResolvedValue('tj');
    (cookies as jest.Mock).mockResolvedValue({ get: () => undefined });
});
afterAll(() => { process.env = ENV; });

describe('logout', () => {
    it('revokes the session of a bearer token and clears the cookie', async () => {
        (verifyJWT as jest.Mock).mockResolvedValue({ id: 'u1' });
        db.user.update.mockRejectedValue(new Error('db'));
        const res = await logout(post({}, { authorization: 'Bearer abc' }));
        expect(res.status).toBe(200);
        expect(db.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { tokenVersion: { increment: 1 } } });
        expect(res.headers.get('set-cookie')).toContain('token=');
    });

    it('reads the web cookie, and does nothing for an unknown token', async () => {
        (cookies as jest.Mock).mockResolvedValue({ get: () => ({ value: 'cookie-token' }) });
        (verifyJWT as jest.Mock).mockResolvedValue(null);
        await logout(post({}));
        expect(verifyJWT).toHaveBeenCalledWith('cookie-token');
        expect(db.user.update).not.toHaveBeenCalled();
    });

    it('answers even without a token or when reading it throws', async () => {
        expect((await logout(post({}))).status).toBe(200);
        (cookies as jest.Mock).mockRejectedValue(new Error('x'));
        expect((await logout(post({}))).status).toBe(200);
    });
});

describe('me', () => {
    it.each([null, {}])('refuses %p', async (payload) => {
        (requireAuth as jest.Mock).mockResolvedValue(payload);
        expect((await me(post({}))).status).toBe(401);
    });

    it('refuses a deleted account and hides the provider ids', async () => {
        (requireAuth as jest.Mock).mockResolvedValue({ id: 'u1' });
        db.user.findUnique.mockResolvedValue(null);
        expect((await me(post({}))).status).toBe(401);
        db.user.findUnique.mockResolvedValue({ id: 'u1', phoneVerified: false, googleId: 'g', appleId: null });
        await expect((await me(post({}))).json()).resolves.toEqual({ id: 'u1', phoneVerified: false, phoneVerificationRequired: true });
    });
});

describe('verify-phone', () => {
    const body = { phone: PHONE, code: '111111' };
    beforeEach(() => (requireAuth as jest.Mock).mockResolvedValue({ id: 'u1' }));

    it('needs a session', async () => {
        (requireAuth as jest.Mock).mockResolvedValue(null);
        expect((await verifyPhone(post(body))).status).toBe(401);
    });

    it('limits by address and by number', async () => {
        refuse();
        expect((await verifyPhone(post(body))).status).toBe(429);
        limit.mockReset();
        refuseSecond();
        expect((await verifyPhone(post(body))).status).toBe(429);
        expect(consumeOtp).not.toHaveBeenCalled();
    });

    it.each([[{}], [{ phone: PHONE }], [{ phone: '12', code: '1' }]])('rejects %p', async (bad) => {
        expect((await verifyPhone(post(bad))).status).toBe(400);
    });

    it('rejects a number another account holds, and a wrong code', async () => {
        db.user.findFirst.mockResolvedValue({ id: 'u2' });
        expect((await verifyPhone(post(body))).status).toBe(409);
        db.user.findFirst.mockResolvedValue(null);
        (consumeOtp as jest.Mock).mockResolvedValue(false);
        expect((await verifyPhone(post(body))).status).toBe(400);
        expect(db.user.update).not.toHaveBeenCalled();
    });

    it('saves the verified number', async () => {
        db.user.findFirst.mockResolvedValue(null);
        (consumeOtp as jest.Mock).mockResolvedValue(true);
        expect((await verifyPhone(post(body))).status).toBe(200);
        expect(db.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { phone: PHONE, phoneVerified: true } });
    });

    it('answers 500 on an unreadable body', async () => {
        expect((await verifyPhone(post('{'))).status).toBe(500);
    });
});

describe('register', () => {
    const body = { fullName: 'Ali Karim', phone: PHONE, code: '111111', email: 'a@b.tj' };
    const created = { id: 'u1', email: 'a@b.tj', fullName: 'Ali Karim', role: 'CUSTOMER', phone: PHONE, locale: 'ru' };
    const duplicate = new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: '5' });
    beforeEach(() => {
        db.user.findUnique.mockResolvedValue(null);
        db.user.findFirst.mockResolvedValue(null);
        db.user.create.mockResolvedValue(created);
        (consumeOtp as jest.Mock).mockResolvedValue(true);
    });

    it('limits by address', async () => {
        refuse();
        expect((await register(post(body))).status).toBe(429);
    });

    it.each([
        [{}], [{ fullName: 'A', phone: PHONE }], [{ fullName: 'Ali', email: 'bad', phone: PHONE }],
        [{ fullName: 'Ali' }], [{ fullName: 'Ali', phone: '12' }], [{ ...body, password: '1' }],
        [{ ...body, code: undefined }],
    ])('rejects %p', async (bad) => {
        expect((await register(post(bad))).status).toBe(400);
        expect(db.user.create).not.toHaveBeenCalled();
    });

    it('limits code guesses per number', async () => {
        refuseSecond();
        expect((await register(post(body))).status).toBe(429);
    });

    it('creates the account even when the language and welcome mail fail', async () => {
        (persistRequestLocale as jest.Mock).mockRejectedValue(new Error('db'));
        (sendWelcomeEmail as jest.Mock).mockRejectedValue(new Error('mail'));
        expect((await register(post(body))).status).toBe(201);
        await settle();
        expect(sendWelcomeEmail).toHaveBeenCalledWith('a@b.tj', 'Ali Karim', 'CUSTOMER', 'ru');
    });

    it.each([
        [body, 'email'],
        [{ ...body, email: undefined }, 'телефона'],
    ])('reports a lost race on the unique index', async (input, word) => {
        db.user.create.mockRejectedValue(duplicate);
        const res = await register(post(input));
        expect(res.status).toBe(400);
        expect((await res.json()).error).toContain(word);
    });

    it('answers 500 for any other failure', async () => {
        db.user.create.mockRejectedValue(new Error('db'));
        expect((await register(post(body))).status).toBe(500);
    });
});

describe('password login', () => {
    const account = { id: 'u1', password: 'h', loginAttempts: null, lockedUntil: null, googleId: null, appleId: null };

    it('limits by address', async () => {
        refuse();
        expect((await login(post({}))).status).toBe(429);
    });

    it('accepts the legacy email field and counts a first wrong password', async () => {
        db.user.findUnique.mockResolvedValue(account);
        db.user.update.mockResolvedValue({});
        (bcrypt.compare as jest.Mock).mockResolvedValue(false);
        expect((await login(post({ email: 'A@b.tj', password: 'x' }))).status).toBe(401);
        expect(db.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { loginAttempts: 1, lockedUntil: null } });
    });

    it.each([[{ googleId: 'g' }, 'Google'], [{ appleId: 'a' }, 'Apple']])('names the provider of %p', async (ids, name) => {
        db.user.findUnique.mockResolvedValue({ ...account, password: null, ...ids });
        expect((await (await login(post({ identifier: 'a@b.tj', password: 'x' }))).json()).error).toContain(name);
    });

    it('locks the account on the fifth wrong password', async () => {
        db.user.findUnique.mockResolvedValue({ ...account, loginAttempts: 4 });
        db.user.update.mockResolvedValue({});
        (bcrypt.compare as jest.Mock).mockResolvedValue(false);
        expect((await (await login(post({ identifier: 'a@b.tj', password: 'x' }))).json()).error).toContain('15 минут');
        expect(db.user.update.mock.calls[0][0].data.lockedUntil).toBeInstanceOf(Date);
    });

    it('rejects a blank identifier and a locked account', async () => {
        expect((await login(post({ password: 'x' }))).status).toBe(400);
        db.user.findUnique.mockResolvedValue({ ...account, lockedUntil: new Date(Date.now() + 60000) });
        expect((await login(post({ identifier: 'a@b.tj', password: 'x' }))).status).toBe(429);
    });
});

describe('code login', () => {
    it('limits by address and rejects a malformed number', async () => {
        refuse();
        expect((await codeLogin(post({ phone: PHONE, code: '1' }))).status).toBe(429);
        allow();
        expect((await codeLogin(post({ phone: '12', code: '1' }))).status).toBe(400);
    });

    it('caps guesses per number', async () => {
        refuseSecond();
        expect((await codeLogin(post({ phone: PHONE, code: '1' }))).status).toBe(429);
        expect(consumeOtp).not.toHaveBeenCalled();
    });

    it('answers 500 on failure', async () => {
        (consumeOtp as jest.Mock).mockRejectedValue(new Error('db'));
        expect((await codeLogin(post({ phone: PHONE, code: '1' }))).status).toBe(500);
    });
});

describe('web password reset', () => {
    beforeEach(() => {
        db.user.findUnique.mockResolvedValue({ id: 'u1', email: 'a@b.tj', locale: 'ru' });
        db.passwordReset.updateMany.mockResolvedValue({});
        db.passwordReset.create.mockResolvedValue({});
    });
    const linkSent = () => (sendPasswordResetEmail as jest.Mock).mock.calls.at(-1)[1] as string;

    it('limits by address', async () => {
        refuse();
        expect((await forgotWeb(post({}))).status).toBe(429);
        expect((await resetWeb(post({}))).status).toBe(429);
    });

    it.each<[Record<string, string>, string]>([
        [{ NEXT_PUBLIC_APP_URL: 'https://app.test/' }, 'https://app.test/reset-password'],
        [{ NEXT_PUBLIC_APP_URL: '' }, 'https://self.test/reset-password'],
    ])('builds the link from %p', async (env, prefix) => {
        Object.assign(process.env, env);
        await forgotWeb(post({ email: 'a@b.tj' }));
        expect(linkSent().startsWith(prefix)).toBe(true);
    });

    it.each<[string, Record<string, string>, string]>([
        ['not-a-url', { VERCEL_URL: 'x.vercel.app' }, 'https://x.vercel.app/'],
        ['file:///x', { VERCEL_URL: '' }, 'http://localhost:3000/'],
    ])('falls back when the request address is %s', async (url, env, prefix) => {
        Object.assign(process.env, { NEXT_PUBLIC_APP_URL: '', ...env });
        const request = { url, headers: new Headers(), json: async () => ({ email: 'a@b.tj' }) } as unknown as Request;
        await forgotWeb(request);
        expect(linkSent().startsWith(prefix)).toBe(true);
    });

    it('notes an unsent mail in development only', async () => {
        Object.assign(process.env, { NODE_ENV: 'development' });
        (sendPasswordResetEmail as jest.Mock).mockResolvedValueOnce(false);
        expect((await forgotWeb(post({ email: 'a@b.tj' }))).status).toBe(200);
        expect(console.log).toHaveBeenCalled();
    });

    it('answers 500 when saving the new password fails', async () => {
        db.passwordReset.findFirst.mockRejectedValue(new Error('db'));
        expect((await resetWeb(post({ token: 't', password: 'Secret123!' }))).status).toBe(500);
    });

    it('says whether a reset link is still good', async () => {
        const check = (query: string) => checkReset(new Request(`https://self.test/api/auth/reset-password${query}`));
        expect((await check('')).status).toBe(400);
        db.passwordReset.findFirst.mockResolvedValue({ id: 'r' });
        await expect((await check('?token=t')).json()).resolves.toEqual({ valid: true });
        db.passwordReset.findFirst.mockRejectedValue(new Error('db'));
        expect((await check('?token=t')).status).toBe(500);
    });
});

describe('code password reset', () => {
    const user = { id: 'u1', email: 'a@b.tj', phone: null, locale: 'ru' };

    it('limits by address', async () => {
        refuse();
        expect((await forgotMobile(post({}))).status).toBe(429);
        expect((await resetMobile(post({}))).status).toBe(429);
    });

    it('needs an identifier', async () => {
        expect((await forgotMobile(post({}))).status).toBe(400);
        expect((await resetMobile(post({}))).status).toBe(400);
    });

    it('limits SMS per number, except for the test number', async () => {
        (findPhoneResetAccount as jest.Mock).mockResolvedValue({ id: 'u1' });
        refuseSecond();
        expect((await forgotMobile(post({ identifier: PHONE }))).status).toBe(429);
        (isDesignatedTestPhone as jest.Mock).mockReturnValue(true);
        allow();
        limit.mockClear();
        expect((await forgotMobile(post({ identifier: PHONE }))).status).toBe(200);
        expect(limit).toHaveBeenCalledTimes(1);
        expect(issueOtp).toHaveBeenCalledWith(PHONE, 'RESET_PASSWORD');
    });

    it('limits the SMS sent for a placeholder address', async () => {
        (isDesignatedTestPhone as jest.Mock).mockReturnValue(false);
        db.user.findUnique.mockResolvedValue({ ...user, email: 'phone_1@phone.dastiyor.local', phone: PHONE });
        refuseSecond();
        expect((await forgotMobile(post({ email: 'phone_1@phone.dastiyor.local' }))).status).toBe(429);
    });

    it('stays silent about an unknown email and mails a known one', async () => {
        db.user.findUnique.mockResolvedValue(null);
        expect((await forgotMobile(post({ email: 'no@b.tj' }))).status).toBe(200);
        expect(sendPasswordResetCodeEmail).not.toHaveBeenCalled();
        db.user.findUnique.mockResolvedValue(user);
        await forgotMobile(post({ email: 'a@b.tj' }));
        expect(sendPasswordResetCodeEmail).toHaveBeenCalledWith('a@b.tj', expect.stringMatching(/^\d{6}$/), 'ru');
        db.user.findUnique.mockRejectedValue(new Error('db'));
        expect((await forgotMobile(post({ email: 'a@b.tj' }))).status).toBe(500);
    });

    const emailed = { email: 'a@b.tj', code: '111111', password: 'Secret123!' };

    it('rejects a weak password and too many attempts', async () => {
        expect((await resetMobile(post({ ...emailed, password: '1' }))).status).toBe(400);
        refuseSecond();
        expect((await resetMobile(post(emailed))).status).toBe(429);
    });

    it('rejects an unknown account and wrong codes', async () => {
        db.user.findUnique.mockResolvedValue(null);
        expect((await resetMobile(post(emailed))).status).toBe(400);
        db.user.findUnique.mockResolvedValue(user);
        db.passwordReset.findFirst.mockResolvedValue(null);
        expect((await resetMobile(post(emailed))).status).toBe(400);
        (findPhoneResetAccount as jest.Mock).mockResolvedValue(user);
        (consumeOtp as jest.Mock).mockResolvedValue(false);
        expect((await resetMobile(post({ ...emailed, identifier: PHONE }))).status).toBe(400);
    });

    it('spends the emailed code, and answers 500 when saving fails', async () => {
        db.user.findUnique.mockResolvedValue(user);
        db.passwordReset.findFirst.mockResolvedValue({ id: 'r1' });
        (prismaMock.$transaction as unknown as jest.Mock).mockResolvedValue([]);
        expect((await resetMobile(post(emailed))).status).toBe(200);
        expect(db.passwordReset.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { used: true } });
        (prismaMock.$transaction as unknown as jest.Mock).mockRejectedValue(new Error('db'));
        expect((await resetMobile(post(emailed))).status).toBe(500);
    });
});

describe('sending and checking codes', () => {
    it('verify-check answers 500 on failure', async () => {
        (consumeOtp as jest.Mock).mockRejectedValue(new Error('db'));
        expect((await verifyCheck(post({ phone: PHONE, code: '1' }))).status).toBe(500);
    });

    it('verify-check limits by address', async () => {
        refuse();
        expect((await verifyCheck(post({ phone: PHONE, code: '1' }))).status).toBe(429);
        expect(consumeOtp).not.toHaveBeenCalled();
    });

    it.each([[{}], [{ phone: PHONE, type: 'OTHER' }], [{ phone: '12' }]])('verify-send rejects %p', async (bad) => {
        expect((await verifySend(post(bad))).status).toBe(400);
        expect(issueOtp).not.toHaveBeenCalled();
    });

    it('verify-send limits by address and number', async () => {
        refuse();
        expect((await verifySend(post({ phone: PHONE }))).status).toBe(429);
        limit.mockReset();
        refuseSecond();
        expect((await verifySend(post({ phone: PHONE }))).status).toBe(429);
    });

    it('verify-send reports an unsent SMS and a failure', async () => {
        (issueOtp as jest.Mock).mockResolvedValue(false);
        expect((await verifySend(post({ phone: PHONE }))).status).toBe(500);
        (issueOtp as jest.Mock).mockRejectedValue(new Error('x'));
        expect((await verifySend(post({ phone: PHONE }))).status).toBe(500);
    });
});
