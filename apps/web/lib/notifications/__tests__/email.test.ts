/** @jest-environment node */
const send = jest.fn();
const BrevoClient = jest.fn().mockImplementation(() => ({ transactionalEmails: { sendTransacEmail: send } }));
jest.mock('@getbrevo/brevo', () => ({ BrevoClient }));

import { emailStrings } from '../email-strings';

type Mail = typeof import('../email');
const ENV = { ...process.env };

/** email.ts reads its URLs at load and keeps one client, so each case loads it fresh. */
function load(env: Record<string, string | undefined> = {}): Mail {
    for (const [k, v] of Object.entries(env)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
    }
    let mod!: Mail;
    jest.isolateModules(() => { mod = require('../email'); });
    return mod;
}

const configured = { BREVO_API_KEY: 'k', BREVO_FROM_EMAIL: 'noreply@dastiyor.com' };

beforeEach(() => {
    process.env = { ...ENV };
    send.mockReset().mockResolvedValue({});
    BrevoClient.mockClear();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterAll(() => { process.env = ENV; });

describe('sendEmail', () => {
    const mail = { to: 'a@b.tj', subject: 'S', html: '<p>H</p>' };

    it('sends through one Brevo client, using the HTML when there is no text', async () => {
        const m = load({ ...configured, BREVO_FROM_NAME: 'Team' });
        await expect(m.sendEmail(mail)).resolves.toBe(true);
        await m.sendEmail({ ...mail, text: 'T' });
        expect(BrevoClient).toHaveBeenCalledTimes(1);
        expect(send.mock.calls[0][0]).toMatchObject({ textContent: '<p>H</p>', sender: { name: 'Team', email: 'noreply@dastiyor.com' } });
        expect(send.mock.calls[1][0].textContent).toBe('T');
    });

    it('takes EMAIL_FROM as the sender, and warns when neither is set', async () => {
        await load({ BREVO_API_KEY: 'k', BREVO_FROM_EMAIL: undefined, BREVO_FROM_NAME: undefined, EMAIL_FROM: 'x@dastiyor.com' }).sendEmail(mail);
        expect(send.mock.calls[0][0].sender).toEqual({ name: 'Dastiyor', email: 'x@dastiyor.com' });
        await load({ EMAIL_FROM: undefined }).sendEmail(mail);
        expect(send.mock.calls[1][0].sender.email).toBe('noreply@example.com');
        expect(console.warn).toHaveBeenCalled();
    });

    it('answers false when Brevo fails', async () => {
        send.mockRejectedValue(new Error('down'));
        await expect(load(configured).sendEmail(mail)).resolves.toBe(false);
    });

    it('logs instead of sending in development without a key', async () => {
        const m = load({ BREVO_API_KEY: undefined, NODE_ENV: 'development' });
        await expect(m.sendEmail(mail)).resolves.toBe(true);
        await m.sendEmail({ ...mail, text: 'plain' });
        expect(send).not.toHaveBeenCalled();
        expect(console.log).toHaveBeenCalledWith('Body:', 'plain');
    });

    it('answers false without a key elsewhere', async () => {
        await expect(load({ BREVO_API_KEY: undefined, NODE_ENV: 'production' }).sendEmail(mail)).resolves.toBe(false);
    });
});

describe('notification emails', () => {
    const to = 'p@test.tj';
    const link = 'https://www.dastiyor.com/tasks/1';
    const cases: [string, (m: Mail) => Promise<boolean>, string][] = [
        ['password reset', (m) => m.sendPasswordResetEmail(to, link, 'ru'), link],
        ['reset code', (m) => m.sendPasswordResetCodeEmail(to, '123456', 'tj'), '123456'],
        ['task response', (m) => m.sendTaskResponseNotification(to, 'Job', 'Ali', '50', link, 'en'), link],
        ['offer accepted', (m) => m.sendOfferAcceptedNotification(to, 'Job', link), link],
        ['task completed with earnings', (m) => m.sendTaskCompletedNotification(to, 'Job', link, '150'), '150'],
        ['task completed', (m) => m.sendTaskCompletedNotification(to, 'Job', link), link],
        ['offer rejected', (m) => m.sendOfferRejectedNotification(to, 'Job', link), link],
        ['new message', (m) => m.sendNewMessageNotification(to, 'Ali', 'hello <i>', link), link],
        ['new review', (m) => m.sendNewReviewNotification(to, 'Ali', 'Job', 5, 'great', link), link],
        ['review without comment', (m) => m.sendNewReviewNotification(to, 'Ali', 'Job', 4, null, link), link],
        ['welcome, provider', (m) => m.sendWelcomeEmail(to, 'Ali', 'PROVIDER'), '/provider'],
        ['welcome, customer', (m) => m.sendWelcomeEmail(to, 'Ali', 'CUSTOMER'), '/customer'],
        ['receipt', (m) => m.sendPaymentReceiptEmail(to, 'Ali', 99, 'PRO', 'o1', 't1'), '/profile'],
        ['task cancelled', (m) => m.sendTaskCancelledNotification(to, 'Job', link), link],
    ];

    it.each(cases)('sends %s with its content, escaped', async (_name, run, expected) => {
        await expect(run(load(configured))).resolves.toBe(true);
        const msg = send.mock.calls[0][0];
        expect(msg.to).toEqual([{ email: to }]);
        expect(msg.subject).toBeTruthy();
        expect(msg.htmlContent + msg.textContent).toContain(expected);
        expect(msg.htmlContent).not.toContain('<i>');
    });

    it('lists a sourcing request, with dashes for what was left out', async () => {
        const m = load(configured);
        const base = { id: 's1', category: 'Ремонт', city: 'Душанбе', headcount: 2, description: '<b>x</b>', contactName: 'Ali', contactPhone: '+992' };
        await m.sendSourcingRequestEmail(to, { ...base, experienceYears: null, budget: null, deadline: null, contactEmail: null });
        await m.sendSourcingRequestEmail(to, { ...base, experienceYears: 3, budget: '500', deadline: new Date('2026-12-01'), contactEmail: 'c@d.tj' });
        expect(send.mock.calls[0][0].textContent).toContain('Email: —');
        expect(send.mock.calls[0][0].htmlContent).not.toContain('<b>x');
        expect(send.mock.calls[1][0].textContent).toContain('Срок: 2026-12-01');
        expect(send.mock.calls[1][0].textContent).toContain('Опыт, лет: 3');
    });
});

describe('email strings', () => {
    const args = {
        task: 'T', provider: 'P', price: '1', link: 'L', code: '1', sender: 'S', excerpt: 'E',
        rating: '5', reviewer: 'R', comment: 'C', name: 'N', amount: '1', plan: 'P', date: 'D', earnings: '1',
    };

    it.each(['ru', 'tj', 'en'])('builds every line of every template in %s', (locale) => {
        for (const [key, template] of Object.entries(emailStrings(locale))) {
            for (const [part, value] of Object.entries(template as unknown as Record<string, unknown>)) {
                for (const a of [args, { ...args, comment: '', earnings: '', plan: '' }]) {
                    const out = typeof value === 'function' ? value(a) : value;
                    // The code email has no button.
                    expect([key, part, typeof out === 'string' ? out.length > 0 || part === 'cta' : Array.isArray(out) && out.length > 0]).toEqual([key, part, true]);
                }
            }
        }
    });
});
