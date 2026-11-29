/** @jest-environment node */
/** Edge paths of the server helpers, and the limits they publish. */
import { prismaMock } from '../../__tests__/mocks/prisma';
import * as payments from '@/lib/payments';
import { createSmartPayOrder, getSmartPayOrderStatus, generateOrderId, verifyWebhookSignature } from '@/lib/payments/smartpay';
import { getStoreEntitlement, syncStoreSubscription } from '@/lib/payments/revenuecat';
import { PLAN_IDS } from '@/lib/plans';
import { parseProject, MAX_PROJECT_IMAGES } from '@/lib/portfolio';
import { VIEW_WINDOW_HOURS, classifyAppParams, recordProfileView, trackProfilePageView } from '@/lib/profile-views';
import { startPromotion, PIN_SLOTS } from '@/lib/promotions';
import { SECTION_PLANS, getProviderAnalytics } from '@/lib/provider-analytics';
import { periodStart } from '@/lib/response-allowance';
import { RECOMMENDED_LIMIT } from '@/lib/recommended-providers';
import { requireAuth } from '@/lib/require-auth';
import { switchRole } from '@/lib/role-switch';
import { signedInResponse } from '@/lib/signed-in-response';
import { MAX_ALERT_AGE_MS, DRAIN_BATCH } from '@/lib/task-alerts';
import { getTaskFeed } from '@/lib/task-feed';
import { TASK_BUDGET_MAX } from '@/lib/task-rules';
import { RESEND_COOLDOWN_SECONDS } from '@/lib/useResendCooldown';
import {
    MAX_MONEY_TJS, PASSWORD_MIN, PASSWORD_MAX, URGENCY_VALUES, validatePassword, validateTaskInput,
    validateResponseInput, isValidFileSize,
} from '@/lib/validation';
import { finishLogin } from '@/lib/dashboard-redirect';
import { verifyJWTWithVersion } from '@/lib/auth';
import { persistRequestLocale } from '@/lib/persist-locale';
import { sendTaskCancelledNotification } from '@/lib/notifications/email';
import { headers, cookies } from 'next/headers';

jest.mock('@/lib/auth', () => ({
    ...jest.requireActual('@/lib/auth'),
    verifyJWTWithVersion: jest.fn(),
    signJWT: jest.fn(async () => 'jwt'),
}));
jest.mock('@/lib/persist-locale', () => ({ persistRequestLocale: jest.fn() }));
jest.mock('@/lib/notifications/email', () => ({ sendTaskCancelledNotification: jest.fn() }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn(), AnalyticsEvent: { LoginCompleted: 'login_completed' } }));
jest.mock('next/headers', () => ({ headers: jest.fn(), cookies: jest.fn() }));

const ENV = { ...process.env };
const db = prismaMock as unknown as Record<string, Record<string, jest.Mock>>;
const transaction = prismaMock.$transaction as unknown as jest.Mock;
const realFetch = global.fetch;
const answer = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response;
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
    process.env = { ...ENV };
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { global.fetch = realFetch; jest.useRealTimers(); });
afterAll(() => { process.env = ENV; });

it('publishes its limits', () => {
    expect([PLAN_IDS, MAX_PROJECT_IMAGES, VIEW_WINDOW_HOURS, PIN_SLOTS, RECOMMENDED_LIMIT]).toEqual([['pro', 'pro_plus', 'business'], 8, 6, 3, 6]);
    expect([MAX_ALERT_AGE_MS, DRAIN_BATCH, TASK_BUDGET_MAX, MAX_MONEY_TJS, RESEND_COOLDOWN_SECONDS]).toEqual([7200000, 500, 10000000, 10000000, 60]);
    expect([PASSWORD_MIN, PASSWORD_MAX, URGENCY_VALUES]).toEqual([8, 70, ['low', 'normal', 'urgent']]);
    expect(SECTION_PLANS.advanced).toEqual(['business']);
});

it('offers the SmartPay functions and plans from one place', () => {
    expect([payments.isValidPlan('pro'), payments.normalizePlan('basic'), Object.keys(payments.PLANS)]).toEqual([true, 'pro', ['pro', 'pro_plus', 'business']]);
    for (const name of ['createSmartPayOrder', 'verifyWebhookSignature', 'getSmartPayOrderStatus', 'generateOrderId', 'isSmartPayConfigured'] as const) {
        expect(typeof payments[name]).toBe('function');
    }
});

describe('SmartPay', () => {
    beforeEach(() => { process.env.SMARTPAY_API_KEY = 'k'; });
    const order = { orderId: 'o', amount: 10, description: 'd', returnUrl: 'https://x' };

    it('makes distinct order ids', () => {
        expect(generateOrderId()).toMatch(/^DST-[A-Z0-9]+-[A-F0-9]{8}$/);
        expect(generateOrderId()).not.toBe(generateOrderId());
    });

    it('sends only the payer details it has, and reports a refusal without a reason', async () => {
        global.fetch = jest.fn().mockResolvedValue(answer({ result: 500 }));
        await expect(createSmartPayOrder({ ...order, customerPhone: '+992 905 55-01-01', customerName: 'Ali' } as never)).resolves.toMatchObject({ success: false, error: 'SmartPay error' });
        const sent = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
        expect(sent).toMatchObject({ customer_phone: '905550101', name: 'Ali' });
        await createSmartPayOrder(order as never);
        expect(JSON.parse((global.fetch as jest.Mock).mock.calls[1][1].body).name).toBeUndefined();
    });

    it('knows no status when the request is refused', async () => {
        global.fetch = jest.fn().mockResolvedValue(answer({}, false));
        await expect(getSmartPayOrderStatus('o')).resolves.toBeNull();
    });

    it('gives up on a gateway that does not answer', async () => {
        jest.useFakeTimers();
        global.fetch = jest.fn((_url, init) => new Promise((_resolve, reject) => {
            (init as RequestInit).signal!.addEventListener('abort', () => reject(new Error('aborted')));
        })) as unknown as typeof fetch;
        const pending = getSmartPayOrderStatus('o');
        await jest.advanceTimersByTimeAsync(10_000);
        await expect(pending).resolves.toBeNull();
    });

    it('rejects a callback with no date or signature', () => {
        process.env.SMARTPAY_WEBHOOK_SECRET = 's';
        expect(verifyWebhookSignature({ amount: 1 } as never)).toBe(false);
    });
});

describe('store subscriptions', () => {
    it('reads an account without entitlements as none', async () => {
        process.env.REVENUECAT_SECRET_KEY = 'k';
        global.fetch = jest.fn().mockResolvedValue(answer({}));
        await expect(getStoreEntitlement('u')).resolves.toBeNull();
    });

    it('starts a lapsed plan again from today', async () => {
        process.env.REVENUECAT_SECRET_KEY = 'k';
        const until = new Date(Date.now() + 86400000).toISOString();
        global.fetch = jest.fn().mockResolvedValue(answer({ subscriber: { entitlements: { pro: { expires_date: until } } } }));
        db.subscription.findUnique.mockResolvedValue({ isActive: false, endDate: new Date(0), source: 'store' });
        await syncStoreSubscription('u');
        expect(db.subscription.update.mock.calls.at(-1)![0].data.startDate).toBeInstanceOf(Date);
    });

    it('keeps the start date of a plan that is still running', async () => {
        process.env.REVENUECAT_SECRET_KEY = 'k';
        const until = new Date(Date.now() + 86400000).toISOString();
        global.fetch = jest.fn().mockResolvedValue(answer({ subscriber: { entitlements: { pro: { expires_date: until } } } }));
        db.subscription.findUnique.mockResolvedValue({ isActive: true, endDate: new Date(Date.now() + 3600000), source: 'store' });
        await syncStoreSubscription('u');
        expect(db.subscription.update.mock.calls.at(-1)![0].data.startDate).toBeUndefined();
    });
});

describe('portfolio input', () => {
    it.each([null, { title: 5 }])('needs a title (%p)', (body) => {
        expect(parseProject(body)).toHaveProperty('error');
    });

    it('needs pictures as a list', () => {
        expect(parseProject({ title: 'T', images: 'https://dastiyor.com/a.png' })).toEqual({ error: 'Некорректная ссылка на фото' });
    });
});

describe('profile views', () => {
    it('reads an app view of a task that names none', () => {
        expect(classifyAppParams(new URLSearchParams('src=task'))).toMatchObject({ source: 'TASK', taskId: null });
    });

    it('works without a signing secret', async () => {
        delete process.env.JWT_SECRET;
        db.profileView.createMany.mockResolvedValue({ count: 1 });
        await expect(recordProfileView({ providerId: 'p', viewerId: null, visitor: 'v', platform: 'WEB', source: 'DIRECT', taskId: null, category: null, city: null })).resolves.toBe(true);
    });

    it('logs a view it cannot read from the page request', async () => {
        (headers as jest.Mock).mockResolvedValue(new Headers({ 'user-agent': 'Mozilla/5.0' }));
        (cookies as jest.Mock).mockResolvedValue({ get: () => undefined });
        await trackProfilePageView('p');
        expect(cookies).toHaveBeenCalled();
    });
});

it('refuses a pin when all slots are taken and no end time is known', async () => {
    transaction.mockImplementation(async (run: (tx: unknown) => unknown) => run(prismaMock));
    db.subscription.findUnique.mockResolvedValue({ plan: 'business', isActive: true, startDate: new Date(Date.now() - 1000), endDate: new Date(Date.now() + 86400000) });
    db.user.findUnique.mockResolvedValue({ id: 'u', role: 'PROVIDER', categories: ['Ремонт'] });
    db.profilePromotion.count.mockResolvedValue(0);
    db.profilePromotion.findFirst.mockResolvedValue(null);
    db.profilePromotion.findMany.mockResolvedValue([]);
    db.profilePromotion.groupBy.mockResolvedValue([{ category: 'Ремонт', _count: { _all: 3 }, _min: { endsAt: null } }]);
    const result = await startPromotion('u', 'Ремонт');
    expect(result).toMatchObject({ ok: false });
});

it('uses the present for analytics and allowance periods by default', async () => {
    db.profileView.findFirst.mockResolvedValue(null);
    await expect(getProviderAnalytics({ id: 'u', categories: [] }, null)).resolves.toMatchObject({ plan: 'free' });
    expect(periodStart(null)).toBeInstanceOf(Date);
});

it('checks a bearer token against the account', async () => {
    (verifyJWTWithVersion as jest.Mock).mockResolvedValue({ id: 'u' });
    await expect(requireAuth(new Request('https://x', { headers: { authorization: 'Bearer t' } }))).resolves.toEqual({ id: 'u' });
    expect(verifyJWTWithVersion).toHaveBeenCalledWith('t');
});

it('switches role even when the cancellation mail fails', async () => {
    transaction.mockImplementation(async (run: (tx: unknown) => unknown) => run(prismaMock));
    db.user.findUnique.mockResolvedValue({ id: 'u', role: 'CUSTOMER', tokenVersion: 0 });
    db.task.findMany.mockResolvedValue([{ id: 't', title: 'Job', status: 'OPEN', responses: [{ userId: 'p', user: { email: 'p@b.tj', locale: 'ru' } }] }]);
    db.task.count.mockResolvedValue(0);
    db.task.updateMany.mockResolvedValue({ count: 1 });
    db.user.updateMany.mockResolvedValue({ count: 1 });
    db.user.update.mockResolvedValue({ id: 'u', role: 'PROVIDER' });
    (sendTaskCancelledNotification as jest.Mock).mockRejectedValue(new Error('mail'));
    await expect(switchRole('u', 'PROVIDER')).resolves.toMatchObject({ ok: true });
    await settle();
    expect(sendTaskCancelledNotification).toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
});

it('signs in even when the language cannot be saved', async () => {
    (persistRequestLocale as jest.Mock).mockRejectedValue(new Error('db'));
    db.user.update.mockResolvedValue({});
    const res = await signedInResponse(new Request('https://x'), { id: 'u', email: 'a@b.tj', role: 'CUSTOMER', tokenVersion: 0, fullName: 'A', phone: null, locale: null } as never, 'sms');
    expect(res.status).toBe(200);
});

describe('task feed filters', () => {
    const run = async (query: string) => {
        db.task.findMany.mockResolvedValue([]);
        db.task.count.mockResolvedValue(0);
        await getTaskFeed(new URLSearchParams(query));
        return db.task.findMany.mock.calls[0][0];
    };

    it('applies every filter together', async () => {
        const { where } = await run('featured=true&category=Ремонт&city=Душанбе&urgency=urgent,low&query=tap&minBudget=-5&maxBudget=90&page=x&limit=x');
        expect(where).toMatchObject({ featured: true, category: 'Ремонт', urgency: { in: ['urgent', 'low'] } });
        expect(where.AND.at(-1).OR[1].budgetAmountNum).toEqual({ gte: 0, lte: 90 });
    });

    it.each(['minBudget=5', 'maxBudget=5', 'urgency=,'])('applies %s alone', async (query) => {
        const { where } = await run(query);
        expect(where.urgency).toBeUndefined();
    });

    it.each(['budget-high', 'budget-low'])('sorts by %s', async (sort) => {
        const { orderBy } = await run(`sort=${sort}`);
        expect(JSON.stringify(orderBy)).toContain(sort === 'budget-high' ? '"desc","nulls"' : '"asc","nulls"');
    });
});

describe('input rules', () => {
    it('reject what is too long, too large or missing', () => {
        expect(validatePassword(undefined as never).valid).toBe(false);
        const task = validateTaskInput({ title: 'a'.repeat(201), category: 'x', city: 'y', budgetType: 'fixed', budgetAmount: '20000000' });
        expect(task.errors).toEqual(expect.arrayContaining(['Заголовок не должен превышать 200 символов', 'Бюджет не может превышать 10,000,000']));
        expect(validateResponseInput({ message: 'long enough message' }).errors).toContain('Укажите цену');
        expect([isValidFileSize(5 * 1024 * 1024), isValidFileSize(5 * 1024 * 1024 + 1)]).toEqual([true, false]);
    });
});

describe('after signing in', () => {
    it.each<[string | undefined, string, string]>([
        ['PROVIDER', '', '/provider'], ['CUSTOMER', '', '/customer'], [undefined, '', '/'], ['PROVIDER', '/tasks', '/tasks'],
    ])('a %p with return "%s" goes to %s', (role, redirect, target) => {
        const location = { href: '' };
        Object.defineProperty(global, 'window', { value: { location }, configurable: true });
        finishLogin('sms', role, redirect);
        expect(location.href).toBe(target);
    });
});
