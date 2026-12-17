import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isAdminRequest } from '../../../../lib/admin-auth';
import { EMPTY_OVERRIDES, getRedis, PENDING_KEY } from '../../../../lib/proposals';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    try {
        const { id, action } = await request.json();
        if (typeof id !== 'string' || !id || id.length > 300 || !['approve', 'reject'].includes(action)) {
            return NextResponse.json({ error: 'Action invalide.' }, { status: 400 });
        }

        const result = await getRedis().eval(
            `local pending = cjson.decode(redis.call('GET', KEYS[1]) or '[]')
             local index = nil
             local proposal = nil
             for i, item in ipairs(pending) do
               if item.id == ARGV[1] then index = i; proposal = item; break end
             end
             if not index then return {-1} end
             local overrides = cjson.decode(redis.call('GET', KEYS[2]) or ARGV[4])
             overrides.customEvents = overrides.customEvents or {}
             overrides.modifiedEvents = overrides.modifiedEvents or {}
             overrides.hiddenEventIds = overrides.hiddenEventIds or {}
             overrides.cancelledEventIds = overrides.cancelledEventIds or {}
             if ARGV[2] == 'approve' then
               local event = {
                courseCode = proposal.courseCode,
                title = proposal.title,
                start = proposal.start,
                ['end'] = proposal['end'],
                location = proposal.location,
                description = proposal.description
              }

               if proposal.type == 'modify' and proposal.targetEventId then
                 overrides.modifiedEvents[proposal.targetEventId] = event
               else
                 event.id = ARGV[3]
                 table.insert(overrides.customEvents, event)
               end
             end
             table.remove(pending, index)
             local encodedPending = #pending == 0 and '[]' or cjson.encode(pending)
             local encodedOverrides = cjson.encode(overrides)
             for _, key in ipairs({'customEvents', 'hiddenEventIds', 'cancelledEventIds'}) do
               encodedOverrides = string.gsub(encodedOverrides, '"' .. key .. '":%{%}', '"' .. key .. '":[]')
             end
             redis.call('SET', KEYS[1], encodedPending)
             redis.call('SET', KEYS[2], encodedOverrides)
             return {encodedPending, encodedOverrides}`,
            [PENDING_KEY, 'timetable:overrides'],
            [id, action, `custom-${randomUUID()}`, JSON.stringify(EMPTY_OVERRIDES)],
        );
        if (result?.[0] === -1) return NextResponse.json({ error: 'Proposition introuvable.' }, { status: 404 });

        return NextResponse.json({
            pending: result[0],
            overrides: result[1],
        }, { headers: { 'Cache-Control': 'no-store' } });
    } catch {
        return NextResponse.json({ error: 'Impossible de traiter la proposition.' }, { status: 503 });
    }
}
