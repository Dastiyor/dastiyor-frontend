import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/require-auth';
import { listMyServices } from '@/lib/services';

// GET - the provider's own services, hidden and blocked ones included
export async function GET(request: Request) {
    try {
        const payload = await requireAuth(request);
        if (!payload?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        const result = await listMyServices(payload.id as string);
        if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
        const { services, used, max } = result;
        return NextResponse.json({ services, used, max });
    } catch (error) {
        console.error('List My Services Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
