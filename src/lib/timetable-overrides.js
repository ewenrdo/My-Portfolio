import { Redis } from '@upstash/redis';
import { revalidateTag, unstable_cache } from 'next/cache';

export const OVERRIDES_KEY = 'timetable:overrides';
export const EMPTY_OVERRIDES = { customEvents: [], modifiedEvents: {}, hiddenEventIds: [], cancelledEventIds: [] };

export function getRedis() {
    const url = process.env.STORAGE_KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.STORAGE_KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) throw new Error('Redis environment variables missing');
    return new Redis({ url, token });
}

export async function getOverrides(redis = getRedis()) {
    const stored = await redis.get(OVERRIDES_KEY);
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

export const getCachedOverrides = unstable_cache(
    () => getOverrides(),
    ['timetable-overrides'],
    { revalidate: 60, tags: ['timetable-overrides'] },
);

export function invalidateOverridesCache() {
    revalidateTag('timetable-overrides');
}
