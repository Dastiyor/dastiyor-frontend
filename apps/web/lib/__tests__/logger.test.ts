/** @jest-environment node */
export {}; // a module, so its names stay its own
const captureException = jest.fn();
jest.mock('@sentry/nextjs', () => ({ captureException }));

type Mod = typeof import('@/lib/logger');
const ENV = { ...process.env };
function load(env: Record<string, string>): Mod['logger'] {
    process.env = { ...ENV, SENTRY_DSN: '', ...env };
    let mod!: Mod;
    jest.isolateModules(() => { mod = require('@/lib/logger'); });
    return mod.logger;
}
let log: jest.SpyInstance;
let err: jest.SpyInstance;

beforeEach(() => {
    jest.restoreAllMocks();
    captureException.mockClear();
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
    err = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterAll(() => { process.env = ENV; });

it('prints every level in development', () => {
    const logger = load({ NODE_ENV: 'development' });
    logger.info('i');
    logger.warn('w', { a: 1 });
    logger.error('e');
    logger.debug('d');
    expect(log).toHaveBeenCalledTimes(4);
    expect(captureException).not.toHaveBeenCalled();
});

it('emits only warnings and errors as JSON in production', () => {
    const logger = load({ NODE_ENV: 'production' });
    logger.info('i');
    logger.debug('d');
    logger.warn('w');
    logger.error('e', { a: 1 });
    expect(log).not.toHaveBeenCalled();
    expect(err.mock.calls.map((c) => JSON.parse(c[0]).message)).toEqual(['w', 'e']);
});

it('sends warnings and errors to Sentry when configured', () => {
    const logger = load({ NODE_ENV: 'production', SENTRY_DSN: 'dsn' });
    const cause = new Error('cause');
    logger.info('i');
    logger.error('e', cause);
    logger.warn('w', { a: 1 });
    expect(captureException).toHaveBeenNthCalledWith(1, cause, { level: 'error', extra: { message: 'e', data: undefined } });
    expect(captureException.mock.calls[1][1]).toEqual({ level: 'warning', extra: { message: 'w', data: { a: 1 } } });
    expect(captureException).toHaveBeenCalledTimes(2);
});
