'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { WIKI_CATEGORIES } from '../../lib/wiki-data';

const EMPTY_EDITOR = {
    title: '',
    content: '',
    category: WIKI_CATEGORIES[0],
    isPrivate: false,
};

async function requestJson(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        cache: 'no-store',
        headers: options.body ? { 'Content-Type': 'application/json', ...options.headers } : options.headers,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Une erreur est survenue.');
    return data;
}

export default function WikiClient() {
    const [notes, setNotes] = useState([]);
    const [authenticated, setAuthenticated] = useState(false);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [category, setCategory] = useState('Toutes les catégories');
    const [visibility, setVisibility] = useState('all');
    const [password, setPassword] = useState('');
    const [editor, setEditor] = useState(null);
    const [editorMode, setEditorMode] = useState('edit');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const contentRef = useRef(null);

    async function loadNotes(isAuthenticated = authenticated) {
        const query = isAuthenticated ? `?visibility=${visibility}` : '';
        setNotes(await requestJson(`/api/wiki${query}`));
    }

    useEffect(() => {
        let mounted = true;
        async function initialize() {
            try {
                const session = await requestJson('/api/wiki/auth');
                if (!mounted) return;
                setAuthenticated(session.authenticated);
                const initialNotes = await requestJson(session.authenticated
                    ? `/api/wiki?visibility=${visibility}`
                    : '/api/wiki');
                if (mounted) setNotes(initialNotes);
            } catch (requestError) {
                if (mounted) setError(requestError.message);
            } finally {
                if (mounted) setLoading(false);
            }
        }
        initialize();
        return () => { mounted = false; };
    }, [visibility]);

    const visibleNotes = useMemo(() => {
        const query = search.trim().toLocaleLowerCase('fr');
        return notes.filter((note) => (category === 'Toutes les catégories' || note.category === category)
            && (!query || `${note.title}\n${note.content}`.toLocaleLowerCase('fr').includes(query)));
    }, [notes, search, category]);

    async function login(event) {
        event.preventDefault();
        setBusy(true);
        setError('');
        setMessage('');
        try {
            await requestJson('/api/wiki/auth', {
                method: 'POST',
                body: JSON.stringify({ password }),
            });
            setPassword('');
            setAuthenticated(true);
            await loadNotes(true);
            setMessage('Connexion réussie.');
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy(false);
        }
    }

    async function logout() {
        setBusy(true);
        setError('');
        setMessage('');
        try {
            await requestJson('/api/wiki/auth', { method: 'DELETE' });
            setAuthenticated(false);
            setVisibility('all');
            setEditor(null);
            await loadNotes(false);
            setMessage('Vous êtes déconnecté.');
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy(false);
        }
    }

    function startEditor(note = null) {
        setError('');
        setMessage('');
        setEditor(note ? { ...note } : { ...EMPTY_EDITOR });
        setEditorMode('edit');
    }

    async function saveNote(event) {
        event.preventDefault();
        setBusy(true);
        setError('');
        setMessage('');
        const isEditing = Boolean(editor.id);
        try {
            await requestJson('/api/wiki', {
                method: isEditing ? 'PUT' : 'POST',
                body: JSON.stringify(editor),
            });
            setEditor(null);
            await loadNotes(true);
            setMessage(isEditing ? 'Note modifiée.' : 'Note créée.');
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy(false);
        }
    }

    async function togglePin(note) {
        setBusy(true);
        setError('');
        setMessage('');
        try {
            await requestJson('/api/wiki', {
                method: 'PATCH',
                body: JSON.stringify({ id: note.id, isPinned: !note.isPinned }),
            });
            await loadNotes();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy(false);
        }
    }

    async function deleteNote(note) {
        if (!window.confirm(`Supprimer « ${note.title} » ?`)) return;
        setBusy(true);
        setError('');
        setMessage('');
        try {
            await requestJson('/api/wiki', {
                method: 'DELETE',
                body: JSON.stringify({ id: note.id }),
            });
            await loadNotes();
            setMessage('Note supprimée.');
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy(false);
        }
    }

    function insertMarkdown(prefix, suffix = '') {
        const textarea = contentRef.current;
        const start = textarea?.selectionStart ?? editor.content.length;
        const end = textarea?.selectionEnd ?? start;
        const selected = editor.content.slice(start, end);
        const insertion = `${prefix}${selected || 'texte'}${suffix}`;
        const content = `${editor.content.slice(0, start)}${insertion}${editor.content.slice(end)}`;
        setEditor({ ...editor, content });
        requestAnimationFrame(() => {
            textarea?.focus();
            textarea?.setSelectionRange(start + prefix.length, start + prefix.length + (selected || 'texte').length);
        });
    }

    return (
        <main className="wiki-page">
            <header className="wiki-header">
                <Link className="wiki-brand" href="/">Ewen<span>.</span></Link>
                <nav aria-label="Navigation principale">
                    <Link href="/">Accueil</Link>
                    <Link href="/ressources">Ressources</Link>
                </nav>
                {authenticated && (
                    <button className="wiki-button wiki-button-quiet" onClick={logout} disabled={busy}>
                        Déconnexion
                    </button>
                )}
            </header>

            <section className="wiki-intro">
                <p className="wiki-eyebrow">ESPACE PERSONNEL</p>
                <h1>Wiki<span>.</span></h1>
                <p className="wiki-subtitle">Notes, idées et choses à garder en tête.</p>
                {!authenticated && (
                    <form className="wiki-login" onSubmit={login}>
                        <label htmlFor="wiki-password">Accès privé</label>
                        <input
                            id="wiki-password"
                            type="password"
                            autoComplete="current-password"
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            placeholder="Mot de passe"
                            required
                        />
                        <button className="wiki-button wiki-button-dark" type="submit" disabled={busy}>
                            {busy ? 'Connexion…' : 'Se connecter'}
                        </button>
                    </form>
                )}
            </section>

            <section className="wiki-content" aria-label="Notes">
                <div className="wiki-toolbar">
                    <label className="wiki-search">
                        <span className="visually-hidden">Rechercher dans les notes</span>
                        <i className="fas fa-search" aria-hidden="true" />
                        <input
                            type="search"
                            placeholder="Rechercher une note…"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                    </label>
                    <label>
                        <span className="visually-hidden">Filtrer par catégorie</span>
                        <select value={category} onChange={(event) => setCategory(event.target.value)}>
                            <option>Toutes les catégories</option>
                            {WIKI_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                        </select>
                    </label>
                    {authenticated && (
                        <label>
                            <span className="visually-hidden">Filtrer par visibilité</span>
                            <select value={visibility} onChange={(event) => setVisibility(event.target.value)}>
                                <option value="all">Toutes</option>
                                <option value="public">Publiques</option>
                                <option value="private">Privées</option>
                            </select>
                        </label>
                    )}
                    {authenticated && (
                        <button className="wiki-button wiki-button-dark" onClick={() => startEditor()} disabled={busy}>
                            <i className="fas fa-plus" aria-hidden="true" /> Nouvelle note
                        </button>
                    )}
                </div>

                {error && <p className="wiki-feedback wiki-feedback-error" role="alert">{error}</p>}
                {message && <p className="wiki-feedback" role="status">{message}</p>}
                {editor && (
                    <form className="wiki-editor" onSubmit={saveNote}>
                        <div className="wiki-editor-heading">
                            <h2>{editor.id ? 'Modifier la note' : 'Nouvelle note'}</h2>
                            <button type="button" className="wiki-icon-button" aria-label="Fermer l’éditeur" onClick={() => setEditor(null)}>
                                <i className="fas fa-times" aria-hidden="true" />
                            </button>
                        </div>
                        <div className="wiki-editor-fields">
                            <label>
                                Titre
                                <input
                                    value={editor.title}
                                    onChange={(event) => setEditor({ ...editor, title: event.target.value })}
                                    maxLength={160}
                                    required
                                />
                            </label>
                            <label>
                                Catégorie
                                <select
                                    value={editor.category}
                                    onChange={(event) => setEditor({ ...editor, category: event.target.value })}
                                >
                                    {WIKI_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                                </select>
                            </label>
                            <label className="wiki-visibility-toggle">
                                <input
                                    type="checkbox"
                                    checked={editor.isPrivate}
                                    onChange={(event) => setEditor({ ...editor, isPrivate: event.target.checked })}
                                />
                                Privée
                            </label>
                        </div>
                        <div className="wiki-markdown-tools" aria-label="Mise en forme Markdown">
                            <button type="button" onClick={() => insertMarkdown('# ')} aria-label="Titre">H</button>
                            <button type="button" onClick={() => insertMarkdown('**', '**')} aria-label="Gras"><strong>B</strong></button>
                            <button type="button" onClick={() => insertMarkdown('*', '*')} aria-label="Italique"><em>I</em></button>
                            <button type="button" onClick={() => insertMarkdown('- ')} aria-label="Liste">☷</button>
                            <button type="button" onClick={() => insertMarkdown('- [ ] ')} aria-label="Liste de tâches">☑</button>
                            <button type="button" onClick={() => insertMarkdown('[', '](https://)')} aria-label="Lien">↗</button>
                            <button type="button" onClick={() => insertMarkdown('> ')} aria-label="Citation">❞</button>
                            <button type="button" onClick={() => insertMarkdown('```\n', '\n```')} aria-label="Bloc de code">{`</>`}</button>
                        </div>
                        <div className="wiki-editor-tabs" role="tablist" aria-label="Mode d’édition">
                            <button type="button" role="tab" aria-selected={editorMode === 'edit'} onClick={() => setEditorMode('edit')}>Édition</button>
                            <button type="button" role="tab" aria-selected={editorMode === 'preview'} onClick={() => setEditorMode('preview')}>Aperçu</button>
                            <button type="button" className="wiki-split-tab" role="tab" aria-selected={editorMode === 'split'} onClick={() => setEditorMode('split')}>Côte à côte</button>
                        </div>
                        <div className={`wiki-editor-workspace wiki-mode-${editorMode}`}>
                            {editorMode !== 'preview' && (
                                <textarea
                                    ref={contentRef}
                                    aria-label="Contenu Markdown"
                                    value={editor.content}
                                    onChange={(event) => setEditor({ ...editor, content: event.target.value })}
                                    maxLength={50000}
                                    placeholder="Écrivez votre note en Markdown…"
                                />
                            )}
                            {editorMode !== 'edit' && (
                                <div className="wiki-markdown wiki-preview" aria-label="Aperçu Markdown">
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{editor.content || '*Aucun contenu à afficher.*'}</ReactMarkdown>
                                </div>
                            )}
                        </div>
                        <div className="wiki-editor-actions">
                            <button className="wiki-button wiki-button-quiet" type="button" onClick={() => setEditor(null)}>Annuler</button>
                            <button className="wiki-button wiki-button-dark" type="submit" disabled={busy || !editor.title.trim()}>
                                {busy ? 'Enregistrement…' : 'Enregistrer'}
                            </button>
                        </div>
                    </form>
                )}

                {loading ? (
                    <p className="wiki-empty">Chargement des notes…</p>
                ) : visibleNotes.length ? (
                    <div className="wiki-notes">
                        {visibleNotes.map((note) => (
                            <article className={`wiki-note${note.isPinned ? ' is-pinned' : ''}`} key={note.id}>
                                <div className="wiki-note-meta">
                                    <span className="wiki-category">{note.category}</span>
                                    {note.isPrivate && <span className="wiki-private-label"><i className="fas fa-lock" aria-hidden="true" /> Privée</span>}
                                    {note.isPinned && <span className="wiki-pinned-label"><i className="fas fa-thumbtack" aria-hidden="true" /> Épinglée</span>}
                                </div>
                                <h2>{note.title}</h2>
                                <div className="wiki-markdown">
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{note.content || '*Cette note est vide.*'}</ReactMarkdown>
                                </div>
                                {note.visitMeta && (
                                    <div className="wiki-visit-meta">
                                        <span>{note.visitMeta.status === 'visited' ? 'Visité' : 'À visiter'}</span>
                                        {note.visitMeta.location && <span>{note.visitMeta.location}</span>}
                                        {note.visitMeta.externalUrl && (
                                            <a href={note.visitMeta.externalUrl} target="_blank" rel="noreferrer">Lien externe ↗</a>
                                        )}
                                    </div>
                                )}
                                <footer className="wiki-note-footer">
                                    <time dateTime={note.updatedAt}>
                                        Mis à jour le {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(note.updatedAt))}
                                    </time>
                                    {authenticated && (
                                        <div className="wiki-note-actions">
                                            <button type="button" onClick={() => togglePin(note)} disabled={busy}>
                                                {note.isPinned ? 'Désépingler' : 'Épingler'}
                                            </button>
                                            <button type="button" onClick={() => startEditor(note)} disabled={busy}>Modifier</button>
                                            <button type="button" onClick={() => deleteNote(note)} disabled={busy}>Supprimer</button>
                                        </div>
                                    )}
                                </footer>
                            </article>
                        ))}
                    </div>
                ) : (
                    <p className="wiki-empty">
                        {notes.length ? 'Aucune note ne correspond à ces filtres.' : 'Aucune note pour le moment.'}
                    </p>
                )}
            </section>
            <footer className="wiki-site-footer">© {new Date().getFullYear()} Ewen Rodrigues de Oliveira</footer>
        </main>
    );
}
