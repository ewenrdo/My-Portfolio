import { NextResponse } from 'next/server';
import { createAdminSession, secretsMatch } from '../../../../lib/admin-auth';

export async function POST(request) {
    try {
        const { secret } = await request.json();
        if (!secretsMatch(secret, process.env.ADMIN_SECRET)) {
            return NextResponse.json({ error: 'Mot de passe incorrect.' }, { status: 401 });
        }
        return NextResponse.json(
            { sessionToken: createAdminSession(process.env.ADMIN_SECRET) },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch {
        return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
    }
}
