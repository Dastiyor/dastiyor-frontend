import { flushOnVercel } from '../sentry-flush';

const flush = jest.fn(() => Promise.resolve(true));
jest.mock('@sentry/nextjs', () => ({ flush: () => flush() }));

const KEY = Symbol.for('@vercel/request-context');
const globals = globalThis as Record<symbol, unknown>;

afterEach(() => {
    delete globals[KEY];
    flush.mockClear();
});

it('asks Vercel to wait until the report is sent', () => {
    const waitUntil = jest.fn();
    globals[KEY] = { get: () => ({ waitUntil }) };
    const event = { message: 'x' };

    expect(flushOnVercel.processEvent(event)).toBe(event);
    expect(flush).toHaveBeenCalled();
    expect(waitUntil).toHaveBeenCalledWith(expect.any(Promise));
});

it.each([
    ['outside Vercel', undefined],
    ['with no request context', {}],
    ['outside a request', { get: () => undefined }],
    ['without waitUntil', { get: () => ({}) }],
])('does nothing %s', (_name, holder) => {
    globals[KEY] = holder;
    expect(flushOnVercel.processEvent('event')).toBe('event');
    expect(flush).not.toHaveBeenCalled();
});
