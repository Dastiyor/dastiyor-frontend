import { cookies } from 'next/headers';
import { verifyJWT } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { DEFAULT_CITY } from '@/lib/service-board';

/**
 * Where service lists start on the website: the signed-in person's city, else
 * Dushanbe. It only filters a public list, so the token is not version-checked.
 */
export async function viewerCity(): Promise<string> {
    const token = (await cookies()).get('token')?.value;
    const payload = token ? await verifyJWT(token) : null;
    if (!payload?.id) return DEFAULT_CITY;
    const user = await prisma.user.findUnique({ where: { id: payload.id as string }, select: { city: true } });
    return user?.city || DEFAULT_CITY;
}
