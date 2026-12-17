import { NextResponse } from 'next/server';
import { isAdminRequest } from '../../../lib/admin-auth';
import { getPending, getRedis } from '../../../lib/proposals';

export const dynamic = 'force-dynamic';

export async function GET(request) {
    if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    try {
        return NextResponse.json(await getPending(getRedis()), {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch {
        return NextResponse.json({ error: 'Propositions indisponibles.' }, { status: 503 });
    }
}
