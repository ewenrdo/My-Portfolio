import { getDefaultBranch, githubErrorResponse, githubRequest } from '../../../../lib/latex-github.js';

export const runtime = 'nodejs';

export async function GET() {
    try {
        const { branch, response: branchResponse } = await getDefaultBranch();
        if (branchResponse) return githubErrorResponse(branchResponse.status);

        const treeResponse = await githubRequest(
            `/repos/ewenrdo/dl-mathinfo-vault/git/trees/${encodeURIComponent(branch)}?recursive=1`,
        );
        if (!treeResponse.ok) return githubErrorResponse(treeResponse.status);

        const tree = await treeResponse.json();
        return Response.json({
            branch,
            files: (tree.tree || [])
                .filter((entry) => entry.type === 'blob' && entry.path?.toLowerCase().endsWith('.tex'))
                .map(({ path, sha }) => ({ path, sha })),
            styles: (tree.tree || [])
                .filter((entry) => entry.type === 'blob' && entry.path?.toLowerCase().endsWith('.sty'))
                .map(({ path, sha }) => ({ path, sha })),
        }, {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        console.error('Erreur de chargement de l’arborescence LaTeX:', error);
        return Response.json({ error: 'Impossible de charger les fichiers LaTeX.' }, { status: 502 });
    }
}
