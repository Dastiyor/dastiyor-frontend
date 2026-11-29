/** @jest-environment node */
import { prismaMock } from '../../__tests__/mocks/prisma';
import { logAction, getRequestIP } from '@/lib/audit';

// jest.setup.js stubs this module for every other test.
jest.unmock('@/lib/audit');

const req = (headers: Record<string, string>) => new Request('http://x', { headers });

it('writes a row, with nulls for what was not given', async () => {
    prismaMock.actionLog.create.mockResolvedValue({} as never);
    logAction({ action: 'LOGIN' });
    logAction({ action: 'LOGIN', userId: 'u', entity: 'User', entityId: 'e', details: { a: 1 }, ipAddress: '1.1.1.1' });
    expect(prismaMock.actionLog.create.mock.calls[0][0].data).toEqual({ action: 'LOGIN', userId: null, entity: null, entityId: null, details: null, ipAddress: null });
    expect(prismaMock.actionLog.create.mock.calls[1][0].data).toMatchObject({ userId: 'u', details: '{"a":1}' });
});

it('swallows a failed write', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    prismaMock.actionLog.create.mockRejectedValue(new Error('db'));
    expect(() => logAction({ action: 'LOGOUT' })).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
    expect(error).toHaveBeenCalled();
});

it.each<[Record<string, string>, string]>([
    [{ 'x-forwarded-for': '10.0.0.1, 10.0.0.2' }, '10.0.0.1'],
    [{ 'x-forwarded-for': '<script>', 'x-real-ip': ' ::1 ' }, '::1'],
    [{ 'x-real-ip': 'nope' }, 'unknown'],
    [{}, 'unknown'],
])('reads the client address from %p', (headers, ip) => {
    expect(getRequestIP(req(headers))).toBe(ip);
});
