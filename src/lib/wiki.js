import { Redis } from '@upstash/redis';

export const WIKI_NOTES_KEY = 'wiki:notes';

export function getWikiRedis() {
    const url = process.env.STORAGE_KV_REST_API_URL
        || process.env.KV_REST_API_URL
        || process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.STORAGE_KV_REST_API_TOKEN
        || process.env.KV_REST_API_TOKEN
        || process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) throw new Error('Redis environment variables missing');
    return new Redis({ url, token });
}

export async function getWikiNotes(redis = getWikiRedis()) {
    const notes = await redis.get(WIKI_NOTES_KEY);
    return Array.isArray(notes) ? notes : [];
}
