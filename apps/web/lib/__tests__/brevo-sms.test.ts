/** @jest-environment node */
export {}; // a module, so its names stay its own
const send = jest.fn();
const BrevoClient = jest.fn().mockImplementation(() => ({ transactionalSms: { sendAsyncTransactionalSms: send } }));
jest.mock('@getbrevo/brevo', () => ({ BrevoClient }));

type Mod = typeof import('@/lib/brevo-sms');
const ENV = { ...process.env };
const load = (): Mod => {
    let mod!: Mod;
    jest.isolateModules(() => { mod = require('@/lib/brevo-sms'); });
    return mod;
};
const msg = { recipient: '+992901234567', body: 'hi' };

beforeEach(() => {
    process.env = { ...ENV, BREVO_API_KEY: 'k' };
    delete process.env.BREVO_SMS_SENDER;
    send.mockReset().mockResolvedValue({ messageId: 1 });
    BrevoClient.mockClear();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterAll(() => { process.env = ENV; });

it('refuses without a key', async () => {
    delete process.env.BREVO_API_KEY;
    await expect(load().sendSMS(msg)).rejects.toThrow('BREVO_API_KEY');
    expect(send).not.toHaveBeenCalled();
});

it('sends on the documented endpoint with one client', async () => {
    const m = load();
    await expect(m.sendSMS(msg)).resolves.toEqual({ messageId: 1 });
    process.env.BREVO_SMS_SENDER = 'Other';
    await m.sendSMS(msg);
    expect(BrevoClient).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toMatchObject({ sender: 'Dastiyor', content: 'hi', unicodeEnabled: true });
    expect(send.mock.calls[1][0].sender).toBe('Other');
});

it.each([new Error('boom'), 'boom'])('rethrows %p', async (failure) => {
    send.mockRejectedValue(failure);
    await expect(load().sendSMS(msg)).rejects.toBe(failure);
});
