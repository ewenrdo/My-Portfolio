import { NextResponse } from 'next/server';
import {
    addVerifiedProposal,
    codeMatches,
    decrementDraftAttempts,
    getRedis,
    validDraftToken,
} from '../../../../lib/proposals';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        const { draftToken, code } = await request.json();
        if (!validDraftToken(draftToken)) {
            return NextResponse.json({ error: 'Cette demande a expiré. Recommencez.' }, { status: 400 });
        }

        const redis = getRedis();
        const draftKey = `proposal:draft:${draftToken}`;
        const draft = await redis.get(draftKey);
        if (!draft || !draft.proposal || typeof draft.codeHash !== 'string') {
            return NextResponse.json({ error: 'Cette demande a expiré. Recommencez.' }, { status: 400 });
        }

        if (!codeMatches(code, draft.codeHash)) {
            const attempts = await decrementDraftAttempts(redis, draftKey);
            return NextResponse.json({
                error: attempts > 0 ? `Code incorrect. Il vous reste ${attempts} tentative(s).` : 'Trop de tentatives. Recommencez.',
            }, { status: 400 });
        }

        const result = await addVerifiedProposal(redis, draftKey, draft.proposal);
        if (result === -1) return NextResponse.json({ error: 'Cette demande a expiré. Recommencez.' }, { status: 400 });
        if (result === 0) return NextResponse.json({ error: 'La file de propositions est complète. Réessayez plus tard.' }, { status: 429 });
        return NextResponse.json({ message: 'Votre adresse est confirmée. Votre proposition sera examinée par un administrateur.' });
    } catch {
        return NextResponse.json({ error: 'Impossible de vérifier le code pour le moment.' }, { status: 503 });
    }
}
