import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { Redis } from '@upstash/redis';
import courses from '../assets/courses.json';

export const PENDING_KEY = 'timetable:pending';
export const DRAFT_TTL = 900;
export const MAX_PENDING = 30;
export const ALLOWED_EMAIL_DOMAINS = ['etu.u-paris.fr', 'u-paris.fr', 'etu.u-pariscite.fr', 'u-pariscite.fr'];
export const EMPTY_OVERRIDES = { customEvents: [], modifiedEvents: {}, hiddenEventIds: [], cancelledEventIds: [] };

export function getRedis() {
    const url = process.env.STORAGE_KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.STORAGE_KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) throw new Error('Redis environment variables missing');
    return new Redis({ url, token });
}

export function hashValue(value) {
    return createHash('sha256').update(value).digest('hex');
}

export function normalizeEmail(email) {
    if (typeof email !== 'string') return null;
    const normalized = email.trim().toLowerCase();
    if (normalized.length > 254
        || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(normalized)
        || normalized.split('@')[0].includes('..')) return null;
    const domain = normalized.slice(normalized.lastIndexOf('@') + 1);
    return ALLOWED_EMAIL_DOMAINS.includes(domain) ? normalized : null;
}

export function cleanText(value, maxLength) {
    if (typeof value !== 'string') return null;
    const cleaned = value
        .replaceAll('<', '')
        .replaceAll('>', '')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .trim();
    return cleaned.length <= maxLength ? cleaned : null;
}

function isValidLocalDateTime(value) {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (!match) return false;
    const [, year, month, day, hours, minutes, seconds = '0'] = match;
    const date = new Date(Number(year), Number(month) - 1, Number(day), Number(hours), Number(minutes), Number(seconds));
    return date.getFullYear() === Number(year)
        && date.getMonth() === Number(month) - 1
        && date.getDate() === Number(day)
        && date.getHours() === Number(hours)
        && date.getMinutes() === Number(minutes)
        && date.getSeconds() === Number(seconds);
}

export function validateProposal(body) {
    if (!body || !['custom', 'modify'].includes(body.type)) return null;
    const courseCode = typeof body.courseCode === 'string' ? body.courseCode.trim() : '';
    if (!courses.some((course) => course.code === courseCode)) return null;

    const title = cleanText(body.title, 120);
    const location = cleanText(body.location ?? '', 120);
    const description = cleanText(body.description ?? '', 500);
    const note = cleanText(body.note ?? '', 300);
    const email = normalizeEmail(body.email);
    const start = typeof body.start === 'string' ? body.start.trim() : '';
    const end = typeof body.end === 'string' ? body.end.trim() : '';
    if (!isValidLocalDateTime(start) || !isValidLocalDateTime(end)) return null;
    const startDate = new Date(start);
    const endDate = new Date(end);
    const duration = endDate.getTime() - startDate.getTime();
    if (!email || !title || title.length < 3 || location === null || description === null || note === null
        || !Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime())
        || duration <= 0 || duration > 12 * 60 * 60 * 1000) return null;

    const proposal = { type: body.type, email, courseCode, title, start, end, location, description, note };
    if (body.type === 'modify') {
        const targetEventId = typeof body.targetEventId === 'string' ? body.targetEventId.trim() : '';
        if (!targetEventId || targetEventId.length > 300) return null;
        proposal.targetEventId = targetEventId;
    }
    return proposal;
}

export function getClientIp(request) {
    return request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
        || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
        || request.headers.get('x-real-ip')?.trim()
        || 'unknown';
}

export async function consumeRequestLimits(redis, email, ip) {
    const keys = [
        `rl:prop:ip:${hashValue(ip)}`,
        `rl:prop:email:${hashValue(email)}`,
        `rl:prop:cd:${hashValue(email)}`,
    ];
    const result = await redis.eval(
        `local limits = {5, 3, 1}
         local ttls = {3600, 86400, 60}
         local allowed = 1
         for i, key in ipairs(KEYS) do
           local count = redis.call('INCR', key)
           if count == 1 then redis.call('EXPIRE', key, ttls[i]) end
           if count > limits[i] then allowed = 0 end
         end
         return allowed`,
        keys,
        [],
    );
    return result === 1;
}

export async function getPending(redis) {
    const pending = await redis.get(PENDING_KEY);
    return Array.isArray(pending) ? pending : [];
}

export function codeMatches(code, expectedHash) {
    if (typeof code !== 'string' || !/^\d{6}$/.test(code) || typeof expectedHash !== 'string') return false;
    const supplied = Buffer.from(hashValue(code), 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function decrementDraftAttempts(redis, draftKey) {
    return redis.eval(
        `local raw = redis.call('GET', KEYS[1])
         if not raw then return 0 end
         local draft = cjson.decode(raw)
         draft.attempts = draft.attempts - 1
         if draft.attempts <= 0 then
           redis.call('DEL', KEYS[1])
           return 0
         end
         local ttl = redis.call('PTTL', KEYS[1])
         redis.call('SET', KEYS[1], cjson.encode(draft), 'PX', ttl)
         return draft.attempts`,
        [draftKey],
        [],
    );
}

export async function addVerifiedProposal(redis, draftKey, proposal) {
    return redis.eval(
        `local rawDraft = redis.call('GET', KEYS[1])
         if not rawDraft then return -1 end
         local rawPending = redis.call('GET', KEYS[2])
         local pending = rawPending and cjson.decode(rawPending) or {}
         if #pending >= tonumber(ARGV[1]) then return 0 end
         local proposal = cjson.decode(ARGV[2])
         table.insert(pending, proposal)
         redis.call('SET', KEYS[2], cjson.encode(pending))
         redis.call('DEL', KEYS[1])
         return #pending`,
        [draftKey, PENDING_KEY],
        [String(MAX_PENDING), JSON.stringify(proposal)],
    );
}

export function makePendingProposal(proposal) {
    return { ...proposal, id: randomUUID(), submittedAt: new Date().toISOString() };
}

export function validDraftToken(token) {
    return typeof token === 'string' && /^[0-9a-f-]{36}$/i.test(token);
}

