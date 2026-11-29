import { renderHook, act, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { usePushNotifications } from '@/lib/usePushNotifications';
import { useHydrated } from '@/lib/useHydrated';

// The browser build of react-dom/server needs MessageChannel, which jsdom lacks.
const { renderToString } = require('react-dom/server.node') as typeof import('react-dom/server');

it('is not hydrated in server HTML, and is in the browser', () => {
    const Probe = () => createElement('i', null, String(useHydrated()));
    expect(renderToString(createElement(Probe))).toContain('false');
    expect(renderHook(() => useHydrated()).result.current).toBe(true);
});

describe('web push', () => {
    const subscription = { endpoint: 'https://push/1', unsubscribe: jest.fn(), toJSON: () => ({ endpoint: 'https://push/1', keys: { auth: 'a' } }) };
    let pushManager: { getSubscription: jest.Mock; subscribe: jest.Mock };
    const answer = (ok: boolean, body: unknown = {}) => ({ ok, json: async () => body });

    function browser(existing: unknown = null) {
        pushManager = { getSubscription: jest.fn().mockResolvedValue(existing), subscribe: jest.fn().mockResolvedValue(subscription) };
        const registration = { pushManager };
        Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: jest.fn().mockResolvedValue(registration), ready: Promise.resolve(registration) } });
        Object.defineProperty(window, 'PushManager', { configurable: true, value: function PushManager() {} });
    }
    afterEach(() => {
        delete (navigator as unknown as Record<string, unknown>).serviceWorker;
        delete (window as unknown as Record<string, unknown>).PushManager;
    });

    it('does nothing in a browser without it', async () => {
        const { result } = renderHook(() => usePushNotifications());
        expect(result.current.isSupported).toBe(false);
        await act(async () => { await expect(result.current.subscribe()).resolves.toBe(false); });
    });

    it('shows an existing subscription, and survives a worker that will not register', async () => {
        browser(subscription);
        const { result } = renderHook(() => usePushNotifications());
        await waitFor(() => expect(result.current.isSubscribed).toBe(true));
        browser();
        (navigator.serviceWorker.register as jest.Mock).mockRejectedValue(new Error('blocked'));
        expect(renderHook(() => usePushNotifications()).result.current.isSubscribed).toBe(false);
    });

    it.each<[string, [boolean, boolean], boolean]>([
        ['saved', [true, true], true], ['no key on the server', [false, true], false], ['not saved', [true, false], false],
    ])('subscribing: %s', async (_n, [keyOk, saveOk], expected) => {
        browser();
        global.fetch = jest.fn().mockResolvedValueOnce(answer(keyOk, { publicKey: 'aGVsbG8' })).mockResolvedValueOnce(answer(saveOk)) as never;
        const { result } = renderHook(() => usePushNotifications());
        await waitFor(() => expect(result.current.isSupported).toBe(true));
        await act(async () => { await expect(result.current.subscribe()).resolves.toBe(expected); });
        expect(result.current.isSubscribed).toBe(expected);
        expect(result.current.isLoading).toBe(false);
    });

    it('answers false when the person refuses', async () => {
        browser();
        global.fetch = jest.fn().mockResolvedValue(answer(true, { publicKey: 'aGVsbG8' })) as never;
        pushManager.subscribe.mockRejectedValue(new Error('denied'));
        const { result } = renderHook(() => usePushNotifications());
        await waitFor(() => expect(result.current.isSupported).toBe(true));
        await act(async () => { await expect(result.current.subscribe()).resolves.toBe(false); });
    });

    it.each([[subscription, 1], [null, 0]])('unsubscribes %#', async (existing, calls) => {
        browser(existing);
        global.fetch = jest.fn().mockResolvedValue(answer(true)) as never;
        const { result } = renderHook(() => usePushNotifications());
        await act(async () => { await expect(result.current.unsubscribe()).resolves.toBe(true); });
        expect(global.fetch).toHaveBeenCalledTimes(calls);
    });

    it('answers false when unsubscribing fails', async () => {
        browser();
        const { result } = renderHook(() => usePushNotifications());
        pushManager.getSubscription.mockRejectedValue(new Error('x'));
        await act(async () => { await expect(result.current.unsubscribe()).resolves.toBe(false); });
    });
});
