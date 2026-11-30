const OWNER = 'ewenrdo';
const REPO = 'dl-mathinfo-vault';
const API_URL = 'https://api.github.com';

export function isValidLatexPath(filePath) {
    return typeof filePath === 'string'
        && filePath.length > 0
        && filePath.length <= 1024
        && filePath.toLowerCase().endsWith('.tex')
        && !filePath.startsWith('/')
        && !filePath.includes('\\')
        && filePath.split('/').every((part) => part && part !== '.' && part !== '..');
}

export function isValidLatexStylePath(filePath) {
    return typeof filePath === 'string'
        && filePath.length > 0
        && filePath.length <= 1024
        && filePath.toLowerCase().endsWith('.sty')
        && !filePath.startsWith('/')
        && !filePath.includes('\\')
        && filePath.split('/').every((part) => part && part !== '.' && part !== '..');
}

export async function githubRequest(endpoint, options = {}) {
    const token = process.env.GITHUB_TOKEN;
    const headers = {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...options.headers,
    };

    return fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers,
        cache: 'no-store',
    });
}

export async function getDefaultBranch() {
    const response = await githubRequest(`/repos/${OWNER}/${REPO}`);
    if (!response.ok) return { response };

    const repository = await response.json();
    return { branch: repository.default_branch || 'main' };
}

export function githubErrorResponse(status) {
    if (status === 401 || status === 403) {
        return Response.json({ error: 'Authentification GitHub refusée ou quota API dépassé.' }, { status });
    }

    if (status === 404) {
        return Response.json({ error: 'Fichier ou dépôt introuvable.' }, { status: 404 });
    }

    if (status === 409) {
        return Response.json({ error: 'Conflit GitHub : le fichier a changé. Rechargez-le avant de réessayer.' }, { status: 409 });
    }

    return Response.json({ error: 'La requête GitHub a échoué.' }, { status: status >= 400 && status < 600 ? status : 502 });
}

export function contentsEndpoint(filePath) {
    const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
    return `/repos/${OWNER}/${REPO}/contents/${encodedPath}`;
}

export function componentStyleEndpoint(filePath, revision) {
    const componentPath = filePath.slice('components/'.length);
    const encodedPath = componentPath.split('/').map(encodeURIComponent).join('/');
    return `/repos/ewenrdo/mathtex-maker/contents/${encodedPath}?ref=${encodeURIComponent(revision)}`;
}
