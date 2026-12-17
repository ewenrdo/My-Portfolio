import { Redis } from '@upstash/redis';
import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import courses from '../../../assets/courses.json';
import { isAdminRequest } from '../../../lib/admin-auth';

const KEY = 'timetable:overrides';
const EMPTY_OVERRIDES = { customEvents: [], modifiedEvents: {}, hiddenEventIds: [], cancelledEventIds: [] };

export const dynamic = 'force-dynamic';

function getRedis() {
    const url = process.env.STORAGE_KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.STORAGE_KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) throw new Error('Redis environment variables missing');
    return new Redis({ url, token });
}

async function getOverrides(redis) {
    const data = await redis.get(KEY) || {};
    const modifiedEvents =
        data.modifiedEvents && !Array.isArray(data.modifiedEvents) && typeof data.modifiedEvents === 'object'
            ? data.modifiedEvents
            : {};
    return { ...EMPTY_OVERRIDES, ...data, modifiedEvents };
}


function isValidEvent(event) {
    if (!event || typeof event !== 'object') return false;
    if (!courses.some((course) => course.code === event.courseCode)) return false;
    if (typeof event.title !== 'string' || !event.title.trim() || event.title.length > 200) return false;
    if (typeof event.start !== 'string' || typeof event.end !== 'string') return false;
    const start = new Date(event.start);
    const end = new Date(event.end);
    return !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end > start;
}

function isValidId(id) {
    return typeof id === 'string' && id.length > 0 && id.length <= 300;
}

export async function GET() {
    try {
        return NextResponse.json(await getOverrides(getRedis()), {
            headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60' },
        });
    } catch {
        return NextResponse.json({ error: 'Stockage des modifications indisponible.' }, { status: 503 });
    }
}

export async function POST(request) {
    if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    try {
        const body = await request.json();
        const redis = getRedis();
        const overrides = await getOverrides(redis);

        if (body.action === 'add-custom') {
            if (!isValidEvent(body.event)) return NextResponse.json({ error: 'Événement invalide.' }, { status: 400 });
            overrides.customEvents.push({ ...body.event, id: `custom-${randomUUID()}` });
        } else if (body.action === 'update-custom') {
            if (!isValidId(body.id) || !isValidEvent(body.event)) return NextResponse.json({ error: 'Événement invalide.' }, { status: 400 });
            const index = overrides.customEvents.findIndex((event) => event.id === body.id);
            if (index < 0) return NextResponse.json({ error: 'Événement introuvable.' }, { status: 404 });
            overrides.customEvents[index] = { ...body.event, id: body.id };
        } else if (body.action === 'modify') {
            if (!isValidId(body.id) || !isValidEvent(body.event)) return NextResponse.json({ error: 'Événement invalide.' }, { status: 400 });
            overrides.modifiedEvents[body.id] = body.event;
        } else if (body.action === 'hide' || body.action === 'cancel') {
            if (!isValidId(body.id)) return NextResponse.json({ error: 'Identifiant invalide.' }, { status: 400 });
            const ids = body.action === 'hide' ? overrides.hiddenEventIds : overrides.cancelledEventIds || [];
            if (!ids.includes(body.id)) ids.push(body.id);
            if (body.action === 'cancel') overrides.cancelledEventIds = ids;
        } else {
            return NextResponse.json({ error: 'Action invalide.' }, { status: 400 });
        }

        await redis.set(KEY, overrides);
        return NextResponse.json(overrides);
    } catch {
        return NextResponse.json({ error: 'Stockage des modifications indisponible.' }, { status: 503 });
    }
}

export async function DELETE(request) {
    if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    try {
        const body = await request.json();
        if (!isValidId(body.id)) return NextResponse.json({ error: 'Identifiant invalide.' }, { status: 400 });
        const redis = getRedis();
        const overrides = await getOverrides(redis);

        if (body.action === 'delete-custom') {
            overrides.customEvents = overrides.customEvents.filter((event) => event.id !== body.id);
        } else if (body.action === 'restore') {
            delete overrides.modifiedEvents[body.id];
        } else if (body.action === 'unhide') {
            overrides.hiddenEventIds = overrides.hiddenEventIds.filter((id) => id !== body.id);
        } else if (body.action === 'uncancel') {
            overrides.cancelledEventIds = (overrides.cancelledEventIds || []).filter((id) => id !== body.id);
        } else {
            return NextResponse.json({ error: 'Action invalide.' }, { status: 400 });
        }

        await redis.set(KEY, overrides);
        return NextResponse.json(overrides);
    } catch {
        return NextResponse.json({ error: 'Stockage des modifications indisponible.' }, { status: 503 });
    }
}
