import { NextResponse } from 'next/server';
import {
    createWikiSession,
    isWikiAuthenticated,
    verifyWikiPassword,
    WIKI_SESSION_COOKIE,
} from '../../../../../lib/wiki-auth';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'no-store' };

export async function GET(request) {
    return NextResponse.json({ authenticated: isWikiAuthenticated(request) }, { headers: noStore });
}

export async function POST(request) {
    try {
        const { password } = await request.json();
        if (!verifyWikiPassword(password)) {
            return NextResponse.json({ error: 'Mot de passe incorrect.' }, { status: 401, headers: noStore });
        }

        const response = NextResponse.json({ authenticated: true }, { headers: noStore });
        response.cookies.set(WIKI_SESSION_COOKIE, createWikiSession(), {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            path: '/',
            maxAge: 12 * 60 * 60,
        });
        return response;
    } catch {
        return NextResponse.json({ error: 'Connexion indisponible.' }, { status: 503, headers: noStore });
    }
}

export async function DELETE() {
    const response = NextResponse.json({ authenticated: false }, { headers: noStore });
    response.cookies.set(WIKI_SESSION_COOKIE, '', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 0,
    });
    return response;
}
