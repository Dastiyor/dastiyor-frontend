import * as Sentry from '@sentry/nextjs';

type RequestContext = { waitUntil?: (task: Promise<unknown>) => void };

/**
 * Vercel suspends a function once it has answered, so a report still being sent
 * arrives late or never. This asks Vercel to wait for it. Sentry does that only
 * for errors it catches itself, not for the ones routes log with console.error.
 */
export const flushOnVercel = {
    name: 'FlushOnVercel',
    processEvent<T>(event: T): T {
        const holder = (globalThis as Record<symbol, unknown>)[Symbol.for('@vercel/request-context')] as
            | { get?: () => RequestContext | undefined }
            | undefined;
        holder?.get?.()?.waitUntil?.(Promise.resolve(Sentry.flush(2000)));
        return event;
    },
};
