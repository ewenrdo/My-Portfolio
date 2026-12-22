import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { WIKI_CATEGORIES, validateWikiNote } from '../../../lib/wiki-data';
import { getWikiNotes, getWikiRedis, WIKI_NOTES_KEY } from '../../../lib/wiki';
import { isWikiAuthenticated } from '../../../lib/wiki-auth';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'no-store' };
const unauthorized = () => NextResponse.json({ error: 'Authentification requise.' }, { status: 401, headers: noStore });

export async function GET(request) {
    const authenticated = isWikiAuthenticated(request);
    const visibility = new URL(request.url).searchParams.get('visibility');
    if (visibility && !['all', 'public', 'private'].includes(visibility)) {
        return NextResponse.json({ error: 'Filtre de visibilité invalide.' }, { status: 400, headers: noStore });
    }
    if (visibility === 'private' && !authenticated) return unauthorized();
    if (visibility === 'all' && !authenticated) return unauthorized();

    try {
        const notes = await getWikiNotes();
        const visibleNotes = notes.filter((note) => authenticated || note.isPrivate !== true);
        const filteredNotes = visibility === 'public'
            ? visibleNotes.filter((note) => note.isPrivate !== true)
            : visibility === 'private'
                ? visibleNotes.filter((note) => note.isPrivate === true)
                : visibleNotes;
        filteredNotes.sort((first, second) => Number(second.isPinned) - Number(first.isPinned)
            || new Date(second.updatedAt).getTime() - new Date(first.updatedAt).getTime());
        return NextResponse.json(filteredNotes, { headers: noStore });
    } catch {
        return NextResponse.json({ error: 'Notes indisponibles.' }, { status: 503, headers: noStore });
    }
}

export async function POST(request) {
    if (!isWikiAuthenticated(request)) return unauthorized();
    try {
        const body = await request.json();
        const note = validateWikiNote(body);
        if (!note) return NextResponse.json({ error: 'Note invalide.' }, { status: 400, headers: noStore });

        const redis = getWikiRedis();
        const notes = await getWikiNotes(redis);
        const now = new Date().toISOString();
        const createdNote = {
            ...note,
            id: randomUUID(),
            isPinned: false,
            createdAt: now,
            updatedAt: now,
        };
        await redis.set(WIKI_NOTES_KEY, [...notes, createdNote]);
        return NextResponse.json(createdNote, { status: 201, headers: noStore });
    } catch {
        return NextResponse.json({ error: 'Impossible de sauvegarder la note.' }, { status: 503, headers: noStore });
    }
}

export async function PUT(request) {
    if (!isWikiAuthenticated(request)) return unauthorized();
    try {
        const body = await request.json();
        const note = validateWikiNote(body);
        if (!note || typeof body.id !== 'string' || !body.id) {
            return NextResponse.json({ error: 'Note invalide.' }, { status: 400, headers: noStore });
        }

        const redis = getWikiRedis();
        const notes = await getWikiNotes(redis);
        const index = notes.findIndex((entry) => entry.id === body.id);
        if (index < 0) return NextResponse.json({ error: 'Note introuvable.' }, { status: 404, headers: noStore });
        const updatedNote = { ...notes[index], ...note, updatedAt: new Date().toISOString() };
        notes[index] = updatedNote;
        await redis.set(WIKI_NOTES_KEY, notes);
        return NextResponse.json(updatedNote, { headers: noStore });
    } catch {
        return NextResponse.json({ error: 'Impossible de modifier la note.' }, { status: 503, headers: noStore });
    }
}

export async function PATCH(request) {
    if (!isWikiAuthenticated(request)) return unauthorized();
    try {
        const body = await request.json();
        if (typeof body.id !== 'string' || !body.id || typeof body.isPinned !== 'boolean') {
            return NextResponse.json({ error: 'Action invalide.' }, { status: 400, headers: noStore });
        }

        const redis = getWikiRedis();
        const notes = await getWikiNotes(redis);
        const index = notes.findIndex((entry) => entry.id === body.id);
        if (index < 0) return NextResponse.json({ error: 'Note introuvable.' }, { status: 404, headers: noStore });
        notes[index] = { ...notes[index], isPinned: body.isPinned, updatedAt: new Date().toISOString() };
        await redis.set(WIKI_NOTES_KEY, notes);
        return NextResponse.json(notes[index], { headers: noStore });
    } catch {
        return NextResponse.json({ error: 'Impossible d’épingler la note.' }, { status: 503, headers: noStore });
    }
}

export async function DELETE(request) {
    if (!isWikiAuthenticated(request)) return unauthorized();
    try {
        const { id } = await request.json();
        if (typeof id !== 'string' || !id) {
            return NextResponse.json({ error: 'Identifiant invalide.' }, { status: 400, headers: noStore });
        }

        const redis = getWikiRedis();
        const notes = await getWikiNotes(redis);
        if (!notes.some((note) => note.id === id)) {
            return NextResponse.json({ error: 'Note introuvable.' }, { status: 404, headers: noStore });
        }
        await redis.set(WIKI_NOTES_KEY, notes.filter((note) => note.id !== id));
        return NextResponse.json({ success: true }, { headers: noStore });
    } catch {
        return NextResponse.json({ error: 'Impossible de supprimer la note.' }, { status: 503, headers: noStore });
    }
}
