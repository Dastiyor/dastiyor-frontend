/** @jest-environment node */
jest.mock('@/lib/payom-sms', () => ({ isPayomConfigured: jest.fn(), isPayomRecipient: jest.fn(), sendPayomSMS: jest.fn() }));
jest.mock('@/lib/brevo-sms', () => ({ sendSMS: jest.fn() }));

import { sendSMS, sendVerificationCode, sendTaskResponseSMS, sendOfferAcceptedSMS } from '../sms';
import * as payomModule from '@/lib/payom-sms';
import { sendSMS as brevoSend } from '@/lib/brevo-sms';

const payom = payomModule as jest.Mocked<typeof payomModule>;
const brevo = brevoSend as jest.Mock;

const ENV = { ...process.env };
const to = '+992901234567';

beforeEach(() => {
    process.env = { ...ENV };
    jest.resetAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterAll(() => { process.env = ENV; });

it('logs the message in development and still sends it', async () => {
    Object.assign(process.env, { NODE_ENV: 'development' });
    await expect(sendSMS({ to, message: 'hi' })).resolves.toBe(true);
    expect(console.log).toHaveBeenCalledWith('Message:', 'hi');
    expect(brevo).toHaveBeenCalledWith({ recipient: to, body: 'hi' });
});

it('uses Payom text or template for a Tajik number', async () => {
    payom.isPayomConfigured.mockReturnValue(true);
    payom.isPayomRecipient.mockReturnValue(true);
    await expect(sendSMS({ to, message: 'hi' })).resolves.toBe(true);
    expect(payom.sendPayomSMS).toHaveBeenLastCalledWith({ recipient: to, text: 'hi' });
    process.env.PAYOM_OTP_TEMPLATE_ID = 'tpl';
    await sendVerificationCode(to, '4242');
    expect(payom.sendPayomSMS).toHaveBeenLastCalledWith({ recipient: to, template: { id: 'tpl', variables: { 'code-1': '4242' } } });
    expect(brevo).not.toHaveBeenCalled();
});

it('sends the code as text when no template is set', async () => {
    delete process.env.PAYOM_OTP_TEMPLATE_ID;
    await sendVerificationCode(to, '4242');
    expect(brevo.mock.calls[0][0].body).toContain('4242');
});

it.each([
    ['Payom', () => { payom.isPayomConfigured.mockReturnValue(true); payom.isPayomRecipient.mockReturnValue(true); payom.sendPayomSMS.mockRejectedValue(new Error('x')); }],
    ['Brevo', () => { brevo.mockRejectedValue(new Error('x')); }],
    ['an unexpected step', () => { payom.isPayomConfigured.mockImplementation(() => { throw new Error('x'); }); }],
])('answers false when %s fails', async (_name, arrange) => {
    arrange();
    await expect(sendSMS({ to, message: 'hi' })).resolves.toBe(false);
});

it('words the task notices', async () => {
    await sendTaskResponseSMS(to, 'Job', 'Ali', '50');
    await sendOfferAcceptedSMS(to, 'Job');
    expect(brevo.mock.calls[0][0].body).toContain('от Ali. Цена: 50');
    expect(brevo.mock.calls[1][0].body).toContain('принят');
});
