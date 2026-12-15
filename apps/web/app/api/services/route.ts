import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/require-auth';
import { createService } from '@/lib/services';
import { parseBoardParams, searchServiceBoard } from '@/lib/service-board';
import { logAction, getRequestIP } from '@/lib/audit';
import { checkRateLimit, getClientIP, rateLimitExceededResponse } from '@/lib/rate-limit';

// GET - the public Services board, one card per provider
export async function GET(request: Request) {
    try {
        return NextResponse.json(await searchServiceBoard(parseBoardParams(new URL(request.url).searchParams)));
    } catch (error) {
        console.error('Service Board Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

// POST - publish a new service
export async function POST(request: Request) {
    try {
        const payload = await requireAuth(request);
        if (!payload?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const userId = payload.id as string;

        const limit = await checkRateLimit(getClientIP(request), 'api');
        if (!limit.allowed) return rateLimitExceededResponse(limit.resetIn);

        const result = await createService(userId, await request.json().catch(() => null));
        if (!result.ok) return NextResponse.json({ error: result.error, code: result.code }, { status: result.status });

        logAction({ action: 'CREATE_SERVICE', userId, entity: 'ProviderService', entityId: result.service.id, ipAddress: getRequestIP(request) });
        return NextResponse.json({ service: result.service }, { status: 201 });
    } catch (error) {
        console.error('Create Service Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
