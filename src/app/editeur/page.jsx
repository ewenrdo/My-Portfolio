'use client';

import React, { useEffect, useMemo, useState } from 'react';
import katex from 'katex';
import DockNav from '../../assets/components/DockNav';
import {
    commandArgumentCount,
    commandLabel,
    LATEX_KATEX_MACROS,
    parseLatex,
    serializeBlock,
    serializeLatex,
} from '../../lib/latex-parser';

const BLOCK_OPTIONS = [
    ['docTitle', 'Titre du document'],
    ['section', 'Section'],
    ['subsection', 'Sous-section'],
    ['subsubsection', 'Sous-sous-section'],
    ['courseEnd', 'Fin du cours'],
    ['definition', 'Définition'],
    ['disclaimer', 'Avertissement'],
    ['theorem', 'Théorème / propriété'],
    ['method', 'Méthode'],
    ['tip', 'Astuce'],
    ['example', 'Exemple'],
    ['cexample', 'Contre-exemple'],
    ['remark', 'Remarque'],
    ['reminder', 'Rappel'],
    ['ndlr', 'Note de rédaction'],
    ['problem', 'Problème'],
    ['attention', 'Attention'],
    ['illustration', 'Illustration'],
    ['vocabulary', 'Vocabulaire'],
    ['training', 'Application'],
    ['toTrain', 'Pour s’entraîner'],
    ['carreaux', 'Grille à carreaux'],
    ['lstlisting', 'Code'],
    ['itemize', 'Liste à puces'],
    ['enumerate', 'Liste numérotée'],
    ['raw', 'LaTeX brut / texte'],
];

function createBlock(command) {
    const count = commandArgumentCount(command);
    const args = Array.from({ length: count }, () => '');
    if (command === 'theorem') {
        args[0] = 'Théorème';
        args[2] = 'false';
    }

    const block = {
        type: command,
        command: command === 'raw' ? null : command,
        label: commandLabel(command),
        args,
        source: '',
    };
    if (command === 'raw') {
        block.source = '\n';
    } else {
        block.source = serializeBlock(block);
    }
    return block;
}

function renderMathPreview(text) {
    const parts = [];
    const expression = /(\$\$[\s\S]+?\$\$|\$[^$\n]+\$)/g;
    let start = 0;
    let match;

    while ((match = expression.exec(text)) !== null) {
        if (match.index > start) parts.push(text.slice(start, match.index));
        const formula = match[0].startsWith('$$')
            ? match[0].slice(2, -2)
            : match[0].slice(1, -1);
        try {
            parts.push(
                <span
                    className={match[0].startsWith('$$') ? 'latex-display-math' : ''}
                    key={`math-${match.index}`}
                    dangerouslySetInnerHTML={{
                        __html: katex.renderToString(formula, {
                            displayMode: match[0].startsWith('$$'),
                            macros: LATEX_KATEX_MACROS,
                            throwOnError: false,
                        }),
                    }}
                />,
            );
        } catch {
            parts.push(match[0]);
        }
        start = expression.lastIndex;
    }
    if (start < text.length) parts.push(text.slice(start));
    return parts;
}

function previewText(block) {
    if (block.type === 'raw') return '';
    if (block.type === 'theorem') return block.args?.[3] || '';
    if (['method', 'tip'].includes(block.type)) return block.args?.[1] || '';
    if (['itemize', 'enumerate', 'lstlisting'].includes(block.type)) return block.args?.[0] || '';
    return block.args?.[0] || '';
}

function blockTone(type) {
    if (['definition', 'toTrain'].includes(type)) return 'blue';
    if (['disclaimer', 'attention'].includes(type)) return 'pink';
    if (type === 'problem') return 'problem';
    if (['theorem', 'method', 'vocabulary'].includes(type)) return 'purple';
    if (['illustration', 'training', 'carreaux'].includes(type)) return 'green';
    if (type === 'remark') return 'orange';
    if (type === 'reminder') return 'yellow';
    if (type === 'tip') return 'green';
    if (['example', 'cexample'].includes(type)) return 'cyan';
    return 'neutral';
}

function blockHeading(block) {
    if (block.type === 'disclaimer') return 'ATTENTION :';
    if (block.type === 'tip') return `Astuce : ${block.args[0] || ''}`;
    if (block.type === 'theorem') {
        const admitted = block.args[2] === 'true'
            ? (block.args[0] === 'Propriété' ? ' (admise)' : ' (admis)')
            : '';
        return `${block.args[0] || 'Théorème'}${block.args[1] ? ` — ${block.args[1]}` : ''}${admitted}`;
    }
    if (block.type === 'method' && block.args[0]) return `Méthode — ${block.args[0]}`;
    return block.label;
}

function makeDocumentTree(files) {
    return [...files].sort((a, b) => a.path.localeCompare(b.path));
}

export default function Editeur() {
    const [files, setFiles] = useState([]);
    const [selectedPath, setSelectedPath] = useState('');
    const [currentSha, setCurrentSha] = useState('');
    const [originalContent, setOriginalContent] = useState('');
    const [blocks, setBlocks] = useState([]);
    const [mode, setMode] = useState('Cours');
    const [showCode, setShowCode] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [authEnabled, setAuthEnabled] = useState(false);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [authPassword, setAuthPassword] = useState('');
    const [authError, setAuthError] = useState('');
    const [authLoading, setAuthLoading] = useState(false);
    const [newPath, setNewPath] = useState('');
    const [blockToAdd, setBlockToAdd] = useState('section');
    const [confirmSave, setConfirmSave] = useState(false);
    const [commitMessage, setCommitMessage] = useState('');

    const content = useMemo(() => serializeLatex(blocks), [blocks]);
    const dirty = Boolean(selectedPath) && content !== originalContent;
    const folders = useMemo(() => {
        const paths = new Set();
        files.forEach(({ path }) => {
            const segments = path.split('/');
            segments.pop();
            for (let index = 1; index <= segments.length; index += 1) {
                paths.add(segments.slice(0, index).join('/'));
            }
        });
        return paths;
    }, [files]);

    useEffect(() => {
        let cancelled = false;
        fetch('/api/latex/tree')
            .then(async (response) => {
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Impossible de charger les fichiers.');
                if (!cancelled) setFiles(makeDocumentTree(data.files || []));
            })
            .catch((loadError) => {
                if (!cancelled) setError(loadError.message);
            });
        return () => { cancelled = true; };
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
                if (!cancelled) setAuthError('Impossible de vérifier la connexion.');
            });
        return () => { cancelled = true; };
    }, []);

    async function authenticate(event) {
        event.preventDefault();
        setAuthLoading(true);
        setAuthError('');
        try {
            const response = await fetch('/api/latex/auth', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password: authPassword }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Connexion impossible.');
            setAuthPassword('');
            setIsAuthenticated(true);
        } catch (loginError) {
            setAuthError(loginError.message);
        } finally {
            setAuthLoading(false);
        }
    }

    async function logout() {
        await fetch('/api/latex/auth', { method: 'DELETE' });
        setIsAuthenticated(false);
    }

    async function openFile(filePath) {
        if (!filePath) return;
        if (dirty && !window.confirm('Les modifications non sauvegardées seront perdues. Continuer ?')) return;

        setIsLoading(true);
        setError('');
        setNotice('');
        try {
            const response = await fetch(`/api/latex/file?path=${encodeURIComponent(filePath)}`);
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Impossible de charger le fichier.');
            setSelectedPath(data.path);
            setCurrentSha(data.sha);
            setOriginalContent(data.content);
            setBlocks(parseLatex(data.content));
        } catch (loadError) {
            setError(loadError.message);
        } finally {
            setIsLoading(false);
        }
    }

    function createFile(event) {
        event.preventDefault();
        const path = newPath.trim();
        const parent = path.split('/').slice(0, -1).join('/');
        if (!path.endsWith('.tex') || !folders.has(parent)) {
            setError('Choisissez un dossier existant et indiquez un nom de fichier se terminant par .tex.');
            return;
        }
        if (files.some((file) => file.path === path)) {
            setError('Ce fichier existe déjà.');
            return;
        }
        if (dirty && !window.confirm('Les modifications non sauvegardées seront perdues. Continuer ?')) return;

        setError('');
        setSelectedPath(path);
        setCurrentSha('');
        setOriginalContent('');
        setBlocks([]);
        setNewPath('');
        setNotice('Nouveau fichier prêt à être enregistré.');
    }

    function updateBlock(index, args) {
        setBlocks((current) => current.map((block, blockIndex) => {
            if (blockIndex !== index) return block;
            const updated = { ...block, args, changed: true };
            updated.source = serializeBlock(updated);
            return updated;
        }));
    }

    function updateRawBlock(index, source) {
        setBlocks((current) => current.map((block, blockIndex) => (
            blockIndex === index ? { ...block, source } : block
        )));
    }

    function insertBlock(index) {
        setBlocks((current) => [
            ...current.slice(0, index),
            createBlock(blockToAdd),
            ...current.slice(index),
        ]);
    }

    function moveBlock(index, direction) {
        setBlocks((current) => {
            const target = index + direction;
            if (target < 0 || target >= current.length) return current;
            const moved = [...current];
            [moved[index], moved[target]] = [moved[target], moved[index]];
            return moved;
        });
    }

    async function saveFile() {
        if (!selectedPath || !commitMessage.trim()) return;
        setIsSaving(true);
        setError('');
        setNotice('');
        try {
            const response = await fetch('/api/latex/file', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    path: selectedPath,
                    content,
                    sha: currentSha || undefined,
                    message: commitMessage,
                }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Échec de la sauvegarde.');
            setCurrentSha(data.sha);
            setOriginalContent(content);
            setConfirmSave(false);
            setCommitMessage('');
            setNotice('Fichier sauvegardé sur GitHub.');
            if (!files.some((file) => file.path === selectedPath)) {
                setFiles((current) => makeDocumentTree([...current, { path: selectedPath, sha: data.sha }]));
            } else {
                setFiles((current) => current.map((file) => (
                    file.path === selectedPath ? { ...file, sha: data.sha } : file
                )));
            }
        } catch (saveError) {
            setError(saveError.message);
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <div className="latex-editor-page">
            <main className="latex-editor-shell">
                <header className="latex-editor-intro">
                    <span className="latex-editor-kicker">Éditeur LaTeX</span>
                    <h1>Rédigez vos cours visuellement</h1>
                    <p>Modifiez les blocs de cours, prévisualisez les formules et sauvegardez directement sur GitHub.</p>
                </header>

                <section className="latex-editor-panel" aria-label="Éditeur de documents LaTeX">
                    <div className="latex-editor-toolbar">
                        <div className="latex-mode-tabs" role="tablist" aria-label="Type de document">
                            {['Cours', 'Livret', 'Exercices'].map((documentMode) => (
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={mode === documentMode}
                                    className={mode === documentMode ? 'is-active' : ''}
                                    disabled={documentMode !== 'Cours'}
                                    key={documentMode}
                                    onClick={() => setMode(documentMode)}
                                >
                                    {documentMode}{documentMode !== 'Cours' && <span>Bientôt</span>}
                                </button>
                            ))}
                        </div>
                        <div className="latex-file-picker">
                            <label htmlFor="latex-file">Fichier du dépôt</label>
                            <select
                                id="latex-file"
                                value={selectedPath}
                                onChange={(event) => openFile(event.target.value)}
                                disabled={isLoading}
                            >
                                <option value="">Sélectionner un fichier .tex</option>
                                {files.map((file) => (
                                    <option key={file.path} value={file.path}>{file.path}</option>
                                ))}
                            </select>
                        </div>
                        <button
                            type="button"
                            className="latex-save-button"
                            disabled={!selectedPath || !dirty || isSaving || !isAuthenticated}
                            onClick={() => {
                                setCommitMessage(`Mise à jour de ${selectedPath.split('/').pop()}`);
                                setConfirmSave(true);
                            }}
                        >
                            {isSaving ? 'Sauvegarde…' : 'Sauvegarder sur GitHub'}
                        </button>
                    </div>

                    <div className="latex-auth-row">
                        {isAuthenticated ? (
                            <>
                                <span className="latex-auth-status">Session éditeur protégée active</span>
                                <button type="button" className="latex-logout-button" onClick={logout}>Se déconnecter</button>
                            </>
                        ) : (
                            <form onSubmit={authenticate}>
                                <label htmlFor="latex-editor-password">Connexion requise pour sauvegarder</label>
                                <div>
                                    <input
                                        id="latex-editor-password"
                                        type="password"
                                        autoComplete="current-password"
                                        value={authPassword}
                                        onChange={(event) => setAuthPassword(event.target.value)}
                                        placeholder="Mot de passe de l’éditeur"
                                        disabled={!authEnabled || authLoading}
                                    />
                                    <button type="submit" disabled={!authEnabled || !authPassword || authLoading}>
                                        {authLoading ? 'Connexion…' : 'Se connecter'}
                                    </button>
                                </div>
                                {!authEnabled && <small>Authentification non configurée : définissez LATEX_EDITOR_PASSWORD sur Vercel (24 caractères minimum).</small>}
                                {authError && <small role="alert">{authError}</small>}
                            </form>
                        )}
                    </div>

                    <form className="latex-new-file" onSubmit={createFile}>
                        <label htmlFor="latex-new-path">Nouveau fichier dans un dossier existant</label>
                        <div>
                            <input
                                id="latex-new-path"
                                value={newPath}
                                onChange={(event) => setNewPath(event.target.value)}
                                placeholder="cours/analyse/nouveau-cours.tex"
                            />
                            <button type="submit" disabled={!newPath}>Créer</button>
                        </div>
                    </form>

                    <div className="latex-editor-options">
                        <label className="latex-code-toggle">
                            <input type="checkbox" checked={showCode} onChange={(event) => setShowCode(event.target.checked)} />
                            Aperçu code .tex
                        </label>
                        <label className="latex-add-picker">
                            Ajouter un bloc
                            <select value={blockToAdd} onChange={(event) => setBlockToAdd(event.target.value)}>
                                {BLOCK_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                    </div>

                    {error && <div className="latex-alert is-error" role="alert">{error}</div>}
                    {notice && <div className="latex-alert is-success" role="status">{notice}</div>}
                    {isLoading && <p className="latex-empty-state">Chargement du fichier…</p>}
                    {!isLoading && !selectedPath && <p className="latex-empty-state">Sélectionnez un fichier ou créez-en un dans un dossier existant.</p>}

                    {selectedPath && !isLoading && (
                        <>
                            <div className="latex-document-heading">
                                <div><span>Document</span><strong>{selectedPath}</strong></div>
                                {dirty && <span className="latex-unsaved-tag">Modifications non sauvegardées</span>}
                            </div>
                            {showCode ? (
                                <textarea
                                    className="latex-source-editor"
                                    aria-label="Code LaTeX généré"
                                    value={content}
                                    onChange={(event) => setBlocks(parseLatex(event.target.value))}
                                    spellCheck="false"
                                />
                            ) : (
                                <div className="latex-block-list">
                                    {blocks.map((block, index) => {
                                        const argCount = commandArgumentCount(block.command);
                                        const editable = block.type !== 'raw' && argCount > 0;
                                        const contentIndex = block.type === 'theorem'
                                            ? 3
                                            : ['method', 'tip'].includes(block.type)
                                                ? 1
                                                : 0;
                                        return (
                                            <React.Fragment key={`${index}-${block.command || block.type}`}>
                                                <div className="latex-insert-row">
                                                    <button type="button" onClick={() => insertBlock(index)}>+ Ajouter un bloc</button>
                                                </div>
                                                <article className={`latex-block-card tone-${blockTone(block.type)}`}>
                                                    <header>
                                                        <span>{blockHeading(block)}</span>
                                                        <div className="latex-block-actions">
                                                            <button type="button" aria-label="Monter le bloc" onClick={() => moveBlock(index, -1)} disabled={index === 0}>↑</button>
                                                            <button type="button" aria-label="Descendre le bloc" onClick={() => moveBlock(index, 1)} disabled={index === blocks.length - 1}>↓</button>
                                                            <button type="button" aria-label="Supprimer le bloc" onClick={() => setBlocks((current) => current.filter((_, blockIndex) => blockIndex !== index))}>×</button>
                                                        </div>
                                                    </header>
                                                    {editable ? (
                                                        <div className="latex-block-fields">
                                                            {block.type === 'theorem' && (
                                                                <>
                                                                    <label>
                                                                        Type
                                                                        <select value={block.args[0]} onChange={(event) => updateBlock(index, block.args.map((value, argIndex) => argIndex === 0 ? event.target.value : value))}>
                                                                            <option>Théorème</option>
                                                                            <option>Propriété</option>
                                                                        </select>
                                                                    </label>
                                                                    <label>
                                                                        Titre
                                                                        <input value={block.args[1]} onChange={(event) => updateBlock(index, block.args.map((value, argIndex) => argIndex === 1 ? event.target.value : value))} />
                                                                    </label>
                                                                    <label className="latex-admitted">
                                                                        <input type="checkbox" checked={block.args[2] === 'true'} onChange={(event) => updateBlock(index, block.args.map((value, argIndex) => argIndex === 2 ? String(event.target.checked) : value))} />
                                                                        Admis
                                                                    </label>
                                                                </>
                                                            )}
                                                            {['method', 'tip'].includes(block.type) && (
                                                                <label>
                                                                    Titre
                                                                    <input value={block.args[0]} onChange={(event) => updateBlock(index, block.args.map((value, argIndex) => argIndex === 0 ? event.target.value : value))} />
                                                                </label>
                                                            )}
                                                            {block.type === 'carreaux' && (
                                                                <label>
                                                                    Nombre de lignes
                                                                    <input type="number" min="1" value={block.args[0]} onChange={(event) => updateBlock(index, [event.target.value])} />
                                                                </label>
                                                            )}
                                                            {block.type !== 'carreaux' && (
                                                                <label className="latex-content-field">
                                                                    {block.type === 'docTitle' ? 'Titre' : 'Contenu'}
                                                                    <textarea
                                                                        value={block.args[contentIndex] || ''}
                                                                        onChange={(event) => updateBlock(index, block.args.map((value, argIndex) => argIndex === contentIndex ? event.target.value : value))}
                                                                        rows={Math.min(8, Math.max(3, (block.args[contentIndex] || '').split('\n').length + 1))}
                                                                    />
                                                                </label>
                                                            )}
                                                            {block.type === 'carreaux' && (
                                                                <div className="latex-grid-preview" aria-label={`${block.args[0] || 0} lignes de carreaux`}>
                                                                    {Array.from({ length: Math.min(40, Math.max(0, Number.parseInt(block.args[0], 10) || 0)) }, (_, row) => (
                                                                        <span key={row} />
                                                                    ))}
                                                                </div>
                                                            )}
                                                            {previewText(block) && (
                                                                <div className="latex-live-preview" aria-label="Aperçu du bloc">
                                                                    {renderMathPreview(previewText(block))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <textarea
                                                            className="latex-raw-editor"
                                                            value={block.source}
                                                            onChange={(event) => updateRawBlock(index, event.target.value)}
                                                            aria-label={`Source du bloc ${block.label}`}
                                                            spellCheck="false"
                                                        />
                                                    )}
                                                </article>
                                            </React.Fragment>
                                        );
                                    })}
                                    <div className="latex-insert-row">
                                        <button type="button" onClick={() => insertBlock(blocks.length)}>+ Ajouter un bloc</button>
                                    </div>
                                    {blocks.length === 0 && <p className="latex-empty-state">Ajoutez un bloc pour commencer à rédiger.</p>}
                                </div>
                            )}
                        </>
                    )}
                </section>
            </main>
            <DockNav />

            {confirmSave && (
                <div className="latex-modal-backdrop" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setConfirmSave(false);
                }}>
                    <section className="latex-save-modal" role="dialog" aria-modal="true" aria-labelledby="latex-save-title">
                        <h2 id="latex-save-title">Confirmer la sauvegarde</h2>
                        <p>Le fichier sera enregistré dans le dépôt dl-mathinfo-vault.</p>
                        <label htmlFor="latex-commit-message">Message de commit</label>
                        <input id="latex-commit-message" value={commitMessage} onChange={(event) => setCommitMessage(event.target.value)} />
                        <div>
                            <button type="button" className="latex-cancel-button" onClick={() => setConfirmSave(false)}>Annuler</button>
                            <button type="button" className="latex-save-button" disabled={!commitMessage.trim() || isSaving} onClick={saveFile}>
                                {isSaving ? 'Sauvegarde…' : 'Confirmer'}
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
}
