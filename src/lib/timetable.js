export const ICS_SOURCES = [
    'https://edt.math.univ-paris-diderot.fr/data/fusionL3MI.ics',
];

const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const EMPTY_OVERRIDES = { customEvents: [], modifiedEvents: {}, hiddenEventIds: [], cancelledEventIds: [] };

export function normalizeText(value) {
    return String(value || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\b(cm|td|tp)\s*\d+\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function matchCourse(summary, courseList) {
    const normalizedSummary = normalizeText(summary);
    return courseList.find((course) => [
        ...(course.match || []),
        course.name,
        course.code,
    ].some((term) => {
        const normalizedTerm = normalizeText(term);
        return normalizedTerm && normalizedSummary.includes(normalizedTerm);
    })) || courseList.find((course) => course.code === 'DLMI');
}

function parseIcsDate(value) {
    const match = value?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?Z?$/);
    if (!match) return null;
    const [, year, month, day, hours, minutes, seconds = '0'] = match;
    return new Date(Number(year), Number(month) - 1, Number(day), Number(hours), Number(minutes), Number(seconds));
}

function occurrenceStartISO(date) {
    const pad = (value) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function parseIcs(ics, courseList) {
    const unfolded = ics.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
    const events = [];
    let current = null;

    unfolded.forEach((line) => {
        if (line === 'BEGIN:VEVENT') {
            current = {};
            return;
        }
        if (line === 'END:VEVENT') {
            const start = parseIcsDate(current?.start);
            const end = parseIcsDate(current?.end);
            if (start && end) {
                events.push({
                    ...current,
                    start,
                    end,
                    course: matchCourse(current.title, courseList),
                });
            }
            current = null;
            return;
        }
        if (!current) return;
        const separator = line.indexOf(':');
        if (separator < 0) return;
        const property = line.slice(0, separator).split(';')[0];
        const value = line.slice(separator + 1).replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';');
        if (property === 'UID') current.uid = value;
        if (property === 'SUMMARY') current.title = value;
        if (property === 'DTSTART') current.start = value;
        if (property === 'DTEND') current.end = value;
        if (property === 'RRULE') current.rrule = value;
        if (property === 'LOCATION') current.location = value;
        if (property === 'DESCRIPTION') current.description = value;
    });

    return events;
}

export function expandEvents(events, weekStart) {
    const weekEnd = new Date(weekStart.getTime() + 7 * 86400000);
    return events.flatMap((event) => {
        const weekdays = event.rrule?.match(/BYDAY=([^;]+)/)?.[1]?.split(',') || [];
        const until = parseIcsDate(event.rrule?.match(/UNTIL=([^;]+)/)?.[1]);
        const startsOn = (start) => start >= weekStart && start < weekEnd;
        const makeOccurrence = (start, end) => ({
            ...event,
            start,
            end,
            occurrenceId: `${event.uid || event.course.code}_${occurrenceStartISO(start)}`,
        });

        if (!weekdays.length) {
            return startsOn(event.start) ? [makeOccurrence(event.start, event.end)] : [];
        }

        return DAYS.flatMap((day, index) => {
            const date = new Date(weekStart);
            date.setDate(weekStart.getDate() + index);
            if (!weekdays.includes(day) || date < new Date(event.start.getFullYear(), event.start.getMonth(), event.start.getDate())) return [];
            const start = new Date(date);
            start.setHours(event.start.getHours(), event.start.getMinutes(), event.start.getSeconds(), 0);
            if (!startsOn(start) || (until && start > until)) return [];
            const end = new Date(start.getTime() + event.end.getTime() - event.start.getTime());
            return [makeOccurrence(start, end)];
        });
    }).sort((first, second) => first.start - second.start);
}

function localDate(value) {
    if (value instanceof Date) return value;
    if (typeof value !== 'string') return null;
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (match) {
        const [, year, month, day, hours, minutes, seconds = '0'] = match;
        return new Date(Number(year), Number(month) - 1, Number(day), Number(hours), Number(minutes), Number(seconds));
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

export function mergeEvents(events, overrides = EMPTY_OVERRIDES, weekStart, activeCodes, courseList) {
    const modifiedEvents = overrides.modifiedEvents || {};
    const hiddenIds = new Set(overrides.hiddenEventIds || []);
    const cancelledIds = new Set(overrides.cancelledEventIds || []);
    const expanded = expandEvents(events, weekStart);
    const hiddenEvents = [...hiddenIds].flatMap((occurrenceId) => {
        const separator = occurrenceId.lastIndexOf('_');
        if (separator < 0) return [];
        const uid = occurrenceId.slice(0, separator);
        const start = localDate(occurrenceId.slice(separator + 1));
        const event = events.find((item) => (item.uid || item.course.code) === uid);
        if (!event || Number.isNaN(start.getTime())) return [];
        if (event.rrule) {
            const weekdays = event.rrule.match(/BYDAY=([^;]+)/)?.[1]?.split(',') || [];
            if (!weekdays.includes(DAYS[(start.getDay() + 6) % 7]) || start < event.start) return [];
        } else if (start.getTime() !== event.start.getTime()) {
            return [];
        }
        return [{
            ...event,
            start,
            end: new Date(start.getTime() + event.end.getTime() - event.start.getTime()),
            occurrenceId,
        }];
    });
    const officialEvents = expanded
        .filter((event) => !hiddenIds.has(event.occurrenceId))
        .map((event) => {
            const modified = modifiedEvents[event.occurrenceId];
            if (!modified) return event;
            const originalEvent = {
                title: event.title,
                start: event.start,
                end: event.end,
                location: event.location,
                description: event.description,
            };
            const course = courseList.find((item) => item.code === modified.courseCode) || event.course;
            return {
                ...event,
                ...modified,
                course,
                start: localDate(modified.start) || event.start,
                end: localDate(modified.end) || event.end,
                originalEvent,
                isOverridden: true,
                isCancelled: cancelledIds.has(event.occurrenceId),
            };
        })
        .map((event) => cancelledIds.has(event.occurrenceId) ? { ...event, isCancelled: true } : event);
    const customEvents = (overrides.customEvents || []).flatMap((customEvent) => {
        const start = localDate(customEvent.start);
        const end = localDate(customEvent.end);
        if (!start || !end || start < weekStart || start >= new Date(weekStart.getTime() + 7 * 86400000)) return [];
        const course = courseList.find((item) => item.code === customEvent.courseCode)
            || courseList.find((item) => item.code === 'DLMI');
        return [{
            ...customEvent,
            start,
            end,
            course,
            occurrenceId: customEvent.id,
            isCustom: true,
        }];
    });
    const isActive = (event) => event.course?.alwaysDisplayed || activeCodes.includes(event.course?.code);
    return {
        events: [...officialEvents, ...customEvents]
            .filter(isActive)
            .sort((first, second) => first.start - second.start),
        hiddenEvents,
    };
}
