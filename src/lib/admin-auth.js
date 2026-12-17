import { createHmac, timingSafeEqual } from 'node:crypto';

function secretsMatch(candidate, expected) {
    if (!candidate || !expected) return false;
    const candidateBuffer = Buffer.from(candidate);
    const expectedBuffer = Buffer.from(expected);
    return candidateBuffer.length === expectedBuffer.length && timingSafeEqual(candidateBuffer, expectedBuffer);
}

export function createAdminSession(secret) {
    const payload = Buffer.from(JSON.stringify({
        purpose: 'timetable-admin',
        expiresAt: Date.now() + 12 * 60 * 60 * 1000,
    })).toString('base64url');
    const signature = createHmac('sha256', secret).update(payload).digest('base64url');
    return `${payload}.${signature}`;
}

function isValidAdminSession(token, secret) {
    if (!token || !secret) return false;
    const [payload, signature] = token.split('.');
    if (!payload || !signature) return false;
    const expectedSignature = createHmac('sha256', secret).update(payload).digest();
    const suppliedSignature = Buffer.from(signature, 'base64url');
    if (suppliedSignature.length !== expectedSignature.length || !timingSafeEqual(suppliedSignature, expectedSignature)) return false;
    try {
        const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
        return claims.purpose === 'timetable-admin' && claims.expiresAt > Date.now();
    } catch {
        return false;
    }
}

export function isAdminRequest(request) {
    const authorization = request.headers.get('authorization') || '';
    const candidate = authorization.startsWith('Bearer ')
        ? authorization.slice('Bearer '.length)
        : request.headers.get('x-admin-secret');
    const expected = process.env.ADMIN_SECRET;
    return secretsMatch(candidate, expected) || (authorization.startsWith('Bearer ') && isValidAdminSession(candidate, expected));
}

export { secretsMatch };
