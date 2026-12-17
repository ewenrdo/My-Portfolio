import { randomInt, randomUUID, createHash } from 'node:crypto';
import { Resend } from 'resend';
import { NextResponse } from 'next/server';
import courses from '../../../../assets/courses.json';
import { buildVerificationEmailHtml, buildVerificationEmailText } from '../../../../lib/email-templates';
import {
    consumeRequestLimits,
    DRAFT_TTL,
    getClientIp,
    getPending,
    getRedis,
    makePendingProposal,
    validateProposal,
} from '../../../../lib/proposals';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        const body = await request.json();
        if (body && body.website != null && String(body.website).trim()) {
            return NextResponse.json({ draftToken: null, expiresIn: DRAFT_TTL });
        }

        const proposal = validateProposal(body);
        if (!proposal) return NextResponse.json({ error: 'Vérifiez votre adresse et les informations de l’événement.' }, { status: 400 });
        if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
            return NextResponse.json({ error: 'Le service de confirmation est indisponible.' }, { status: 503 });
        }

        const redis = getRedis();
        if ((await getPending(redis)).length >= 30) {
            return NextResponse.json({ error: 'La file de propositions est complète. Réessayez plus tard.' }, { status: 429 });
        }
        const withinLimits = await consumeRequestLimits(redis, proposal.email, getClientIp(request));
        if (!withinLimits) return NextResponse.json({ error: 'Trop de demandes. Réessayez plus tard.' }, { status: 429 });

        const draftToken = randomUUID();
        const code = String(randomInt(100000, 1000000));
        const draft = {
            proposal: makePendingProposal(proposal),
            codeHash: createHash('sha256').update(code).digest('hex'),
            attempts: 5,
        };
        const draftKey = `proposal:draft:${draftToken}`;
        await redis.set(draftKey, draft, { ex: DRAFT_TTL });

        const courseName = courses.find((course) => course.code === proposal.courseCode)?.name || proposal.courseCode;
        const resend = new Resend(process.env.RESEND_API_KEY);
        let sendError;
        try {
            ({ error: sendError } = await resend.emails.send({
                from: process.env.RESEND_FROM_EMAIL,
                to: proposal.email,
                subject: 'Confirmez votre proposition d’événement',
                html: buildVerificationEmailHtml({ code, eventTitle: proposal.title, courseName }),
                text: buildVerificationEmailText({ code, eventTitle: proposal.title, courseName }),
            }));
        } catch {
            sendError = true;
        }
        if (sendError) {
            await redis.del(draftKey);
            return NextResponse.json({ error: 'L’email de confirmation n’a pas pu être envoyé.' }, { status: 503 });
        }

        return NextResponse.json({ draftToken, expiresIn: DRAFT_TTL }, { status: 200 });
    } catch {
        return NextResponse.json({ error: 'Impossible d’envoyer la demande pour le moment.' }, { status: 503 });
    }
}
