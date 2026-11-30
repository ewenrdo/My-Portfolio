import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'latex_editor_session';
const SESSION_TTL_SECONDS = 12 * 60 * 60;
const MIN_SECRET_LENGTH = 24;

export function isEditorAuthConfigured() {
    return typeof process.env.LATEX_EDITOR_PASSWORD === 'string'
        && process.env.LATEX_EDITOR_PASSWORD.length >= MIN_SECRET_LENGTH;
}

function sign(expiration, password) {
    return createHmac('sha256', password).update(String(expiration)).digest('base64url');
}

export function createEditorSession(password) {
    const expiration = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
    return `${expiration}.${sign(expiration, password)}`;
}

export function hasEditorSession(request) {
    if (!isEditorAuthConfigured()) return false;

    const cookieHeader = request.headers.get('cookie') || '';
    const cookie = cookieHeader.split(';').map((part) => part.trim())
        .find((part) => part.startsWith(`${COOKIE_NAME}=`));
    if (!cookie) return false;

    const [expiration, signature] = cookie.slice(COOKIE_NAME.length + 1).split('.');
    const expiresAt = Number(expiration);
    const now = Math.floor(Date.now() / 1000);
    if (!Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + SESSION_TTL_SECONDS) {
        return false;
    }

    const expected = Buffer.from(sign(expiresAt, process.env.LATEX_EDITOR_PASSWORD));
    const received = Buffer.from(signature || '');
    return expected.length === received.length && timingSafeEqual(expected, received);
}

export function editorSessionCookie(value, clear = false, remember = true) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    const cookieValue = clear ? '' : value;
    const lifetime = clear ? '; Max-Age=0' : remember ? `; Max-Age=${SESSION_TTL_SECONDS}` : '';
    return `${COOKIE_NAME}=${cookieValue}; Path=/api/latex; HttpOnly; SameSite=Strict${lifetime}${secure}`;
}
