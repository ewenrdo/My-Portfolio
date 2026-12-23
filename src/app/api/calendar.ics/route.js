import { Redis } from '@upstash/redis';
import courses from '../../../assets/courses.json';
import {
    FUSION_ICS_SOURCE,
    MATH_GROUP_SOURCES,
    mergeEvents,
    parseActiveGroups,
    parseIcs,
} from '../../../lib/timetable';

const EMPTY_OVERRIDES = { customEvents: [], modifiedEvents: {}, hiddenEventIds: [], cancelledEventIds: [] };
const PARIS_TIMEZONE = [
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Paris',
    'X-LIC-LOCATION:Europe/Paris',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0200',
    'TZNAME:CEST',
    'DTSTART:19960331T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'TZNAME:CET',
    'DTSTART:19961027T030000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'END:STANDARD',
    'END:VTIMEZONE',
];

export const dynamic = 'force-dynamic';

function getRedis() {
    const url = process.env.STORAGE_KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.STORAGE_KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) throw new Error('Redis environment variables missing');
    return new Redis({ url, token });
}

async function getOverrides() {
    const stored = await getRedis().get('timetable:overrides');
    const data = stored && typeof stored === 'object' ? stored : {};
    return {
        ...EMPTY_OVERRIDES,
        ...data,
        customEvents: Array.isArray(data.customEvents)
            ? data.customEvents.filter((event) => event && typeof event === 'object' && typeof event.start === 'string')
            : [],
        modifiedEvents: data.modifiedEvents && !Array.isArray(data.modifiedEvents) && typeof data.modifiedEvents === 'object'
            ? Object.fromEntries(Object.entries(data.modifiedEvents).filter(([, event]) => event && typeof event === 'object'))
            : {},
        hiddenEventIds: Array.isArray(data.hiddenEventIds)
            ? data.hiddenEventIds.filter((id) => typeof id === 'string' && /_\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(id))
            : [],
        cancelledEventIds: Array.isArray(data.cancelledEventIds)
            ? data.cancelledEventIds.filter((id) => typeof id === 'string')
            : [],
    };
}

function parseIcsDate(value) {
    const match = value?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?Z?$/);
    if (!match) return null;
    const [, year, month, day, hours, minutes, seconds = '0'] = match;
    return new Date(Number(year), Number(month) - 1, Number(day), Number(hours), Number(minutes), Number(seconds));
}

function getEventBounds(events, customEvents) {
    const dates = events.flatMap((event) => {
        const until = event.rrule?.match(/UNTIL=([^;]+)/)?.[1];
        return [event.start, parseIcsDate(until)].filter(Boolean);
    });
    dates.push(...customEvents.map((event) => new Date(event.start)).filter((date) => !Number.isNaN(date.getTime())));

    if (!dates.length) return null;
    const start = new Date(dates.reduce((minimum, date) => Math.min(minimum, date.getTime()), Infinity));
    const end = new Date(dates.reduce((maximum, date) => Math.max(maximum, date.getTime()), -Infinity));
    if (events.some((event) => event.rrule && !event.rrule.includes('UNTIL='))) {
        const horizon = new Date();
        horizon.setFullYear(horizon.getFullYear() + 1);
        if (horizon > end) end.setTime(horizon.getTime());
    }
    return { start, end };
}

function getMonday(date) {
    const monday = new Date(date);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    monday.setHours(0, 0, 0, 0);
    return monday;
}

function formatDateTime(date) {
    const pad = (value) => String(value).padStart(2, '0');
    return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function formatUtcDateTime(date) {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeText(value) {
    return String(value || '')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .replace(/\\/g, '\\\\')
        .replace(/\r\n|\r|\n/g, '\\n')
        .replace(/,/g, '\\,')
        .replace(/;/g, '\\;');
}

function foldLine(line) {
    let output = '';
    let current = '';
    let bytes = 0;
    for (const character of line) {
        const characterBytes = Buffer.byteLength(character, 'utf8');
        if (bytes + characterBytes > 75) {
            output += `${current}\r\n `;
            current = character;
            bytes = 1 + characterBytes;
        } else {
            current += character;
            bytes += characterBytes;
        }
    }
    return output + current;
}

function serializeCalendar(events) {
    const timestamp = formatUtcDateTime(new Date());
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Ewen Rodrigues de Oliveira//Emploi du temps//FR',
        'CALSCALE:GREGORIAN',
        'X-PUBLISHED-TTL:PT1H',
        'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
        ...PARIS_TIMEZONE,
    ];
    events.forEach((event) => {
        lines.push(
            'BEGIN:VEVENT',
            `UID:${encodeURIComponent(event.occurrenceId)}@ewenrdo.fr`,
            `DTSTAMP:${timestamp}`,
            `DTSTART;TZID=Europe/Paris:${formatDateTime(event.start)}`,
            `DTEND;TZID=Europe/Paris:${formatDateTime(event.end)}`,
            `SUMMARY:${escapeText(event.title)}`,
        );
        if (event.location) lines.push(`LOCATION:${escapeText(event.location)}`);
        if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
        lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

export async function GET(request) {
    try {
        const params = new URL(request.url).searchParams;
        const requestedCourses = params.get('courses');
        const courseCodes = requestedCourses === null
            ? null
            : new Set(requestedCourses.split(',').filter((code) => courses.some((course) => course.code === code)));
        const activeCodes = courseCodes ? [...courseCodes] : courses.map((course) => course.code);
        const activeGroups = parseActiveGroups(params.get('groups'));
        const includeLo6Group2 = activeCodes.includes('LO6') && activeGroups.LO6?.includes(2);
        const sources = [
            fetch(FUSION_ICS_SOURCE, { next: { revalidate: 1800 } }).then(async (response) => {
                if (!response.ok) throw new Error('Calendar source unavailable');
                return parseIcs(await response.text(), courses, {
                    excludeCourseCodes: [
                        ...Object.keys(MATH_GROUP_SOURCES).filter((code) => code !== 'LO6'),
                        ...(includeLo6Group2 ? [] : ['LO6']),
                    ],
                    courseGroups: includeLo6Group2 ? { LO6: 2 } : {},
                });
            }),
            ...activeCodes.flatMap((code) => Object.entries(MATH_GROUP_SOURCES[code] || {})
                .filter(([group]) => activeGroups[code]?.includes(Number(group)))
                .filter(([, url]) => Boolean(url))
                .map(([group, url]) => fetch(url, { next: { revalidate: 1800 } }).then(async (response) => {
                    if (!response.ok) throw new Error('Calendar source unavailable');
                    return parseIcs(await response.text(), courses, { courseCode: code, courseGroup: Number(group) });
                }))),
        ];
        const [calendarSets, overrides] = await Promise.all([
            Promise.all(sources),
            getOverrides(),
        ]);
        const baseEvents = calendarSets.flat();
        const bounds = getEventBounds(baseEvents, overrides.customEvents);
        const cancelledIds = new Set(overrides.cancelledEventIds);
        const events = [];

        if (bounds) {
            const weekEnd = getMonday(bounds.end);
            for (let weekStart = getMonday(bounds.start); weekStart <= weekEnd; weekStart.setDate(weekStart.getDate() + 7)) {
                const { events: occurrences } = mergeEvents(
                    baseEvents,
                    overrides,
                    weekStart,
                    courses.map((course) => course.code),
                    courses,
                    activeGroups,
                );
                events.push(...occurrences.filter((event) => (
                    !cancelledIds.has(event.occurrenceId)
                    && (!courseCodes || event.course?.alwaysDisplayed || courseCodes.has(event.course?.code))
                )));
            }
        }

        return new Response(serializeCalendar(events), {
            headers: {
                'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
                'Content-Disposition': 'inline; filename="edt.ics"',
                'Content-Type': 'text/calendar; charset=utf-8',
            },
        });
    } catch {
        return Response.json({ error: 'Impossible de générer le calendrier.' }, { status: 502 });
    }
}
