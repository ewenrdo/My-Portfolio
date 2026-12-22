'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import DockNav from '../../assets/components/DockNav';
import { WIKI_CATEGORIES } from '../../lib/wiki-data';

const EMPTY_EDITOR = {
    title: '',
    content: '',
    category: WIKI_CATEGORIES[0],
    isPrivate: false,
    visitMeta: null,
};

function escapeHtml(value) {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function safeUrl(value) {
    try {
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch {
        return '';
    }
}

function markdownInlineToHtml(value) {
    let html = escapeHtml(value);
    html = html.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g, (_, alt, url) => (
        `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}">`
    ));
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label, url) => (
        `<a href="${escapeHtml(url)}">${label}</a>`
    ));
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    return html.replace(/\\([\\`*_{}\[\]#+.!|~-])/g, '$1');
}

function markdownToHtml(markdown, authenticated) {
    const lines = markdown.split(/\r?\n/);
    const html = [];
    let index = 0;

    while (index < lines.length) {
        const line = lines[index];
        if (!line.trim()) {
            index += 1;
            continue;
        }

        if (/^```/.test(line)) {
            const code = [];
            index += 1;
            while (index < lines.length && !/^```/.test(lines[index])) code.push(lines[index++]);
            index += 1;
            html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
            continue;
        }

        const heading = line.match(/^(#{1,3})\s+(.+)$/);
        if (heading) {
            const level = heading[1].length;
            html.push(`<h${level}>${markdownInlineToHtml(heading[2])}</h${level}>`);
            index += 1;
            continue;
        }

        if (/^\s*>\s?/.test(line)) {
            const quote = [];
            while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
                quote.push(markdownInlineToHtml(lines[index++].replace(/^\s*>\s?/, '')));
            }
            html.push(`<blockquote><p>${quote.join('<br>')}</p></blockquote>`);
            continue;
        }

        const taskMatch = line.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/);
        const unorderedMatch = line.match(/^\s*[-*+]\s+(.*)$/);
        const orderedMatch = line.match(/^\s*\d+\.\s+(.*)$/);
        if (taskMatch || unorderedMatch || orderedMatch) {
            const isTask = Boolean(taskMatch);
            const isOrdered = Boolean(orderedMatch);
            const items = [];
            const matcher = isTask
                ? /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/
                : isOrdered
                    ? /^\s*\d+\.\s+(.*)$/
                    : /^\s*[-*+]\s+(.*)$/;
            while (index < lines.length) {
                const match = lines[index].match(matcher);
                if (!match) break;
                const item = isTask
                    ? `<input type="checkbox" ${match[1].trim() ? 'checked' : ''} ${authenticated ? '' : 'disabled'} contenteditable="false"> ${markdownInlineToHtml(match[2])}`
                    : markdownInlineToHtml(match[1]);
                items.push(`<li${isTask ? ' class="task-list-item"' : ''}>${item}</li>`);
                index += 1;
            }
            html.push(`<${isOrdered ? 'ol' : 'ul'}>${items.join('')}</${isOrdered ? 'ol' : 'ul'}>`);
            continue;
        }

        const paragraph = [markdownInlineToHtml(line)];
        index += 1;
        while (index < lines.length && lines[index].trim()
            && !/^(#{1,3})\s+/.test(lines[index])
            && !/^```/.test(lines[index])
            && !/^\s*(?:>|[-*+]\s|\d+\.\s)/.test(lines[index])) {
            paragraph.push(markdownInlineToHtml(lines[index++]));
        }
        html.push(`<p>${paragraph.join('<br>')}</p>`);
    }

    return html.join('');
}

function escapeMarkdownText(value) {
    return value.replace(/([\\`*_{}\[\]#+.!|~-])/g, '\\$1');
}

function htmlToMarkdown(source) {
    const document = new DOMParser().parseFromString(source, 'text/html');

    function inline(node) {
        if (node.nodeType === Node.TEXT_NODE) return escapeMarkdownText(node.nodeValue || '');
        if (node.nodeType !== Node.ELEMENT_NODE) return '';
        const children = [...node.childNodes].map(inline).join('');
        const tag = node.tagName.toLowerCase();
        if (tag === 'strong' || tag === 'b') return `**${children}**`;
        if (tag === 'em' || tag === 'i') return `*${children}*`;
        if (tag === 'code') return `\`${children}\``;
        if (tag === 'br') return '  \n';
        if (tag === 'a') {
            const href = safeUrl(node.getAttribute('href') || '');
            return href ? `[${children}](${href})` : children;
        }
        if (tag === 'img') {
            const src = safeUrl(node.getAttribute('src') || '');
            return src ? `![${escapeMarkdownText(node.getAttribute('alt') || '')}](${src})` : '';
        }
        return children;
    }

    function block(node) {
        if (node.nodeType === Node.TEXT_NODE) return escapeMarkdownText(node.nodeValue || '').trim();
        if (node.nodeType !== Node.ELEMENT_NODE) return '';
        const tag = node.tagName.toLowerCase();
        if (/^h[1-3]$/.test(tag)) return `${'#'.repeat(Number(tag[1]))} ${[...node.childNodes].map(inline).join('')}`;
        if (tag === 'p') return [...node.childNodes].map(inline).join('');
        if (tag === 'blockquote') return [...node.children].map(block).join('\n').split('\n').map((line) => `> ${line}`).join('\n');
        if (tag === 'pre') return `\`\`\`\n${node.textContent || ''}\n\`\`\``;
        if (tag === 'ul' || tag === 'ol') {
            const items = [...node.children].filter((child) => child.tagName.toLowerCase() === 'li');
            return items.map((item, index) => {
                const checkbox = item.querySelector(':scope > input[type="checkbox"]');
                const marker = checkbox
                    ? `- [${checkbox.checked ? 'x' : ' '}] `
                    : tag === 'ol'
                        ? `${index + 1}. `
                        : '- ';
                const text = [...item.childNodes].filter((child) => child !== checkbox).map(inline).join('');
                return `${marker}${text}`;
            }).join('\n');
        }
        return [...node.childNodes].map(inline).join('');
    }

    return [...document.body.children].map(block).filter(Boolean).join('\n\n').slice(0, 50000);
}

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

function NoteContent({ note, authenticated, onTaskChange }) {
    let taskIndex = 0;
    return (
        <div className="wiki-markdown">
            <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                    img: ({ src, alt }) => {
                        const url = typeof src === 'string' ? safeUrl(src) : '';
                        return url ? <img src={url} alt={alt || ''} loading="lazy" /> : null;
                    },
                    input: ({ checked }) => {
                        const index = taskIndex++;
                        return (
                            <input
                                type="checkbox"
                                checked={Boolean(checked)}
                                disabled={!authenticated}
                                onChange={(event) => onTaskChange(note, index, event.target.checked)}
                            />
                        );
                    },
                }}
            >
                {note.content || '*Cette note est vide.*'}
            </ReactMarkdown>
        </div>
    );
}

export default function WikiClient() {
    const [notes, setNotes] = useState([]);
    const [authenticated, setAuthenticated] = useState(false);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [category, setCategory] = useState('Toutes les catégories');
    const [password, setPassword] = useState('');
    const [loginOpen, setLoginOpen] = useState(false);
    const [editor, setEditor] = useState(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [confirmClose, setConfirmClose] = useState(false);
    const [editorKey, setEditorKey] = useState(0);
    const importInputRef = useRef(null);
    const editorRef = useRef(null);
    const editorContentRef = useRef('');
    const initialEditorRef = useRef('');
    const selectionRef = useRef(null);

    async function loadNotes() {
        setNotes(await requestJson('/api/wiki'));
        setError('');
    }

    const editorDirty = editor && JSON.stringify({
        title: editor.title,
        content: editor.content,
        category: editor.category,
        isPrivate: editor.isPrivate,
        visitMeta: editor.visitMeta || null,
    }) !== initialEditorRef.current;

    useEffect(() => {
        let mounted = true;
        async function initialize() {
            try {
                const session = await requestJson('/api/wiki/auth');
                if (!mounted) return;
                setAuthenticated(session.authenticated);
                const initialNotes = await requestJson('/api/wiki');
                if (mounted) {
                    setNotes(initialNotes);
                    setError('');
                }
            } catch (requestError) {
                if (mounted) setError(requestError.message);
            } finally {
                if (mounted) setLoading(false);
            }
        }
        initialize();
        return () => { mounted = false; };
    }, []);

    useEffect(() => {
        if (!editorRef.current) return;
        editorRef.current.innerHTML = markdownToHtml(editorContentRef.current, authenticated);
    }, [editorKey, authenticated]);

    useEffect(() => {
        if (!editor && !loginOpen && !confirmClose) return undefined;
        function handleEscape(event) {
            if (event.key !== 'Escape') return;
            if (confirmClose) {
                setConfirmClose(false);
            } else if (editor) {
                if (editorDirty) setConfirmClose(true);
                else setEditor(null);
            } else {
                setLoginOpen(false);
            }
        }
        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [editor, loginOpen, confirmClose, editorDirty]);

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
            await requestJson('/api/wiki/auth', { method: 'POST', body: JSON.stringify({ password }) });
            setPassword('');
            setLoginOpen(false);
            setAuthenticated(true);
            await loadNotes();
            setMessage('Connexion réussie.');
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy(false);
        }
    }

    async function logout() {
        if (editorDirty) {
            setConfirmClose(true);
            return;
        }
        setBusy(true);
        setError('');
        setMessage('');
        try {
            await requestJson('/api/wiki/auth', { method: 'DELETE' });
            setAuthenticated(false);
            setEditor(null);
            await loadNotes();
            setMessage('Vous êtes déconnecté.');
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy(false);
        }
    }

    function openNote(note = null) {
        setError('');
        setMessage('');
        const nextEditor = note ? { ...EMPTY_EDITOR, ...note } : { ...EMPTY_EDITOR };
        editorContentRef.current = nextEditor.content || '';
        initialEditorRef.current = JSON.stringify({
            title: nextEditor.title,
            content: nextEditor.content,
            category: nextEditor.category,
            isPrivate: nextEditor.isPrivate,
            visitMeta: nextEditor.visitMeta || null,
        });
        setEditorKey((key) => key + 1);
        setEditor(nextEditor);
    }

    async function importMarkdown(event) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;

        if (!/\.(md|markdown)$/i.test(file.name)) {
            setError('Choisissez un fichier .md ou .markdown.');
            return;
        }

        try {
            if (file.size > 200000) {
                setError('Le fichier est trop volumineux.');
                return;
            }
            const source = (await file.text()).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
            if (source.length > 50000) {
                setError('Le fichier dépasse la limite de 50 000 caractères.');
                return;
            }

            const lines = source.split('\n');
            let inCodeFence = false;
            let headingIndex = -1;
            let headingText = '';
            for (let index = 0; index < lines.length; index += 1) {
                if (/^\s*(```|~~~)/.test(lines[index])) {
                    inCodeFence = !inCodeFence;
                    continue;
                }
                const heading = !inCodeFence && lines[index].match(/^#\s+(.+?)\s*#*\s*$/);
                if (heading) {
                    headingIndex = index;
                    headingText = heading[1];
                    break;
                }
            }

            const title = headingIndex >= 0
                ? headingText
                    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
                    .replace(/[*_`~]/g, '')
                    .trim()
                : file.name.replace(/\.(md|markdown)$/i, '');
            if (headingIndex >= 0) lines.splice(headingIndex, 1);
            const content = lines.join('\n').replace(/^\n+/, '');

            openNote({ ...EMPTY_EDITOR, title: title.slice(0, 160), content });
        } catch {
            setError('Impossible de lire ce fichier Markdown.');
        }
    }

    function requestCloseEditor() {
        if (editorDirty) {
            setConfirmClose(true);
            return;
        }
        setEditor(null);
    }

    function updateEditor(patch) {
        setEditor((current) => ({ ...current, ...patch }));
    }

    function formatEditor(command, value = null) {
        editorRef.current?.focus();
        if (selectionRef.current) {
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(selectionRef.current);
            selectionRef.current = null;
        }
        document.execCommand(command, false, value);
        if (editorRef.current) updateEditor({ content: htmlToMarkdown(editorRef.current.innerHTML) });
    }

    function insertHeading(level) {
        formatEditor('formatBlock', `h${level}`);
    }

    function insertTaskList() {
        const selection = window.getSelection();
        const selected = selection?.toString() || 'Nouvelle tâche';
        const safeText = escapeHtml(selected);
        formatEditor('insertHTML', `<ul><li class="task-list-item"><input type="checkbox" contenteditable="false"> ${safeText}</li></ul>`);
    }

    function insertLink() {
        const url = window.prompt('URL du lien');
        if (!url) return;
        const safe = safeUrl(url);
        if (!safe) {
            setError('Seuls les liens HTTP et HTTPS sont acceptés.');
            return;
        }
        formatEditor('createLink', safe);
    }

    function insertImage() {
        const url = window.prompt('URL de l’image (HTTP ou HTTPS)');
        if (!url) return;
        const safe = safeUrl(url);
        if (!safe) {
            setError('Seules les images HTTP et HTTPS sont acceptées.');
            return;
        }
        const alt = window.prompt('Texte alternatif (facultatif)') || '';
        const imageHtml = `<img src="${escapeHtml(safe)}" alt="${escapeHtml(alt)}">`;
        formatEditor('insertHTML', imageHtml);
    }

    async function saveNote(event) {
        event.preventDefault();
        if (!editor) return;
        const content = editorRef.current ? htmlToMarkdown(editorRef.current.innerHTML) : editor.content;
        const savedEditor = { ...editor, content };
        setBusy(true);
        setError('');
        setMessage('');
        try {
            await requestJson('/api/wiki', {
                method: savedEditor.id ? 'PUT' : 'POST',
                body: JSON.stringify(savedEditor),
            });
            setEditor(null);
            setConfirmClose(false);
            await loadNotes();
            setMessage(savedEditor.id ? 'Note modifiée.' : 'Note créée.');
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy(false);
        }
    }

    async function togglePin(event, note) {
        event.stopPropagation();
        setBusy(true);
        setError('');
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

    async function deleteNote(event, note) {
        event.stopPropagation();
        setError('');
        const confirmed = window.confirm(`Supprimer « ${note.title} » ?`);
        if (!confirmed) return;
        setBusy(true);
        try {
            await requestJson('/api/wiki', { method: 'DELETE', body: JSON.stringify({ id: note.id }) });
            await loadNotes();
            setMessage('Note supprimée.');
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy(false);
        }
    }

    async function updateTask(note, taskIndex, checked) {
        let currentTaskIndex = 0;
        let found = false;
        const content = note.content.replace(/^(\s*[-*+]\s+\[)( |x|X)(\])/gm, (match, before, state, after) => {
            if (currentTaskIndex++ !== taskIndex) return match;
            found = true;
            return `${before}${checked ? 'x' : ' '}${after}`;
        });
        if (!found) return;
        setBusy(true);
        try {
            await requestJson('/api/wiki', {
                method: 'PUT',
                body: JSON.stringify({ ...note, content }),
            });
            await loadNotes();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy(false);
        }
    }

    function onEditorInput() {
        if (editorRef.current) updateEditor({ content: htmlToMarkdown(editorRef.current.innerHTML) });
    }

    function preventToolbarBlur(event) {
        event.preventDefault();
        const selection = window.getSelection();
        selectionRef.current = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    }

    function noteKeyDown(event, note) {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openNote(note);
        }
    }

    return (
        <main className="wiki-page">
            <section className="wiki-intro">
                <p className="wiki-eyebrow">ESPACE PERSONNEL</p>
                <h1>Wiki</h1>
                <p className="wiki-subtitle">Notes, idées et choses à garder en tête.</p>
                <div className="wiki-access">
                    {authenticated ? (
                        <button className="wiki-access-button" onClick={logout} disabled={busy}>
                            <i className="fas fa-lock-open" aria-hidden="true" /><span>Déconnexion</span>
                        </button>
                    ) : (
                        <button className="wiki-access-button" type="button" onClick={() => { setError(''); setLoginOpen(true); }}>
                            <i className="fas fa-lock" aria-hidden="true" /><span>Accès privé</span>
                        </button>
                    )}
                </div>
            </section>

            <section className="wiki-content" aria-label="Notes">
                <div className="wiki-toolbar">
                    <label className="wiki-search">
                        <span className="visually-hidden">Rechercher dans les notes</span>
                        <i className="fas fa-search" aria-hidden="true" />
                        <input type="search" placeholder="Rechercher une note…" value={search} onChange={(event) => setSearch(event.target.value)} />
                    </label>
                    <label className="wiki-filter">
                        <span className="visually-hidden">Filtrer par catégorie</span>
                        <select value={category} onChange={(event) => setCategory(event.target.value)}>
                            <option>Toutes les catégories</option>
                            {WIKI_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                        </select>
                    </label>
                    {authenticated && (
                        <>
                            <input
                                ref={importInputRef}
                                className="wiki-import-input"
                                type="file"
                                accept=".md,.markdown,text/markdown"
                                onChange={importMarkdown}
                                aria-label="Importer un fichier Markdown"
                            />
                            <button
                                className="wiki-import-button"
                                type="button"
                                onClick={() => importInputRef.current?.click()}
                                disabled={busy}
                                aria-label="Importer un fichier Markdown"
                                title="Importer un fichier Markdown"
                            >
                                <i className="fas fa-file-import" aria-hidden="true" />
                            </button>
                        </>
                    )}
                    {authenticated && (
                        <button className="wiki-button wiki-button-primary" onClick={() => openNote()} disabled={busy}>
                            <i className="fas fa-plus" aria-hidden="true" /><span>Nouvelle note</span>
                        </button>
                    )}
                </div>

                {error && !loginOpen && <p className="wiki-feedback wiki-feedback-error" role="alert">{error}</p>}
                {message && <p className="wiki-feedback" role="status">{message}</p>}

                {loading ? (
                    <p className="wiki-empty">Chargement des notes…</p>
                ) : visibleNotes.length ? (
                    <div className="wiki-notes">
                        {visibleNotes.map((note) => (
                            <article
                                className={`wiki-note${note.isPinned ? ' is-pinned' : ''}`}
                                key={note.id}
                                onClick={(event) => {
                                    if (event.target.closest('input, a, button')) return;
                                    openNote(note);
                                }}
                                onKeyDown={(event) => noteKeyDown(event, note)}
                                tabIndex={0}
                                aria-label={`Ouvrir la note ${note.title}`}
                            >
                                <div className="wiki-note-meta">
                                    <span className="wiki-category">{note.category}</span>
                                    {note.isPrivate && <span className="wiki-private-label"><i className="fas fa-lock" aria-hidden="true" /><span>Privée</span></span>}
                                    {note.isPinned && <span className="wiki-pinned-label"><i className="fas fa-thumbtack" aria-hidden="true" /><span>Épinglée</span></span>}
                                </div>
                                <h2>{note.title}</h2>
                                <NoteContent note={note} authenticated={authenticated} onTaskChange={updateTask} />
                                {note.visitMeta && (
                                    <div className="wiki-visit-meta">
                                        <span>{note.visitMeta.status === 'visited' ? 'Visité' : 'À visiter'}</span>
                                        {note.visitMeta.location && <span>{note.visitMeta.location}</span>}
                                        {safeUrl(note.visitMeta.externalUrl) && (
                                            <a href={safeUrl(note.visitMeta.externalUrl)} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
                                                <span>Lien externe</span><i className="fas fa-arrow-up-right-from-square" aria-hidden="true" />
                                            </a>
                                        )}
                                    </div>
                                )}
                                <footer className="wiki-note-footer">
                                    <time dateTime={note.updatedAt}>
                                        Mis à jour le {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(note.updatedAt))}
                                    </time>
                                    {authenticated && (
                                        <div className="wiki-note-actions">
                                            <button type="button" onClick={(event) => togglePin(event, note)} disabled={busy}>
                                                <i className={`fas ${note.isPinned ? 'fa-thumbtack-slash' : 'fa-thumbtack'}`} aria-hidden="true" />
                                                <span>{note.isPinned ? 'Désépingler' : 'Épingler'}</span>
                                            </button>
                                            <button type="button" onClick={(event) => { event.stopPropagation(); openNote(note); }} disabled={busy}>
                                                <i className="fas fa-pen" aria-hidden="true" /><span>Modifier</span>
                                            </button>
                                            <button type="button" onClick={(event) => deleteNote(event, note)} disabled={busy}>
                                                <i className="fas fa-trash" aria-hidden="true" /><span>Supprimer</span>
                                            </button>
                                        </div>
                                    )}
                                </footer>
                            </article>
                        ))}
                    </div>
                ) : (
                    <p className="wiki-empty">{notes.length ? 'Aucune note ne correspond à ces filtres.' : 'Aucune note pour le moment.'}</p>
                )}
            </section>

            {editor && (
                <div className="wiki-editor-backdrop" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) requestCloseEditor();
                }}>
                    <form className="wiki-editor-modal" onSubmit={saveNote} role="dialog" aria-modal="true" aria-labelledby="wiki-editor-title">
                        <header className="wiki-editor-header">
                            <div>
                                <span className="wiki-editor-eyebrow">{authenticated ? 'Édition de note' : 'Lecture'}</span>
                                {authenticated ? (
                                    <input
                                        className="wiki-title-input"
                                        id="wiki-editor-title"
                                        value={editor.title}
                                        onChange={(event) => updateEditor({ title: event.target.value })}
                                        placeholder="Titre de la note"
                                        maxLength={160}
                                        required
                                    />
                                ) : <h2 id="wiki-editor-title">{editor.title}</h2>}
                            </div>
                            <button type="button" className="wiki-modal-close" onClick={requestCloseEditor} aria-label="Fermer">
                                <i className="fas fa-times" aria-hidden="true" />
                            </button>
                        </header>

                        {authenticated && (
                            <>
                                <div className="wiki-editor-meta">
                                    <label>
                                        <span>Catégorie</span>
                                        <select value={editor.category} onChange={(event) => updateEditor({ category: event.target.value })}>
                                            {WIKI_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                                        </select>
                                    </label>
                                    <label className="wiki-visibility-toggle">
                                        <input type="checkbox" checked={editor.isPrivate} onChange={(event) => updateEditor({ isPrivate: event.target.checked })} />
                                        <span>Privée</span>
                                    </label>
                                </div>
                                {editor.category === 'Culture' && (
                                    <div className="wiki-visit-fields">
                                        <input
                                            aria-label="Lieu"
                                            placeholder="Lieu"
                                            value={editor.visitMeta?.location || ''}
                                            onChange={(event) => updateEditor({
                                                visitMeta: { ...editor.visitMeta, location: event.target.value, status: editor.visitMeta?.status || 'to_visit' },
                                            })}
                                            maxLength={200}
                                        />
                                        <input
                                            aria-label="URL externe"
                                            type="url"
                                            placeholder="Lien externe"
                                            value={editor.visitMeta?.externalUrl || ''}
                                            onChange={(event) => updateEditor({
                                                visitMeta: { ...editor.visitMeta, externalUrl: event.target.value, status: editor.visitMeta?.status || 'to_visit' },
                                            })}
                                            maxLength={2048}
                                        />
                                        <select
                                            aria-label="Statut de visite"
                                            value={editor.visitMeta?.status || 'to_visit'}
                                            onChange={(event) => updateEditor({
                                                visitMeta: { ...editor.visitMeta, status: event.target.value },
                                            })}
                                        >
                                            <option value="to_visit">À visiter</option>
                                            <option value="visited">Visité</option>
                                        </select>
                                    </div>
                                )}
                                <div className="wiki-rich-toolbar" aria-label="Mise en forme">
                                    {[1, 2, 3].map((level) => (
                                        <button key={level} type="button" onMouseDown={preventToolbarBlur} onClick={() => insertHeading(level)} aria-label={`Titre ${level}`} title={`Titre ${level}`}>
                                            <i className="fas fa-heading" aria-hidden="true" /><span>H{level}</span>
                                        </button>
                                    ))}
                                    <button type="button" onMouseDown={preventToolbarBlur} onClick={() => formatEditor('bold')} aria-label="Gras" title="Gras"><i className="fas fa-bold" aria-hidden="true" /></button>
                                    <button type="button" onMouseDown={preventToolbarBlur} onClick={() => formatEditor('italic')} aria-label="Italique" title="Italique"><i className="fas fa-italic" aria-hidden="true" /></button>
                                    <button type="button" onMouseDown={preventToolbarBlur} onClick={() => formatEditor('insertUnorderedList')} aria-label="Liste à puces" title="Liste à puces"><i className="fas fa-list-ul" aria-hidden="true" /></button>
                                    <button type="button" onMouseDown={preventToolbarBlur} onClick={insertTaskList} aria-label="Liste de tâches" title="Liste de tâches"><i className="fas fa-list-check" aria-hidden="true" /></button>
                                    <button type="button" onMouseDown={preventToolbarBlur} onClick={() => formatEditor('insertOrderedList')} aria-label="Liste numérotée" title="Liste numérotée"><i className="fas fa-list-ol" aria-hidden="true" /></button>
                                    <button type="button" onMouseDown={preventToolbarBlur} onClick={insertLink} aria-label="Lien" title="Lien"><i className="fas fa-link" aria-hidden="true" /></button>
                                    <button type="button" onMouseDown={preventToolbarBlur} onClick={() => formatEditor('formatBlock', 'blockquote')} aria-label="Citation" title="Citation"><i className="fas fa-quote-left" aria-hidden="true" /></button>
                                    <button type="button" onMouseDown={preventToolbarBlur} onClick={insertImage} aria-label="Insérer une image par URL" title="Insérer une image par URL"><i className="fas fa-image" aria-hidden="true" /></button>
                                </div>
                            </>
                        )}

                        <div
                            ref={editorRef}
                            className={`wiki-rich-content${authenticated ? ' is-editable' : ''}`}
                            contentEditable={authenticated}
                            suppressContentEditableWarning
                            onInput={onEditorInput}
                            onClick={(event) => {
                                if (event.target.matches('input[type="checkbox"]')) {
                                    window.setTimeout(onEditorInput, 0);
                                }
                            }}
                            role="textbox"
                            aria-label="Contenu de la note"
                            aria-multiline="true"
                            tabIndex={authenticated ? 0 : -1}
                        />
                        {authenticated && (
                            <footer className="wiki-editor-footer">
                                <span role={error ? 'alert' : 'status'}>{error || (editorDirty ? 'Modifications non enregistrées' : '')}</span>
                                <button className="wiki-save-button" type="submit" disabled={busy || !editor.title.trim()}>
                                    <i className="fas fa-floppy-disk" aria-hidden="true" /><span>{busy ? 'Enregistrement…' : 'Enregistrer'}</span>
                                </button>
                            </footer>
                        )}
                    </form>
                </div>
            )}

            {confirmClose && (
                <div className="wiki-confirm-backdrop" role="presentation">
                    <section className="wiki-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="wiki-confirm-title">
                        <i className="fas fa-triangle-exclamation" aria-hidden="true" />
                        <h2 id="wiki-confirm-title">Modifications non enregistrées</h2>
                        <p>Voulez-vous enregistrer cette note avant de fermer&nbsp;?</p>
                        <div>
                            <button type="button" className="wiki-secondary-button" onClick={() => setConfirmClose(false)}>Continuer l’édition</button>
                            <button type="button" className="wiki-discard-button" onClick={() => { setConfirmClose(false); setEditor(null); }}>Fermer sans enregistrer</button>
                            <button type="button" className="wiki-save-button" onClick={saveNote} disabled={busy || !editor?.title.trim()}>
                                <i className="fas fa-floppy-disk" aria-hidden="true" /><span>Enregistrer</span>
                            </button>
                        </div>
                    </section>
                </div>
            )}

            {loginOpen && (
                <div className="timetable-modal-backdrop wiki-login-backdrop" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setLoginOpen(false);
                }}>
                    <section className="timetable-modal wiki-login-modal" role="dialog" aria-modal="true" aria-labelledby="wiki-login-title">
                        <button type="button" className="timetable-icon-button timetable-modal-close" aria-label="Fermer la connexion" onClick={() => setLoginOpen(false)}>
                            <i className="fas fa-times" aria-hidden="true" />
                        </button>
                        <span className="timetable-eyebrow">Accès réservé</span>
                        <h2 id="wiki-login-title">Connexion au wiki</h2>
                        <form onSubmit={login}>
                            <label className="timetable-search" htmlFor="wiki-password">
                                <span>Mot de passe administrateur</span>
                                <input id="wiki-password" autoFocus type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
                            </label>
                            {error && <p className="timetable-form-error" role="alert">{error}</p>}
                            <div className="timetable-modal-footer">
                                <button type="button" className="timetable-button is-secondary" onClick={() => setLoginOpen(false)}>Annuler</button>
                                <button type="submit" className="timetable-button" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
            <DockNav />
        </main>
    );
}
