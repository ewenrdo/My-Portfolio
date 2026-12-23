import { NextResponse } from 'next/server';
import { ICS_SOURCES } from '../../../lib/timetable';

export async function GET(request) {
    const url = new URL(request.url).searchParams.get('url');
    if (!ICS_SOURCES.includes(url)) {
        return NextResponse.json({ error: 'Source de calendrier non autorisée.' }, { status: 400 });
    }

    try {
        const response = await fetch(url, { next: { revalidate: 21600 } });
        if (!response.ok) {
            return NextResponse.json({ error: 'Impossible de charger le calendrier.' }, { status: 502 });
        }
        return new Response(await response.text(), {
            headers: {
                'Cache-Control': 'public, max-age=21600, s-maxage=21600, stale-while-revalidate=3600',
                'Content-Type': 'text/calendar; charset=utf-8',
            },
        });
    } catch {
        return NextResponse.json({ error: 'Impossible de charger le calendrier.' }, { status: 502 });
    }
}
