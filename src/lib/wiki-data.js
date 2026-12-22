export const WIKI_CATEGORIES = [
    'Notes',
    'Objectifs',
    'Écriture',
    'À voir / À apprendre',
    'Culture',
    'Réflexions',
    'Nutrition',
];

export function validateWikiNote(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 160) return null;
    if (typeof body.content !== 'string' || body.content.length > 50000) return null;
    if (!WIKI_CATEGORIES.includes(body.category)) return null;
    if (typeof body.isPrivate !== 'boolean') return null;

    let visitMeta;
    if (body.visitMeta !== undefined && body.visitMeta !== null) {
        const { location, externalUrl, status } = body.visitMeta;
        if (typeof location !== 'string' || location.length > 200
            || (externalUrl !== undefined && externalUrl !== '' && !isValidExternalUrl(externalUrl))
            || !['to_visit', 'visited'].includes(status)) return null;
        visitMeta = { location, externalUrl: externalUrl || '', status };
    }

    return {
        title: body.title.trim(),
        content: body.content,
        category: body.category,
        isPrivate: body.isPrivate,
        ...(visitMeta ? { visitMeta } : {}),
    };
}

function isValidExternalUrl(value) {
    if (typeof value !== 'string' || value.length > 2048) return false;
    try {
        return ['http:', 'https:'].includes(new URL(value).protocol);
    } catch {
        return false;
    }
}
