import type { ErrorEvent } from '@sentry/nextjs';
import { redactText, scrubEvent, sentryOptions } from '../sentry-options';

const event = (fields: Partial<ErrorEvent>) => ({ type: undefined, ...fields }) as ErrorEvent;

it('cuts phone numbers, emails, tokens and query strings out of text', () => {
    expect(redactText('SMS to +992 90 123-45-67 and 901234567 and 992901234567 failed'))
        .toBe('SMS to [Filtered] and [Filtered] and [Filtered] failed');
    expect(redactText('no user a.b+c@mail.tj, token eyJhbGci.eyJzdWIi.c2ln'))
        .toBe('no user [Filtered], token [Filtered]');
    expect(redactText('GET https://x.tj/cb?code=abc&state=1 and /api/tasks?q=%D0%B0 failed'))
        .toBe('GET https://x.tj/cb and /api/tasks failed');
});

it('keeps dates, ids and error codes readable', () => {
    const text = 'P2002 on cmk4a1b2c000008l4abcd1234 at 2026-11-29T10:00:00.000Z, status 500';
    expect(redactText(text)).toBe(text);
});

it('drops the query a Prisma error quotes', () => {
    const message = 'Invalid `prisma.task.create()` invocation:\n\n{\n  title: "Личный текст"\n}\n\nArgument `city` is missing.';
    expect(redactText(message)).toBe('Invalid `prisma.task.create()` invocation: … Argument `city` is missing.');
});

it('removes the user, cookies, headers, body and query from an event', () => {
    const result = scrubEvent(event({
        user: { id: '1', ip_address: '1.2.3.4' },
        request: {
            method: 'POST',
            url: 'https://www.dastiyor.com/api/auth/login?x=1',
            cookies: { token: 't' },
            headers: { authorization: 'Bearer t' },
            data: { password: 'p' },
        },
        message: 'failed for a@b.tj',
        exception: { values: [{ type: 'Error', value: 'bad +992901234567' }, { type: 'Error' }] },
        extra: {
            arguments: ['Login Error:', { phone: '901234567', code: '123456', detail: { name: 'Али', count: 2, none: null } }],
            data: { code: 'P2002' },
        },
        breadcrumbs: [
            { category: 'console', message: 'sent to a@b.tj', data: { arguments: ['a@b.tj'], logger: 'console' } },
            { category: 'navigation' },
        ],
    }));

    expect(result).not.toHaveProperty('user');
    expect(result!.request).toEqual({ method: 'POST', url: 'https://www.dastiyor.com/api/auth/login' });
    expect(result!.message).toBe('failed for [Filtered]');
    expect(result!.exception!.values![0].value).toBe('bad [Filtered]');
    expect(result!.extra).toEqual({
        arguments: ['Login Error:', { phone: '[Filtered]', code: '[Filtered]', detail: { name: '[Filtered]', count: 2, none: null } }],
        data: { code: 'P2002' },
    });
    expect(result!.breadcrumbs).toEqual([
        { category: 'console', message: 'sent to [Filtered]', data: { logger: 'console' } },
        { category: 'navigation' },
    ]);
});

it('passes a bare event through', () => {
    expect(scrubEvent(event({ request: {} }))!.request).toEqual({ method: undefined, url: undefined });
    expect(scrubEvent(event({}))).toEqual({ type: undefined });
});

it('drops the console copy of a logger line', () => {
    expect(scrubEvent(event({ logger: 'console', message: '{"level":"error","message":"x"}' }))).toBeNull();
    expect(scrubEvent(event({ logger: 'console', message: 'Login Error:' }))).not.toBeNull();
});

it('sends errors only, with personal data off', () => {
    expect(sentryOptions.sendDefaultPii).toBe(false);
    expect(sentryOptions.dataCollection).toMatchObject({ userInfo: false, cookies: false, httpBodies: [] });
    expect(sentryOptions.beforeSend).toBe(scrubEvent);
    expect(sentryOptions).not.toHaveProperty('tracesSampleRate');
});
