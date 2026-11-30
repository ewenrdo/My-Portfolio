'use client';

import React, { useEffect, useMemo, useState } from 'react';

const MODES = ['Cours', 'Livret', 'Exercices'];

function buildTree(files) {
    const root = { folders: new Map(), files: [] };
    files.forEach((file) => {
        const parts = file.path.split('/');
        const name = parts.pop();
        let current = root;
        parts.forEach((part, index) => {
            if (!current.folders.has(part)) current.folders.set(part, { name: part, path: '', folders: new Map(), files: [] });
            current = current.folders.get(part);
            current.path = parts.slice(0, index + 1).join('/');
        });
        current.files.push({ ...file, name });
    });
    return root;
}

function FolderContents({ node, depth, selectedPath, onSelect, expanded, onToggle, query }) {
    const folders = [...node.folders.values()].sort((a, b) => a.name.localeCompare(b.name));
    const files = node.files.slice().sort((a, b) => a.name.localeCompare(b.name));
    return (
        <>
            {folders.map((folder) => {
                const isOpen = expanded.has(folder.path) || Boolean(query);
                return (
                    <div className="latex-tree-folder" key={folder.path}>
                        <button
                            type="button"
                            className="latex-tree-folder-button"
                            style={{ '--tree-depth': depth }}
                            aria-expanded={isOpen}
                            onClick={() => onToggle(folder.path)}
                        >
                            <i className={`fas ${isOpen ? 'fa-chevron-down' : 'fa-chevron-right'}`} aria-hidden="true" />
                            <i className={`fas ${isOpen ? 'fa-folder-open' : 'fa-folder'}`} aria-hidden="true" />
                            <span>{folder.name}</span>
                        </button>
                        {isOpen && (
                            <FolderContents
                                node={folder}
                                depth={depth + 1}
                                selectedPath={selectedPath}
                                onSelect={onSelect}
                                expanded={expanded}
                                onToggle={onToggle}
                                query={query}
                            />
                        )}
                    </div>
                );
            })}
            {files.map((file) => (
                <button
                    key={file.path}
                    type="button"
                    className={`latex-tree-file ${selectedPath === file.path ? 'is-active' : ''}`}
                    style={{ '--tree-depth': depth }}
                    aria-current={selectedPath === file.path ? 'page' : undefined}
                    onClick={() => onSelect(file.path)}
                >
                    <i className="fas fa-file-lines" aria-hidden="true" />
                    <span>{file.name}</span>
                </button>
            ))}
        </>
    );
}

function NewFileModal({ folders, onClose, onCreate }) {
    const [parent, setParent] = useState('');
    const [name, setName] = useState('');
    const invalidName = /[/\\]/.test(name.trim());
    const parentOptions = [...folders].sort((a, b) => a.localeCompare(b));
    return (
        <div className="latex-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
        }}>
            <form className="latex-new-file-modal" role="dialog" aria-modal="true" aria-labelledby="latex-new-file-title" onSubmit={(event) => {
                event.preventDefault();
                if (parent && name.trim() && !invalidName) onCreate(`${parent}/${name.trim().replace(/\.tex$/i, '')}.tex`);
            }}>
                <button type="button" className="latex-modal-close" aria-label="Fermer" onClick={onClose}>×</button>
                <span className="latex-modal-kicker">Nouveau document</span>
                <h2 id="latex-new-file-title">Créer un fichier de cours</h2>
                <label htmlFor="latex-new-parent">Dossier parent</label>
                <select id="latex-new-parent" value={parent} onChange={(event) => setParent(event.target.value)} required>
                    <option value="">Choisir un dossier…</option>
                    {parentOptions.map((folder) => <option key={folder} value={folder}>{folder}</option>)}
                </select>
                <label htmlFor="latex-new-name">Nom du fichier</label>
                <div className="latex-new-name-field">
                    <input id="latex-new-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="chapitre-1.tex" required autoFocus aria-invalid={invalidName} />
                    <span>.tex</span>
                </div>
                {invalidName && <small className="latex-modal-error">Le nom doit rester dans le dossier sélectionné.</small>}
                <button type="submit" className="latex-publish-button" disabled={!parent || !name.trim() || invalidName}>Créer le document</button>
            </form>
        </div>
    );
}

export default function FileSidebar({
    open,
    onClose,
    files,
    selectedPath,
    onSelect,
    mode,
    onModeChange,
    onCreateFile,
}) {
    const [query, setQuery] = useState('');
    const [expanded, setExpanded] = useState(new Set());
    const [showNewFile, setShowNewFile] = useState(false);
    const filteredFiles = useMemo(() => files.filter((file) => file.path.toLowerCase().includes(query.toLowerCase())), [files, query]);
    const tree = useMemo(() => buildTree(filteredFiles), [filteredFiles]);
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
        if (!selectedPath) return;
        const parts = selectedPath.split('/');
        parts.pop();
        setExpanded((current) => new Set([...current, ...parts.map((_, index) => parts.slice(0, index + 1).join('/'))]));
    }, [selectedPath]);

    return (
        <>
            {open && <button type="button" className="latex-sidebar-backdrop" aria-label="Fermer l’explorateur" onClick={onClose} />}
            <aside className={`latex-file-sidebar ${open ? 'is-open' : ''}`} aria-label="Explorateur de fichiers">
                <div className="latex-sidebar-header">
                    <span className="latex-sidebar-brand"><span className="latex-brand-mark">∑</span> Mathtex Studio</span>
                    <button type="button" className="latex-sidebar-close" aria-label="Fermer l’explorateur" onClick={onClose}>×</button>
                </div>
                <div className="latex-mode-tabs latex-sidebar-modes" role="group" aria-label="Type de document">
                    {MODES.map((item) => (
                        <button key={item} type="button" disabled={item !== 'Cours'} className={mode === item ? 'is-active' : ''} onClick={() => onModeChange(item)}>
                            {item}{item !== 'Cours' && <span>Bientôt</span>}
                        </button>
                    ))}
                </div>
                <label className="latex-file-search">
                    <i className="fas fa-search" aria-hidden="true" />
                    <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un cours…" aria-label="Rechercher un fichier" />
                    {query && <button type="button" onClick={() => setQuery('')} aria-label="Effacer la recherche">×</button>}
                </label>
                <div className="latex-sidebar-section-label">
                    <span>ESPACE DE COURS</span>
                    <span>{filteredFiles.length}</span>
                </div>
                <div className="latex-file-tree" role="tree">
                    {filteredFiles.length ? (
                        <FolderContents
                            node={tree}
                            depth={0}
                            selectedPath={selectedPath}
                            onSelect={onSelect}
                            expanded={expanded}
                            onToggle={(path) => setExpanded((current) => {
                                const next = new Set(current);
                                if (next.has(path)) next.delete(path);
                                else next.add(path);
                                return next;
                            })}
                            query={query}
                        />
                    ) : <p className="latex-sidebar-empty">{query ? 'Aucun résultat.' : 'Aucun fichier .tex trouvé.'}</p>}
                </div>
                <div className="latex-sidebar-footer">
                    <button type="button" className="latex-new-document-button" onClick={() => setShowNewFile(true)} disabled={!folders.size}>
                        <span>＋</span> Nouveau fichier
                    </button>
                </div>
            </aside>
            {showNewFile && (
                <NewFileModal
                    folders={folders}
                    onClose={() => setShowNewFile(false)}
                    onCreate={(filePath) => {
                        onCreateFile(filePath);
                        setShowNewFile(false);
                    }}
                />
            )}
        </>
    );
}
