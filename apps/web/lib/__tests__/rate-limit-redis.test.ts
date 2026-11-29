/** @jest-environment node */
export {}; // a module, so its names stay its own
const limit = jest.fn();
const Ratelimit = Object.assign(jest.fn().mockImplementation(() => ({ limit })), { slidingWindow: jest.fn() });
const Redis = jest.fn();
jest.mock('@upstash/ratelimit', () => ({ Ratelimit }));
jest.mock('@upstash/redis', () => ({ Redis }));

const ENV = { ...process.env };
afterAll(() => { process.env = ENV; });

function load(env: Record<string, string>): typeof import('@/lib/rate-limit') {
    process.env = { ...ENV, ...env };
    let mod!: typeof import('@/lib/rate-limit');
    jest.isolateModules(() => { mod = require('@/lib/rate-limit'); });
    return mod;
}

it.each<Record<string, string>>([
    { UPSTASH_REDIS_REST_URL: 'https://r', UPSTASH_REDIS_REST_TOKEN: 't' },
    { KV_REST_API_URL: 'https://r', KV_REST_API_TOKEN: 't' },
])('counts in Redis with one limiter per kind (%p)', async (env) => {
    Ratelimit.mockClear();
    limit.mockResolvedValue({ success: false, remaining: 0, reset: Date.now() - 1 });
    const { checkRateLimit } = load(env);
    await expect(checkRateLimit('ip')).resolves.toEqual({ allowed: false, remaining: 0, resetIn: 0 });
    await checkRateLimit('other');
    expect(Ratelimit).toHaveBeenCalledTimes(1);
    expect(Redis).toHaveBeenCalledWith({ url: 'https://r', token: 't' });
});

it('forgets expired counters in memory', async () => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const { checkRateLimit } = load({ UPSTASH_REDIS_REST_URL: '', KV_REST_API_URL: '' });
    const first = await checkRateLimit('a', 'sms');
    await jest.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    await expect(checkRateLimit('b', 'sms')).resolves.toMatchObject({ allowed: true });
    await expect(checkRateLimit('a', 'sms')).resolves.toMatchObject({ remaining: first.remaining });
    jest.useRealTimers();
});
