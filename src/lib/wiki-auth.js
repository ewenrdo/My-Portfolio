import { createHmac, timingSafeEqual } from 'node:crypto';

export const WIKI_SESSION_COOKIE = 'wiki_session';
const SESSION_DURATION = 12 * 60 * 60 * 1000;

function secretsMatch(candidate, expected) {
    if (typeof candidate !== 'string' || typeof expected !== 'string' || !candidate || !expected) return false;
    const candidateBuffer = Buffer.from(candidate);
    const expectedBuffer = Buffer.from(expected);
    return candidateBuffer.length === expectedBuffer.length && timingSafeEqual(candidateBuffer, expectedBuffer);
}

export function verifyWikiPassword(candidate) {
    return secretsMatch(candidate, process.env.WIKI_PASSWORD);
}

export function createWikiSession() {
    const secret = process.env.WIKI_SESSION_SECRET;
    if (!secret) throw new Error('WIKI_SESSION_SECRET is not configured');
    const payload = Buffer.from(JSON.stringify({
        purpose: 'wiki-admin',
        expiresAt: Date.now() + SESSION_DURATION,
    })).toString('base64url');
    const signature = createHmac('sha256', secret).update(payload).digest('base64url');
    return `${payload}.${signature}`;
}

export function isWikiSessionValid(token) {
    const secret = process.env.WIKI_SESSION_SECRET;
    if (!token || !secret || token.length > 1024) return false;
    const [payload, signature, extra] = token.split('.');
    if (!payload || !signature || extra) return false;

    const expectedSignature = createHmac('sha256', secret).update(payload).digest();
    const suppliedSignature = Buffer.from(signature, 'base64url');
    if (suppliedSignature.length !== expectedSignature.length
        || !timingSafeEqual(suppliedSignature, expectedSignature)) return false;

    try {
        const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
        return claims.purpose === 'wiki-admin' && claims.expiresAt > Date.now();
    } catch {
        return false;
    }
}

export function isWikiAuthenticated(request) {
    return isWikiSessionValid(request.cookies.get(WIKI_SESSION_COOKIE)?.value);
}
