import { createHash, timingSafeEqual } from 'node:crypto';
import {
    createEditorSession,
    editorSessionCookie,
    hasEditorSession,
    isEditorAuthConfigured,
} from '../../../../lib/latex-auth.js';

export const runtime = 'nodejs';

export async function GET(request) {
    return Response.json({
        enabled: isEditorAuthConfigured(),
        authenticated: hasEditorSession(request),
    }, {
        headers: { 'Cache-Control': 'no-store' },
    });
}

export async function POST(request) {
    if (!isEditorAuthConfigured()) {
        return Response.json({ error: 'Configurez LATEX_EDITOR_PASSWORD avec au moins 24 caractères.' }, { status: 503 });
    }

    let payload;
    try {
        payload = await request.json();
    } catch {
        return Response.json({ error: 'Corps de requête JSON invalide.' }, { status: 400 });
    }

    const configuredPassword = process.env.LATEX_EDITOR_PASSWORD;
    const suppliedPassword = payload?.password;
    if (typeof suppliedPassword !== 'string') {
        return Response.json({ error: 'Mot de passe invalide.' }, { status: 401 });
    }

    const expected = createHash('sha256').update(configuredPassword).digest();
    const received = createHash('sha256').update(suppliedPassword).digest();
    if (!timingSafeEqual(expected, received)) {
        return Response.json({ error: 'Mot de passe incorrect.' }, { status: 401 });
    }

    const session = createEditorSession(configuredPassword);
    return Response.json({ authenticated: true }, {
        headers: {
            'Cache-Control': 'no-store',
            'Set-Cookie': editorSessionCookie(session, false, payload?.remember === true),
        },
    });
}

export async function DELETE(request) {
    return Response.json({ authenticated: false }, {
        headers: {
            'Cache-Control': 'no-store',
            'Set-Cookie': editorSessionCookie('', true),
        },
    });
}
