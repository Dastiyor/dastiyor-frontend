import type { ErrorEvent } from '@sentry/nextjs';

/**
 * Shared by the browser, server and edge Sentry set-ups. Error reports carry no
 * personal data: no user, cookies, headers, bodies or query strings, and phone
 * numbers, emails and session tokens are cut out of any text that is left.
 */

const FILTERED = '[Filtered]';
const SENSITIVE_KEY = /password|token|secret|cookie|authorization|phone|email|^name$|fullname|^content$|^text$/i;

const URL_QUERY = /((?:https?:\/\/|(?<![\w/])\/)[^\s?#"']*)[?#][^\s"')]*/g;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const JWT = /eyJ[\w-]+\.[\w-]+\.[\w-]+/g;
// +992 90 123 45 67 in any spacing, or a bare 9-digit local / 12-digit full number
const PHONE = /\+\d[\d ()-]{7,}\d|(?<![\w.-])(?:992)?\d{9}(?![\w.-])/g;

/** A Prisma error message quotes the whole query, with whatever people typed. */
function shortenPrisma(text: string): string {
    if (!/Invalid `[^`]*` invocation/.test(text)) return text;
    const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
    return `${lines[0]} … ${lines[lines.length - 1]}`;
}

export function redactText(text: string): string {
    return shortenPrisma(text)
        .replace(URL_QUERY, '$1')
        .replace(JWT, FILTERED)
        .replace(EMAIL, FILTERED)
        .replace(PHONE, FILTERED);
}

function redact(value: unknown): unknown {
    if (typeof value === 'string') return redactText(value);
    if (Array.isArray(value)) return value.map(redact);
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [
            key,
            SENSITIVE_KEY.test(key) || (key === 'code' && /^\d{4,8}$/.test(String(item))) ? FILTERED : redact(item),
        ])
    );
}

export function scrubEvent(event: ErrorEvent): ErrorEvent | null {
    // lib/logger prints a JSON line and also reports the error itself; keep one.
    if (event.logger === 'console' && event.message?.startsWith('{"level":')) return null;

    delete event.user;
    if (event.request) {
        const { method, url } = event.request;
        event.request = { method, url: url?.split(/[?#]/)[0] };
    }
    if (event.message) event.message = redactText(event.message);
    for (const exception of event.exception?.values ?? []) {
        if (exception.value) exception.value = redactText(exception.value);
    }
    if (event.extra) event.extra = redact(event.extra) as ErrorEvent['extra'];
    if (event.breadcrumbs) {
        event.breadcrumbs = event.breadcrumbs.map(breadcrumb => {
            // Console breadcrumbs repeat the raw arguments next to the message.
            const { arguments: _raw, ...data } = breadcrumb.data ?? {};
            return {
                ...breadcrumb,
                ...(breadcrumb.message && { message: redactText(breadcrumb.message) }),
                ...(breadcrumb.data && { data: redact(data) as Record<string, unknown> }),
            };
        });
    }
    return event;
}

/** Errors only: no tracing, no session replay. */
export const sentryOptions = {
    sendDefaultPii: false,
    dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: { request: false, response: false },
        httpBodies: [],
        queryParams: false,
        stackFrameVariables: false,
    },
    beforeSend: scrubEvent,
};
