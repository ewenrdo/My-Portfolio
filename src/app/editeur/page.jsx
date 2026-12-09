'use client';

import React, { useEffect, useMemo, useState } from 'react';
import BlockEditor from '../../assets/components/editeur/BlockEditor';
import EditorTopbar from '../../assets/components/editeur/EditorTopbar';
import FileSidebar from '../../assets/components/editeur/FileSidebar';
import LivePreview from '../../assets/components/editeur/LivePreview';
import PublishModal from '../../assets/components/editeur/PublishModal';
import SourceModal from '../../assets/components/editeur/SourceModal';
import { convertBlock, createBlock } from '../../lib/latex-blocks';
import {
    parseLatexDocument,
    serializeBlock,
    serializeLatex,
    serializeLatexDocument,
} from '../../lib/latex-parser';

const EMPTY_DOCUMENT = {
    preamble: '\\documentclass[11pt,a4paper]{article}\n\\usepackage{mathtex}\n\\begin{document}\n',
    blocks: [{ type: 'raw', label: 'Paragraphe', args: [], source: '\n' }],
    suffix: '\\end{document}\n',
    metadata: {
        title: 'Titre du cours',
        titleOriginal: 'Titre du cours',
        credits: '',
        creditsOriginal: '',
        items: [{ kind: 'title', location: 'body', command: 'docTitle', source: '\\docTitle{Titre du cours}', originalValue: 'Titre du cours', before: 0 }],
    },
};

function sortedFiles(files) {
    return [...files].sort((a, b) => a.path.localeCompare(b.path));
}

function getPackageNames(sources) {
    const packages = new Set();
    sources.forEach((source) => {
        const expression = /\\(?:usepackage|RequirePackage)(?:\[[^\]]*\])?\s*\{([^}]+)\}/g;
        let match;
        while ((match = expression.exec(source)) !== null) {
            match[1].split(',').forEach((name) => {
                const normalized = name.trim().replace(/\.sty$/i, '');
                if (/^[\w.-]+$/.test(normalized)) packages.add(normalized);
            });
        }
    });
    return [...packages];
}

function packageStylePath(name, styles, documentPath) {
    const matches = styles.filter((style) => style.path.split('/').pop().toLowerCase() === `${name}.sty`.toLowerCase());
    const directory = documentPath.split('/').slice(0, -1).join('/');
    return matches.sort((a, b) => {
        const aLocal = a.path.startsWith(`${directory}/`) ? 0 : 1;
        const bLocal = b.path.startsWith(`${directory}/`) ? 0 : 1;
        return aLocal - bLocal || a.path.localeCompare(b.path);
    })[0]?.path;
}

export default function Editeur() {
    const [files, setFiles] = useState([]);
    const [styleFiles, setStyleFiles] = useState([]);
    const [selectedPath, setSelectedPath] = useState('');
    const [document, setDocument] = useState({ preamble: '', blocks: [], suffix: '' });
    const [previewSources, setPreviewSources] = useState([]);
    const [originalContent, setOriginalContent] = useState('');
    const [currentSha, setCurrentSha] = useState('');
    const [mode, setMode] = useState('Cours');
    const [view, setView] = useState('split');
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [authEnabled, setAuthEnabled] = useState(false);
    const [authChecking, setAuthChecking] = useState(true);
    const [loginPassword, setLoginPassword] = useState('');
    const [loginError, setLoginError] = useState('');
    const [isLoggingIn, setIsLoggingIn] = useState(false);
    const [publishOpen, setPublishOpen] = useState(false);
    const [sourceOpen, setSourceOpen] = useState(false);
    const [commitMessage, setCommitMessage] = useState('');
    const [publishPassword, setPublishPassword] = useState('');
    const [rememberSession, setRememberSession] = useState(false);
    const [error, setError] = useState('');
    const [toast, setToast] = useState('');

    const content = useMemo(() => serializeLatexDocument(document), [document]);
    const dirty = Boolean(selectedPath) && content !== originalContent;
    const folders = useMemo(() => {
        const result = new Set();
        files.forEach(({ path }) => {
            const parts = path.split('/');
            parts.pop();
            for (let index = 1; index <= parts.length; index += 1) result.add(parts.slice(0, index).join('/'));
        });
        return result;
    }, [files]);

    useEffect(() => {
        if (!isAuthenticated) {
            setFiles([]);
            setStyleFiles([]);
            return undefined;
        }
        let cancelled = false;
        fetch('/api/latex/tree')
            .then(async (response) => {
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Impossible de charger les fichiers.');
                if (!cancelled) {
                    setFiles(sortedFiles(data.files || []));
                    setStyleFiles(data.styles || []);
                }
            })
            .catch((loadError) => {
                if (!cancelled) setError(loadError.message);
            });
        return () => { cancelled = true; };
    }, [isAuthenticated]);

    useEffect(() => {
        if (!selectedPath) {
            setPreviewSources([]);
            return undefined;
        }
        let cancelled = false;
        const directory = selectedPath.split('/').slice(0, -1).join('/');
        const directoryParts = directory ? directory.split('/') : [];
        const candidateDirectories = new Set(['']);
        directoryParts.forEach((_, index) => candidateDirectories.add(directoryParts.slice(0, index + 1).join('/')));
        const masterNames = new Set(['main.tex', 'master.tex', 'cours.tex', 'course.tex', 'index.tex']);
        const masterPaths = files
            .filter((file) => candidateDirectories.has(file.path.split('/').slice(0, -1).join('/'))
                && masterNames.has(file.path.split('/').pop().toLowerCase())
                && file.path !== selectedPath)
            .map((file) => file.path);

        async function loadPreviewSources() {
            const sources = [originalContent];
            const relatedDocuments = await Promise.all(masterPaths.map(async (path) => {
                try {
                    const response = await fetch(`/api/latex/file?path=${encodeURIComponent(path)}`);
                    if (!response.ok) return '';
                    return (await response.json()).content || '';
                } catch {
                    return '';
                }
            }));
            sources.push(...relatedDocuments.filter(Boolean));
            const loadedStyles = new Map();
            let packageNames = getPackageNames(sources);
            for (let depth = 0; depth < 3 && packageNames.length; depth += 1) {
                const paths = packageNames
                    .map((name) => packageStylePath(name, styleFiles, selectedPath))
                    .filter((path) => path && !loadedStyles.has(path));
                if (!paths.length) break;
                const results = await Promise.all(paths.map(async (path) => {
                    try {
                        const response = await fetch(`/api/latex/file?path=${encodeURIComponent(path)}`);
                        if (!response.ok) return [path, ''];
                        const data = await response.json();
                        return [path, data.content || ''];
                    } catch {
                        return [path, ''];
                    }
                }));
                results.forEach(([path, source]) => {
                    if (source) loadedStyles.set(path, source);
                });
                packageNames = getPackageNames([...loadedStyles.values()]);
            }
            if (!cancelled) setPreviewSources([...sources, ...loadedStyles.values()]);
        }

        setPreviewSources([originalContent]);
        loadPreviewSources();
        return () => { cancelled = true; };
    }, [files, originalContent, selectedPath, styleFiles]);

    useEffect(() => {
        function adaptWorkspace() {
            if (window.innerWidth <= 1100) {
                setSidebarOpen(false);
            }
            if (window.innerWidth <= 760) {
                setView((current) => current === 'split' ? 'editor' : current);
            }
        }
        adaptWorkspace();
        window.addEventListener('resize', adaptWorkspace);
        return () => window.removeEventListener('resize', adaptWorkspace);
    }, []);

    useEffect(() => {
        let cancelled = false;
        fetch('/api/latex/auth')
            .then((response) => response.json())
            .then((data) => {
                if (!cancelled) {
                    setAuthEnabled(data.enabled);
                    setIsAuthenticated(data.authenticated);
                    setAuthChecking(false);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setLoginError('Impossible de vérifier la session. Réessayez.');
                    setAuthChecking(false);
                }
            });
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        if (!isAuthenticated) return undefined;
        let cancelled = false;
        async function verifySession() {
            try {
                const response = await fetch('/api/latex/auth', { cache: 'no-store' });
                const data = await response.json();
                if (!cancelled && (!data.enabled || !data.authenticated)) {
                    setIsAuthenticated(false);
                    clearPrivateEditorState();
                }
            } catch {
                if (!cancelled) {
                    setIsAuthenticated(false);
                    clearPrivateEditorState();
                }
            }
        }
        const interval = window.setInterval(verifySession, 60_000);
        window.addEventListener('focus', verifySession);
        return () => {
            cancelled = true;
            window.clearInterval(interval);
            window.removeEventListener('focus', verifySession);
        };
    }, [isAuthenticated]);

    useEffect(() => {
        if (!toast) return undefined;
        const timeout = window.setTimeout(() => setToast(''), 4000);
        return () => window.clearTimeout(timeout);
    }, [toast]);

    async function openFile(filePath) {
        if (!filePath) return;
        if (dirty && !window.confirm('Les modifications non publiées seront perdues. Ouvrir un autre fichier ?')) return;
        setIsLoading(true);
        setError('');
        setToast('');
        try {
            const response = await fetch(`/api/latex/file?path=${encodeURIComponent(filePath)}`);
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Impossible de charger ce fichier.');
            setSelectedPath(data.path);
            setCurrentSha(data.sha);
            setOriginalContent(data.content);
            setDocument(parseLatexDocument(data.content));
            if (window.innerWidth <= 1100) setSidebarOpen(false);
        } catch (loadError) {
            setError(loadError.message);
        } finally {
            setIsLoading(false);
        }

        async function login(event) {
            event.preventDefault();
            setIsLoggingIn(true);
            setLoginError('');
            try {
                const response = await fetch('/api/latex/auth', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ password: loginPassword }),
                });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Mot de passe incorrect.');
                setLoginPassword('');
                setIsAuthenticated(true);
            } catch (loginFailure) {
                setLoginError(loginFailure.message || 'Connexion impossible. Réessayez.');
            } finally {
                setIsLoggingIn(false);
            }
        }

        function clearPrivateEditorState() {
            setFiles([]);
            setStyleFiles([]);
            setSelectedPath('');
            setDocument(EMPTY_DOCUMENT);
            setPreviewSources([]);
            setOriginalContent('');
            setCurrentSha('');
            setPublishOpen(false);
            setSourceOpen(false);
        }
    }

    function openNewFile(filePath) {
        const parent = filePath.split('/').slice(0, -1).join('/');
        if (!folders.has(parent) || !filePath.toLowerCase().endsWith('.tex')) {
            setError('Choisissez un dossier existant et un nom de fichier .tex valide.');
            return;
        }
        if (files.some((file) => file.path === filePath)) {
            setError('Ce fichier existe déjà dans le dépôt.');
            return;
        }
        if (dirty && !window.confirm('Les modifications non publiées seront perdues. Créer un nouveau fichier ?')) return;
        setSelectedPath(filePath);
        setCurrentSha('');
        setOriginalContent('');
        setDocument(EMPTY_DOCUMENT);
        if (window.innerWidth <= 1100) setSidebarOpen(false);
        setView('split');
        setError('');
        setToast('Nouveau document prêt à être publié.');
    }

    function updateBlock(index, updatedBlock) {
        setDocument((current) => ({
            ...current,
            blocks: current.blocks.map((block, blockIndex) => {
                if (blockIndex !== index) return block;
                const changed = { ...updatedBlock, changed: true };
                return { ...changed, source: serializeBlock(changed) };
            }),
        }));
    }

    function updateRawBlock(index, source) {
        setDocument((current) => ({
            ...current,
            blocks: current.blocks.map((block, blockIndex) => blockIndex === index ? { ...block, source } : block),
        }));
    }

    function insertBlock(index, type = 'paragraph', initialValue = '') {
        const block = createBlock(type);
        if (initialValue && block.type === 'raw') block.source = initialValue;
        setDocument((current) => ({
            ...current,
            blocks: [...current.blocks.slice(0, index), block, ...current.blocks.slice(index)],
        }));
    }

    function updateDocumentMetadata(key, value) {
        setDocument((current) => ({
            ...current,
            metadata: { ...(current.metadata || {}), [key]: value },
        }));
    }

    function moveBlock(from, toOrDirection, absolute = false) {
        setDocument((current) => {
            const to = absolute ? toOrDirection : from + toOrDirection;
            if (from < 0 || from >= current.blocks.length || to < 0 || to >= current.blocks.length || from === to) return current;
            const blocks = [...current.blocks];
            const [moved] = blocks.splice(from, 1);
            blocks.splice(to, 0, moved);
            return { ...current, blocks };
        });
    }

    function duplicateBlock(index) {
        setDocument((current) => {
            const block = current.blocks[index];
            const duplicate = { ...block, args: [...(block.args || [])], source: block.source, changed: Boolean(block.changed) };
            return { ...current, blocks: [...current.blocks.slice(0, index + 1), duplicate, ...current.blocks.slice(index + 1)] };
        });
    }

    function transformBlock(index, type) {
        setDocument((current) => ({
            ...current,
            blocks: current.blocks.map((block, blockIndex) => blockIndex === index ? convertBlock(block, type) : block),
        }));
    }

    function deleteBlock(index) {
        setDocument((current) => ({ ...current, blocks: current.blocks.filter((_, blockIndex) => blockIndex !== index) }));
    }

    async function publish() {
        if (!selectedPath || !dirty || !commitMessage.trim()) return;
        setIsSaving(true);
        setError('');
        try {
            let authenticated = isAuthenticated;
            if (!authenticated) {
                const loginResponse = await fetch('/api/latex/auth', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ password: publishPassword, remember: rememberSession }),
                });
                const loginData = await loginResponse.json();
                if (!loginResponse.ok) throw new Error(loginData.error || 'Mot de passe incorrect.');
                authenticated = true;
                setIsAuthenticated(true);
            }

            const response = await fetch('/api/latex/file', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    path: selectedPath,
                    content,
                    sha: currentSha || undefined,
                    message: commitMessage.trim(),
                }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'La publication a échoué.');
            setCurrentSha(data.sha);
            setOriginalContent(content);
            setPublishOpen(false);
            setPublishPassword('');
            setCommitMessage('');
            setIsAuthenticated(authenticated);
            setToast('Document publié sur GitHub.');
            setFiles((current) => sortedFiles([
                ...current.filter((file) => file.path !== selectedPath),
                { path: selectedPath, sha: data.sha },
            ]));
        } catch (publishError) {
            setError(publishError.message);
        } finally {
            setIsSaving(false);
        }
    }

    function requestPublish() {
        setError('');
        setPublishPassword('');
        setRememberSession(false);
        setCommitMessage(`Mise à jour de ${selectedPath.split('/').pop()}`);
        setPublishOpen(true);
    }

    async function logout() {
        try {
            await fetch('/api/latex/auth', { method: 'DELETE' });
        } finally {
            setIsAuthenticated(false);
            clearPrivateEditorState();
            setToast('Session de publication fermée.');
        }
    }

    const publishPreview = document.blocks
        .map((block) => block.type === 'raw' ? block.source.trim() : `${block.label}: ${block.args?.[0] || ''}`)
        .filter(Boolean)
        .slice(-8)
        .join('\n')
        .slice(-650);

    if (authChecking) {
        return (
            <div className="latex-workspace">
                <div className="latex-auth-gate">
                    <div className="latex-auth-card" role="status">
                        <span className="latex-brand-mark">∑</span>
                        <span className="latex-modal-kicker">MATH TEX STUDIO</span>
                        <p><i className="fas fa-circle-notch fa-spin" aria-hidden="true" /> Vérification de l’accès…</p>
                    </div>
                </div>
            </div>
        );
    }

    if (!isAuthenticated) {
        return (
            <div className="latex-workspace">
                <main className="latex-auth-gate">
                    <form className="latex-auth-card" onSubmit={login}>
                        <span className="latex-brand-mark" aria-hidden="true">∑</span>
                        <span className="latex-modal-kicker">MATH TEX STUDIO</span>
                        <h1>Accès à l’éditeur</h1>
                        <p>Cette interface est réservée aux personnes autorisées. Entrez le mot de passe pour continuer.</p>
                        {authEnabled ? (
                            <>
                                <label htmlFor="latex-access-password">Mot de passe</label>
                                <input
                                    id="latex-access-password"
                                    type="password"
                                    autoComplete="current-password"
                                    value={loginPassword}
                                    onChange={(event) => setLoginPassword(event.target.value)}
                                    required
                                    autoFocus
                                />
                                {loginError && <div className="latex-modal-error" role="alert">{loginError}</div>}
                                <button type="submit" className="latex-publish-button" disabled={isLoggingIn || !loginPassword}>
                                    {isLoggingIn ? 'Vérification…' : 'Se connecter'}
                                </button>
                            </>
                        ) : (
                            <div className="latex-modal-error" role="alert">
                                L’accès n’est pas configuré. Ajoutez un secret `LATEX_EDITOR_PASSWORD` d’au moins 24 caractères dans les variables d’environnement du serveur.
                            </div>
                        )}
                    </form>
                </main>
            </div>
        );
    }

    return (
        <div className={`latex-workspace ${sidebarOpen ? 'has-sidebar' : ''}`}>
            <FileSidebar
                open={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                files={files}
                selectedPath={selectedPath}
                onSelect={openFile}
                mode={mode}
                onModeChange={setMode}
                onCreateFile={openNewFile}
            />
            <div className="latex-workspace-main">
                <EditorTopbar
                    path={selectedPath}
                    dirty={dirty}
                    sidebarOpen={sidebarOpen}
                    onToggleSidebar={() => setSidebarOpen((open) => !open)}
                    view={view}
                    onViewChange={setView}
                    onPublish={requestPublish}
                    canPublish={Boolean(selectedPath && dirty)}
                    isSaving={isSaving}
                    onShowSource={() => setSourceOpen(true)}
                    isAuthenticated={isAuthenticated}
                    onLogout={logout}
                    credits={{
                        credits: document.metadata?.credits || '',
                        licenseUrl: document.metadata?.licenseUrl || '',
                    }}
                    onCreditsChange={(value) => setDocument((current) => ({
                        ...current,
                        metadata: {
                            ...(current.metadata || {}),
                            credits: value.credits,
                            licenseUrl: value.licenseUrl,
                        },
                    }))}
                />
                <main className={`latex-workspace-content view-${view}`} aria-label="Espace de rédaction">
                    {error && <div className="latex-workspace-error" role="alert">{error}<button type="button" onClick={() => setError('')}>×</button></div>}
                    {!selectedPath ? (
                        <section className="latex-workspace-welcome">
                            <span className="latex-welcome-icon">∑</span>
                            <span className="latex-modal-kicker">MATH TEX STUDIO</span>
                            <h1>Vos cours, en toute clarté.</h1>
                            <p>Choisissez un document dans l’explorateur ou créez un nouveau cours pour commencer.</p>
                            <button type="button" className="latex-publish-button" onClick={() => setSidebarOpen(true)}>Ouvrir l’explorateur</button>
                        </section>
                    ) : isLoading ? (
                        <div className="latex-loading-state"><i className="fas fa-circle-notch fa-spin" /> Chargement du document…</div>
                    ) : (
                        <div className={`latex-workspace-columns ${sidebarOpen ? 'sidebar-visible' : ''}`}>
                            <BlockEditor
                                blocks={document.blocks}
                                title={document.metadata?.title || ''}
                                onTitleChange={(value) => updateDocumentMetadata('title', value)}
                                view={view}
                                onUpdateBlock={updateBlock}
                                onUpdateRawBlock={updateRawBlock}
                                onInsertBlock={insertBlock}
                                onMoveBlock={moveBlock}
                                onDuplicateBlock={duplicateBlock}
                                onTransformBlock={transformBlock}
                                onDeleteBlock={deleteBlock}
                            />
                            <LivePreview
                                blocks={document.blocks}
                                view={view}
                                sources={[content, ...previewSources.slice(1)]}
                                path={selectedPath}
                                title={document.metadata?.title || ''}
                                credits={document.metadata?.credits || ''}
                                licenseUrl={document.metadata?.licenseUrl || ''}
                            />
                        </div>
                    )}
                </main>
            </div>
            {toast && <div className="latex-toast" role="status"><i className="fas fa-circle-check" aria-hidden="true" />{toast}</div>}
            <PublishModal
                open={publishOpen}
                path={selectedPath}
                preview={publishPreview}
                commitMessage={commitMessage}
                onCommitMessageChange={setCommitMessage}
                authenticated={isAuthenticated}
                authEnabled={authEnabled}
                credential={publishPassword}
                onPasswordChange={setPublishPassword}
                remember={rememberSession}
                onRememberChange={setRememberSession}
                loading={isSaving}
                error={error}
                onClose={() => { setPublishOpen(false); setError(''); }}
                onConfirm={publish}
            />
            {sourceOpen && <SourceModal source={content} onClose={() => setSourceOpen(false)} />}
        </div>
    );
}
