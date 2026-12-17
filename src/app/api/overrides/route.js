import { Redis } from '@upstash/redis';
import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import courses from '../../../assets/courses.json';
import { isAdminRequest } from '../../../lib/admin-auth';

const KEY = 'timetable:overrides';
const EMPTY_OVERRIDES = { customEvents: [], modifiedEvents: {}, hiddenEventIds: [] };

export const dynamic = 'force-dynamic';

async function getOverrides(redis) {
    return await redis.get(KEY) || EMPTY_OVERRIDES;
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
        return NextResponse.json(await getOverrides(Redis.fromEnv()), {
            headers: { 'Cache-Control': 'no-store, max-age=0' },
        });
    } catch {
        return NextResponse.json({ error: 'Stockage des modifications indisponible.' }, { status: 503 });
    }
}

export async function POST(request) {
    if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    try {
        const body = await request.json();
        const redis = Redis.fromEnv();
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
        } else if (body.action === 'hide') {
            if (!isValidId(body.id)) return NextResponse.json({ error: 'Identifiant invalide.' }, { status: 400 });
            if (!overrides.hiddenEventIds.includes(body.id)) overrides.hiddenEventIds.push(body.id);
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
        const redis = Redis.fromEnv();
        const overrides = await getOverrides(redis);

        if (body.action === 'delete-custom') {
            overrides.customEvents = overrides.customEvents.filter((event) => event.id !== body.id);
        } else if (body.action === 'restore') {
            delete overrides.modifiedEvents[body.id];
        } else if (body.action === 'unhide') {
            overrides.hiddenEventIds = overrides.hiddenEventIds.filter((id) => id !== body.id);
        } else {
            return NextResponse.json({ error: 'Action invalide.' }, { status: 400 });
        }

        await redis.set(KEY, overrides);
        return NextResponse.json(overrides);
    } catch {
        return NextResponse.json({ error: 'Stockage des modifications indisponible.' }, { status: 503 });
    }
}
