/** @jest-environment node */
import { POST } from '../route';
import { GET } from '../mine/route';
import { PATCH, DELETE } from '../[id]/route';
import { requireAuth } from '@/lib/require-auth';
import { createService, deleteService, listMyServices, updateService } from '@/lib/services';
import { checkRateLimit } from '@/lib/rate-limit';
import { logAction } from '@/lib/audit';

jest.mock('@/lib/require-auth', () => ({ requireAuth: jest.fn() }));
jest.mock('@/lib/services', () => ({ createService: jest.fn(), deleteService: jest.fn(), listMyServices: jest.fn(), updateService: jest.fn() }));
jest.mock('@/lib/rate-limit', () => ({
    checkRateLimit: jest.fn(),
    getClientIP: jest.fn(() => '1.1.1.1'),
    rateLimitExceededResponse: jest.fn(() => new Response(null, { status: 429 })),
}));

const req = (body: string = '{}') => new Request('http://test/api/services', { method: 'POST', body });
const params = { params: Promise.resolve({ id: 's1' }) };
const calls = {
    create: () => POST(req()),
    mine: () => GET(new Request('http://test/api/services/mine')),
    update: () => PATCH(req(), params),
    remove: () => DELETE(req(), params),
};
const libs = { create: createService, mine: listMyServices, update: updateService, remove: deleteService };
const ok = {
    create: { ok: true, service: { id: 's1' } },
    mine: { ok: true, services: [], used: 0, max: 5 },
    update: { ok: true, service: { id: 's1' } },
    remove: { ok: true },
};

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    (requireAuth as jest.Mock).mockResolvedValue({ id: 'u1' });
    (checkRateLimit as jest.Mock).mockResolvedValue({ allowed: true, resetIn: 0 });
});

describe.each(Object.keys(calls) as (keyof typeof calls)[])('service route: %s', (name) => {
    it('needs a session', async () => {
        (requireAuth as jest.Mock).mockResolvedValue(null);
        expect((await calls[name]()).status).toBe(401);
        expect(libs[name]).not.toHaveBeenCalled();
    });

    it('passes a success on', async () => {
        (libs[name] as jest.Mock).mockResolvedValue(ok[name]);
        expect((await calls[name]()).status).toBe(name === 'create' ? 201 : 200);
    });

    it('passes a refusal on', async () => {
        (libs[name] as jest.Mock).mockResolvedValue({ ok: false, status: 403, error: 'нет' });
        const res = await calls[name]();
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ error: 'нет' });
        expect(logAction).not.toHaveBeenCalled();
    });

    it('answers 500 when something breaks', async () => {
        (libs[name] as jest.Mock).mockRejectedValue(new Error('down'));
        expect((await calls[name]()).status).toBe(500);
    });
});

it.each(['create', 'update'] as const)('%s is rate limited', async (name) => {
    (checkRateLimit as jest.Mock).mockResolvedValue({ allowed: false, resetIn: 1000 });
    expect((await calls[name]()).status).toBe(429);
});

it.each([['create', () => POST(req('nope'))], ['update', () => PATCH(req('nope'), params)]] as const)(
    '%s treats a body that is not JSON as empty', async (name, call) => {
        (libs[name] as jest.Mock).mockResolvedValue({ ok: false, status: 400, error: 'x' });
        await call();
        expect((libs[name] as jest.Mock).mock.calls[0].at(-1)).toBeNull();
    });
