import { viewerCity } from '../viewer-city';
import { prisma } from '@/lib/prisma';
import { verifyJWT } from '@/lib/auth';

jest.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: jest.fn() } } }));
jest.mock('@/lib/auth', () => ({ verifyJWT: jest.fn() }));
let token: { value: string } | undefined;
jest.mock('next/headers', () => ({ cookies: async () => ({ get: () => token }) }));

const find = prisma.user.findUnique as jest.Mock;

it('is Dushanbe for a guest, a bad token and a person with no city', async () => {
    token = undefined;
    await expect(viewerCity()).resolves.toBe('Душанбе');
    token = { value: 't' };
    (verifyJWT as jest.Mock).mockResolvedValueOnce(null);
    await expect(viewerCity()).resolves.toBe('Душанбе');
    (verifyJWT as jest.Mock).mockResolvedValue({ id: 'u1' });
    find.mockResolvedValue({ city: null });
    await expect(viewerCity()).resolves.toBe('Душанбе');
});

it('is their own city when they have one', async () => {
    token = { value: 't' };
    (verifyJWT as jest.Mock).mockResolvedValue({ id: 'u1' });
    find.mockResolvedValue({ city: 'Худжанд' });
    await expect(viewerCity()).resolves.toBe('Худжанд');
});
