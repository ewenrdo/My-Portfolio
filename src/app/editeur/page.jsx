'use client';

import React, { useEffect, useMemo, useState } from 'react';
import DockNav from '../../assets/components/DockNav';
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
    blocks: [{ type: 'docTitle', command: 'docTitle', label: 'Titre du document', args: ['Titre du cours'], source: '\\docTitle{Titre du cours}', changed: true }, { type: 'raw', label: 'Paragraphe', args: [], source: '\n' }],
    suffix: '\\end{document}\n',
};

function sortedFiles(files) {
    return [...files].sort((a, b) => a.path.localeCompare(b.path));
}

export default function Editeur() {
    const [files, setFiles] = useState([]);
    const [selectedPath, setSelectedPath] = useState('');
    const [document, setDocument] = useState({ preamble: '', blocks: [], suffix: '' });
    const [originalContent, setOriginalContent] = useState('');
    const [currentSha, setCurrentSha] = useState('');
    const [mode, setMode] = useState('Cours');
    const [view, setView] = useState('split');
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [authEnabled, setAuthEnabled] = useState(false);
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
        let cancelled = false;
        fetch('/api/latex/tree')
            .then(async (response) => {
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Impossible de charger les fichiers.');
                if (!cancelled) setFiles(sortedFiles(data.files || []));
            })
            .catch((loadError) => {
                if (!cancelled) setError(loadError.message);
            });
        return () => { cancelled = true; };
    }, []);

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
                }
            })
            .catch(() => {
                if (!cancelled) setError('Impossible de vérifier la session de publication.');
            });
        return () => { cancelled = true; };
    }, []);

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

    function insertBlock(index, type = 'paragraph') {
        setDocument((current) => ({
            ...current,
            blocks: [...current.blocks.slice(0, index), createBlock(type), ...current.blocks.slice(index)],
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
        await fetch('/api/latex/auth', { method: 'DELETE' });
        setIsAuthenticated(false);
        setToast('Session de publication fermée.');
    }

    const publishPreview = document.blocks
        .map((block) => block.type === 'raw' ? block.source.trim() : `${block.label}: ${block.args?.[0] || ''}`)
        .filter(Boolean)
        .slice(-8)
        .join('\n')
        .slice(-650);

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
                                view={view}
                                onUpdateBlock={updateBlock}
                                onUpdateRawBlock={updateRawBlock}
                                onInsertBlock={insertBlock}
                                onMoveBlock={moveBlock}
                                onDuplicateBlock={duplicateBlock}
                                onTransformBlock={transformBlock}
                                onDeleteBlock={deleteBlock}
                            />
                            <LivePreview blocks={document.blocks} view={view} />
                        </div>
                    )}
                </main>
            </div>
            <DockNav />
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
