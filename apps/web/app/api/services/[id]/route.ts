import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/require-auth';
import { deleteService, updateService } from '@/lib/services';
import { logAction, getRequestIP } from '@/lib/audit';
import { checkRateLimit, getClientIP, rateLimitExceededResponse } from '@/lib/rate-limit';

type Params = { params: Promise<{ id: string }> };

// PATCH - edit fields, or hide and show with { status }
export async function PATCH(request: Request, { params }: Params) {
    try {
        const payload = await requireAuth(request);
        if (!payload?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const userId = payload.id as string;

        const limit = await checkRateLimit(getClientIP(request), 'api');
        if (!limit.allowed) return rateLimitExceededResponse(limit.resetIn);

        const { id } = await params;
        const result = await updateService(userId, id, await request.json().catch(() => null));
        if (!result.ok) return NextResponse.json({ error: result.error, code: result.code }, { status: result.status });

        logAction({ action: 'UPDATE_SERVICE', userId, entity: 'ProviderService', entityId: id, ipAddress: getRequestIP(request) });
        return NextResponse.json({ service: result.service });
    } catch (error) {
        console.error('Update Service Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

// DELETE - remove an own service for good
export async function DELETE(request: Request, { params }: Params) {
    try {
        const payload = await requireAuth(request);
        if (!payload?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const userId = payload.id as string;

        const { id } = await params;
        const result = await deleteService(userId, id);
        if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

        logAction({ action: 'DELETE_SERVICE', userId, entity: 'ProviderService', entityId: id, ipAddress: getRequestIP(request) });
        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error('Delete Service Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
