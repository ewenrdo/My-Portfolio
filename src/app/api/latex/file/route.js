import {
    contentsEndpoint,
    getDefaultBranch,
    githubErrorResponse,
    githubRequest,
    isValidLatexPath,
    isValidLatexStylePath,
} from '../../../../lib/latex-github.js';
import { hasEditorSession } from '../../../../lib/latex-auth.js';

export const runtime = 'nodejs';

export async function GET(request) {
    const filePath = new URL(request.url).searchParams.get('path');
    if (!isValidLatexPath(filePath) && !isValidLatexStylePath(filePath)) {
        return Response.json({ error: 'Chemin de fichier LaTeX invalide.' }, { status: 400 });
    }

    try {
        const { branch, response: branchResponse } = await getDefaultBranch();
        if (branchResponse) return githubErrorResponse(branchResponse.status);

        const response = await githubRequest(
            `${contentsEndpoint(filePath)}?ref=${encodeURIComponent(branch)}`,
        );
        if (!response.ok) return githubErrorResponse(response.status);

        const file = await response.json();
        if (file.type !== 'file' || typeof file.content !== 'string') {
            return Response.json({ error: 'Le chemin demandé ne correspond pas à un fichier.' }, { status: 404 });
        }

        return Response.json({
            path: file.path,
            content: Buffer.from(file.content, 'base64').toString('utf8'),
            sha: file.sha,
            branch,
        }, {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        console.error('Erreur de lecture du fichier LaTeX:', error);
        return Response.json({ error: 'Impossible de lire ce fichier LaTeX.' }, { status: 502 });
    }
}

export async function PUT(request) {
    if (!hasEditorSession(request)) {
        return Response.json({ error: 'Connectez-vous pour sauvegarder sur GitHub.' }, { status: 401 });
    }
    if (!process.env.GITHUB_TOKEN) {
        return Response.json({ error: 'La sauvegarde GitHub n’est pas configurée.' }, { status: 503 });
    }

    let payload;
    try {
        payload = await request.json();
    } catch {
        return Response.json({ error: 'Corps de requête JSON invalide.' }, { status: 400 });
    }

    const { path: filePath, content, sha, message } = payload || {};
    if (!isValidLatexPath(filePath) || typeof content !== 'string' || typeof message !== 'string' || !message.trim()) {
        return Response.json({ error: 'Chemin, contenu ou message de commit invalide.' }, { status: 400 });
    }
    if (sha !== undefined && (typeof sha !== 'string' || !sha)) {
        return Response.json({ error: 'SHA de fichier invalide.' }, { status: 400 });
    }

    try {
        const { branch, response: branchResponse } = await getDefaultBranch();
        if (branchResponse) return githubErrorResponse(branchResponse.status);

        const response = await githubRequest(contentsEndpoint(filePath), {
            method: 'PUT',
            body: JSON.stringify({
                message: message.trim(),
                content: Buffer.from(content, 'utf8').toString('base64'),
                ...(sha ? { sha } : {}),
                branch,
            }),
        });
        if (!response.ok) return githubErrorResponse(response.status);

        const result = await response.json();
        return Response.json({
            path: result.content.path,
            sha: result.content.sha,
            commit: result.commit.sha,
        });
    } catch (error) {
        console.error('Erreur de sauvegarde du fichier LaTeX:', error);
        return Response.json({ error: 'Impossible de sauvegarder ce fichier LaTeX.' }, { status: 502 });
    }
}
