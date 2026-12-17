import { timingSafeEqual } from 'node:crypto';

function secretsMatch(candidate, expected) {
    if (!candidate || !expected) return false;
    const candidateBuffer = Buffer.from(candidate);
    const expectedBuffer = Buffer.from(expected);
    return candidateBuffer.length === expectedBuffer.length && timingSafeEqual(candidateBuffer, expectedBuffer);
}

export function isAdminRequest(request) {
    const authorization = request.headers.get('authorization') || '';
    const candidate = authorization.startsWith('Bearer ')
        ? authorization.slice('Bearer '.length)
        : request.headers.get('x-admin-secret');
    return secretsMatch(candidate, process.env.ADMIN_SECRET);
}

export { secretsMatch };
