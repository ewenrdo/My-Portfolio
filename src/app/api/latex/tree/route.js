import { getDefaultBranch, githubErrorResponse, githubRequest } from '../../../../lib/latex-github.js';
import { hasEditorSession } from '../../../../lib/latex-auth.js';

export const runtime = 'nodejs';

export async function GET(request) {
    if (!hasEditorSession(request)) {
        return Response.json({ error: 'Authentification requise pour accéder aux cours.' }, {
            status: 401,
            headers: { 'Cache-Control': 'no-store' },
        });
    }

    try {
        const { branch, response: branchResponse } = await getDefaultBranch();
        if (branchResponse) return githubErrorResponse(branchResponse.status);

        const treeResponse = await githubRequest(
            `/repos/ewenrdo/dl-mathinfo-vault/git/trees/${encodeURIComponent(branch)}?recursive=1`,
        );
        if (!treeResponse.ok) return githubErrorResponse(treeResponse.status);

        const tree = await treeResponse.json();
        const styles = (tree.tree || [])
            .filter((entry) => entry.type === 'blob' && entry.path?.toLowerCase().endsWith('.sty'))
            .map(({ path, sha }) => ({ path, sha }));
        const components = (tree.tree || []).find((entry) => entry.path === 'components' && entry.type === 'commit');
        if (components) {
            const componentTreeResponse = await githubRequest(
                `/repos/ewenrdo/mathtex-maker/git/trees/${encodeURIComponent(components.sha)}?recursive=1`,
            );
            if (!componentTreeResponse.ok) return githubErrorResponse(componentTreeResponse.status);
            const componentTree = await componentTreeResponse.json();
            styles.push(...(componentTree.tree || [])
                .filter((entry) => entry.type === 'blob' && entry.path?.toLowerCase().endsWith('.sty'))
                .map(({ path, sha }) => ({ path: `components/${path}`, sha })));
        }

        return Response.json({
            branch,
            files: (tree.tree || [])
                .filter((entry) => entry.type === 'blob' && entry.path?.toLowerCase().endsWith('.tex'))
                .map(({ path, sha }) => ({ path, sha })),
            styles,
        }, {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        console.error('Erreur de chargement de l’arborescence LaTeX:', error);
        return Response.json({ error: 'Impossible de charger les fichiers LaTeX.' }, { status: 502 });
    }
}
