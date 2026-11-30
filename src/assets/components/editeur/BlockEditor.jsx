'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import BlockActionMenu from './BlockActionMenu';
import MathToolbar from './MathToolbar';
import { BLOCK_CATEGORIES } from '../../../lib/latex-blocks';
import { stripLatexComments } from '../../../lib/latex-parser';

const TITLES = {
    docTitle: 'Titre du cours',
    section: 'Section',
    subsection: 'Sous-section',
    subsubsection: 'Sous-sous-section',
    courseEnd: 'Fin du cours',
    definition: 'Définition',
    disclaimer: 'Attention majeure',
    theorem: 'Théorème / Propriété',
    method: 'Méthode',
    tip: 'Astuce',
    remark: 'Remarque',
    reminder: 'Rappel',
    ndlr: 'Note de rédaction',
    problem: 'Problème',
    attention: 'Attention',
    illustration: 'Illustration',
    vocabulary: 'Vocabulaire',
    example: 'Exemple',
    cexample: 'Contre-exemple',
    training: 'Application',
    toTrain: 'Pour s’entraîner',
    proof: 'Preuve',
    carreaux: 'Grille petits carreaux',
    lstlisting: 'Bloc de code',
    itemize: 'Liste à puces',
    enumerate: 'Liste numérotée',
};

function contentArgumentIndex(block) {
    if (block.type === 'theorem') return block.args?.length === 1 ? 0 : 3;
    if (['method', 'tip'].includes(block.type)) return 1;
    return 0;
}

function blockTone(type) {
    if (['definition', 'toTrain'].includes(type)) return 'blue';
    if (['disclaimer', 'attention', 'theorem'].includes(type)) return 'pink';
    if (['method', 'vocabulary'].includes(type)) return 'purple';
    if (['illustration', 'training', 'tip', 'carreaux'].includes(type)) return 'green';
    if (type === 'remark') return 'orange';
    if (type === 'reminder') return 'yellow';
    if (type === 'problem') return 'problem';
    if (['example', 'cexample'].includes(type)) return 'cyan';
    if (['section', 'subsection', 'subsubsection', 'docTitle', 'courseEnd'].includes(type)) return 'structure';
    return 'neutral';
}

function blockHeading(block) {
    if (block.type === 'disclaimer') return 'ATTENTION :';
    if (block.type === 'tip') return `Astuce${block.args?.[0] ? ` — ${block.args[0]}` : ''}`;
    if (block.type === 'theorem') {
        if (block.args?.length === 1) return 'Théorème';
        const admitted = block.args?.[2] === 'true'
            ? (block.args[0] === 'Propriété' ? <em> (admise)</em> : <em> (admis)</em>)
            : '';
        return <>{block.args?.[0] || 'Théorème'}{block.args?.[1] ? ` : ${block.args[1]}` : ''}{admitted}</>;
    }
    if (block.type === 'proof') return 'Preuve';
    if (block.type === 'method') return `Méthode${block.args?.[0] ? ` — ${block.args[0]}` : ''}`;
    return TITLES[block.type] || block.label || 'Paragraphe';
}

function AddBlockMenu({ index, onInsert, onClose, anchorRef }) {
    const menuRef = useRef(null);
    const [position, setPosition] = useState(null);
    useLayoutEffect(() => {
        function placeMenu() {
            const menu = menuRef.current;
            if (!menu) return;
            const anchor = anchorRef?.current || menu.parentElement;
            const rect = anchor?.getBoundingClientRect();
            if (!rect) return;
            const bounds = menu.getBoundingClientRect();
            const gap = 8;
            const openAbove = window.innerHeight - rect.bottom < bounds.height + gap && rect.top > bounds.height + gap;
            setPosition({
                position: 'fixed',
                top: Math.max(8, Math.min(window.innerHeight - bounds.height - 8, openAbove ? rect.top - bounds.height - gap : rect.bottom + gap)),
                left: Math.max(8, Math.min(window.innerWidth - bounds.width - 8, rect.left)),
            });
        }
        placeMenu();
        window.addEventListener('resize', placeMenu);
        window.addEventListener('scroll', placeMenu, true);
        return () => {
            window.removeEventListener('resize', placeMenu);
            window.removeEventListener('scroll', placeMenu, true);
        };
    }, [anchorRef]);
    return (
        <div className="latex-slash-menu" role="dialog" aria-label="Ajouter un bloc" ref={menuRef} style={position || undefined}>
            {BLOCK_CATEGORIES.map((category) => (
                <div className="latex-slash-category" key={category.label}>
                    <span>{category.label}</span>
                    {category.items.map(([type, label]) => (
                        <button key={type} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { onInsert(index, type); onClose(); }}>
                            <span className={`latex-menu-type-dot tone-${blockTone(type)}`} />
                            {label}
                        </button>
                    ))}
                </div>
            ))}
        </div>
    );
}

function updateArg(block, argIndex, value) {
    const args = [...(block.args || [])];
    args[argIndex] = value;
    return { ...block, args, changed: true };
}

export default function BlockEditor({
    blocks,
    view,
    onUpdateBlock,
    onUpdateRawBlock,
    onInsertBlock,
    onMoveBlock,
    onDuplicateBlock,
    onTransformBlock,
    onDeleteBlock,
    title = '',
    onTitleChange,
}) {
    const [slashMenuIndex, setSlashMenuIndex] = useState(null);
    const [draggedIndex, setDraggedIndex] = useState(null);
    const [fieldFocused, setFieldFocused] = useState(false);
    const [matrixConfig, setMatrixConfig] = useState(null);
    const activeField = useRef(null);
    const topAddAnchor = useRef(null);
    const canvasAddAnchor = useRef(null);
    const inlineMenuAnchor = useRef(null);
    inlineMenuAnchor.current = activeField.current?.element || null;

    function resizeTextarea(element) {
        if (!element) return;
        element.style.height = 'auto';
        element.style.height = `${element.scrollHeight}px`;
    }

    function focusField(event, field) {
        activeField.current = { ...field, element: event.currentTarget };
        setFieldFocused(true);
    }

    function requestMatrix(index) {
        setMatrixConfig({ index, rows: 2, columns: 2, delimiter: 'pmatrix', mode: 'display', insertAtCursor: fieldFocused });
        setSlashMenuIndex(null);
    }

    function insertMatrix(config, preset = 'zeros') {
        if (!config) return;
        const { rows, columns, delimiter, mode, index } = config;
        const cells = Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => {
            if (preset === 'identity') return row === column ? '1' : '0';
            if (preset === 'ellipsis') {
                if (row === column) return row === rows - 1 ? '1' : '0';
                if (row < column && column === columns - 1) return '\\cdots';
                if (row > column && row === rows - 1) return '\\vdots';
                if (row === column + 1) return '\\ddots';
            }
            return '0';
        }).join(' & ')).join(' \\\\ ');
        const source = `${mode === 'display' ? '$$' : '$'}\\begin{${delimiter}}${cells}\\end{${delimiter}}${mode === 'display' ? '$$' : '$'}`;
        const active = activeField.current;
        if (config.insertAtCursor && active?.element?.isConnected && document.activeElement !== active.element) active.element.focus();
        if (config.insertAtCursor && active?.element?.isConnected) {
            const element = active.element;
            const start = element.selectionStart ?? element.value.length;
            const end = element.selectionEnd ?? start;
            const updated = `${element.value.slice(0, start)}${source}${element.value.slice(end)}`;
            if (active.argIndex === null) onUpdateRawBlock(active.blockIndex, updated);
            else onUpdateBlock(active.blockIndex, updateArg(blocks[active.blockIndex], active.argIndex, updated));
            requestAnimationFrame(() => {
                element.focus();
                element.setSelectionRange(start + source.length, start + source.length);
            });
        } else {
            onInsertBlock(index, 'raw', source);
        }
        setMatrixConfig(null);
    }

    function insertMenuBlock(index, type) {
        if (type === 'matrix') requestMatrix(index);
        else onInsertBlock(index, type);
    }

    function insertToolbarText(tool) {
        if (!activeField.current) return;
        const { blockIndex, argIndex, element } = activeField.current;
        const selectionStart = element.selectionStart ?? element.value.length;
        const selectionEnd = element.selectionEnd ?? selectionStart;
        const selected = element.value.slice(selectionStart, selectionEnd);
        const inner = selected || tool.placeholder || '';
        const inserted = tool.placeholder === '' && tool.before.endsWith('{}{}{}')
            ? tool.before
            : tool.placeholder === '' && tool.before.endsWith('{}{}')
                ? tool.before
                : `${tool.before}${inner}${tool.after}`;
        const cursorStart = selectionStart + tool.before.length;
        const cursorEnd = cursorStart + inner.length;
        const updatedValue = `${element.value.slice(0, selectionStart)}${inserted}${element.value.slice(selectionEnd)}`;
        if (argIndex === null) onUpdateRawBlock(blockIndex, updatedValue);
        else onUpdateBlock(blockIndex, updateArg(blocks[blockIndex], argIndex, updatedValue));
        requestAnimationFrame(() => {
            element.focus();
            element.setSelectionRange(cursorStart, cursorEnd);
        });
    }

    return (
        <div className={`latex-editor-column ${fieldFocused ? 'has-focused-field' : ''}`}>
            <div className="latex-editor-column-header">
                <div className="latex-editor-heading-content">
                    <span className="latex-column-eyebrow">ÉDITION</span>
                    <strong>Contenu du cours</strong>
                    <label className="latex-course-title-field">
                        <span>Titre du cours</span>
                        <input value={title} onChange={(event) => onTitleChange?.(event.target.value)} placeholder="Sans titre" />
                    </label>
                </div>
                <button ref={topAddAnchor} type="button" className="latex-add-block-button" onClick={() => setSlashMenuIndex(slashMenuIndex === -1 ? null : -1)}>＋ Ajouter</button>
            </div>
            {slashMenuIndex === -1 && <AddBlockMenu index={blocks.length} anchorRef={topAddAnchor} onInsert={insertMenuBlock} onClose={() => setSlashMenuIndex(null)} />}

            <div className="latex-block-canvas">
                {blocks.map((block, index) => {
                    if (block.type === 'comment') return null;
                    const contentIndex = contentArgumentIndex(block);
                    const isRaw = block.type === 'raw';
                    const value = isRaw
                        ? stripLatexComments(block.source)
                        : block.type === 'lstlisting'
                            ? block.args?.[contentIndex] || ''
                            : stripLatexComments(block.args?.[contentIndex] || '');
                    if (block.type === 'pageBreak') {
                        return (
                            <div className="latex-page-break" key={`${index}-page-break`}>
                                <span>Saut de page (<code>\newpage</code>)</span>
                                <button type="button" onClick={() => onDeleteBlock(index)} aria-label="Supprimer le saut de page">×</button>
                            </div>
                        );
                    }
                    return (
                        <article
                            key={`${index}-${block.command || block.type}`}
                            className={`latex-block-card tone-${blockTone(block.type)} ${draggedIndex === index ? 'is-dragging' : ''}`}
                            onDragOver={(event) => event.preventDefault()}
                            onDrop={(event) => {
                                event.preventDefault();
                                const from = Number(event.dataTransfer.getData('text/plain'));
                                onMoveBlock(from, index, true);
                                setDraggedIndex(null);
                            }}
                        >
                            <div className="latex-block-side-actions">
                                <BlockActionMenu
                                    index={index}
                                    onDuplicate={onDuplicateBlock}
                                    onTransform={onTransformBlock}
                                    onDelete={onDeleteBlock}
                                    onInsert={(position) => setSlashMenuIndex(position - 1)}
                                    onDragStart={() => setDraggedIndex(index)}
                                    onDragEnd={() => setDraggedIndex(null)}
                                    onMove={(blockIndex, direction) => onMoveBlock(blockIndex, direction, false)}
                                />
                            </div>
                            <div className="latex-block-body">
                                <header className="latex-block-heading">
                                    <span className="latex-block-type">{blockHeading(block)}</span>
                                </header>
                                <div className="latex-block-fields">
                                    {block.type === 'theorem' && block.args?.length !== 1 && (
                                        <div className="latex-block-meta">
                                            <label>
                                                <span>Type</span>
                                                <select value={block.args?.[0] || 'Théorème'} onChange={(event) => onUpdateBlock(index, updateArg(block, 0, event.target.value))}>
                                                    <option>Théorème</option>
                                                    <option>Propriété</option>
                                                </select>
                                            </label>
                                            <label>
                                                <span>Titre</span>
                                                <textarea rows={1} ref={resizeTextarea} value={stripLatexComments(block.args?.[1] || '')} onFocus={(event) => focusField(event, { blockIndex: index, argIndex: 1 })} onBlur={() => setFieldFocused(false)} onChange={(event) => { resizeTextarea(event.currentTarget); onUpdateBlock(index, updateArg(block, 1, event.target.value)); }} placeholder="Titre du résultat" />
                                            </label>
                                            <label className="latex-admitted-switch">
                                                <input type="checkbox" checked={block.args?.[2] === 'true'} onChange={(event) => onUpdateBlock(index, updateArg(block, 2, String(event.target.checked)))} />
                                                <span>Admis(e)</span>
                                            </label>
                                        </div>
                                    )}
                                    {['method', 'tip'].includes(block.type) && (
                                        <label className="latex-block-title-input">
                                            <span>Titre</span>
                                            <textarea rows={1} ref={resizeTextarea} value={stripLatexComments(block.args?.[0] || '')} onFocus={(event) => focusField(event, { blockIndex: index, argIndex: 0 })} onBlur={() => setFieldFocused(false)} onChange={(event) => { resizeTextarea(event.currentTarget); onUpdateBlock(index, updateArg(block, 0, event.target.value)); }} placeholder="Titre du bloc" />
                                        </label>
                                    )}
                                    {block.type === 'carreaux' && (
                                        <label className="latex-block-title-input">
                                            <span>Nombre de lignes</span>
                                            <input type="number" min="1" max="40" value={block.args?.[0] || '6'} onChange={(event) => onUpdateBlock(index, updateArg(block, 0, event.target.value))} />
                                        </label>
                                    )}
                                    {!['carreaux', 'docTitle', 'section', 'subsection', 'subsubsection', 'courseEnd'].includes(block.type) && (
                                        <label className={`latex-block-content ${block.type === 'lstlisting' || isRaw ? 'is-code' : ''}`}>
                                            <span>{isRaw ? 'Paragraphe ou LaTeX personnalisé' : 'Contenu'}</span>
                                            <textarea
                                                ref={resizeTextarea}
                                                value={value}
                                                rows={Math.max(1, value.split('\n').length)}
                                                spellCheck={block.type !== 'lstlisting'}
                                                onFocus={(event) => focusField(event, { blockIndex: index, argIndex: isRaw ? null : contentIndex })}
                                                onBlur={() => setFieldFocused(false)}
                                                onKeyDown={(event) => {
                                                    if (event.key === '/' && !event.currentTarget.value.slice(0, event.currentTarget.selectionStart).split('\n').pop().trim()) {
                                                        event.preventDefault();
                                                        setSlashMenuIndex(index);
                                                    }
                                                }}
                                                onChange={(event) => {
                                                    resizeTextarea(event.currentTarget);
                                                    if (isRaw) onUpdateRawBlock(index, event.target.value);
                                                    else onUpdateBlock(index, updateArg(block, contentIndex, event.target.value));
                                                }}
                                                placeholder={isRaw ? 'Écrivez un paragraphe… Tapez / pour ajouter un bloc.' : 'Écrivez votre contenu…'}
                                            />
                                        </label>
                                    )}
                                    {['docTitle', 'section', 'subsection', 'subsubsection', 'courseEnd'].includes(block.type) && (
                                        <label className="latex-block-title-input">
                                            <span>{block.type === 'docTitle' ? 'Titre du cours' : blockHeading(block)}</span>
                                            <textarea
                                                rows={1}
                                                ref={resizeTextarea}
                                                value={stripLatexComments(block.args?.[0] || '')}
                                                onFocus={(event) => focusField(event, { blockIndex: index, argIndex: 0 })}
                                                onBlur={() => setFieldFocused(false)}
                                                onChange={(event) => { resizeTextarea(event.currentTarget); onUpdateBlock(index, updateArg(block, 0, event.target.value)); }}
                                                placeholder="Saisissez le titre"
                                            />
                                        </label>
                                    )}
                                    {block.type === 'carreaux' && (
                                        <div className="latex-grid-preview" aria-label={`${block.args?.[0] || 6} lignes de grille`}>
                                            {Array.from({ length: Math.min(40, Math.max(1, Number.parseInt(block.args?.[0], 10) || 6)) }, (_, row) => <span key={row} />)}
                                        </div>
                                    )}
                                </div>
                                {slashMenuIndex === index && (
                                    <AddBlockMenu index={index + 1} anchorRef={inlineMenuAnchor} onInsert={insertMenuBlock} onClose={() => setSlashMenuIndex(null)} />
                                )}
                            </div>
                        </article>
                    );
                })}
                {!blocks.length && <p className="latex-editor-empty">Choisissez un bloc pour commencer à construire votre cours.</p>}
                <button ref={canvasAddAnchor} type="button" className="latex-canvas-add" onClick={() => setSlashMenuIndex(blocks.length)}>＋ Ajouter un bloc</button>
                {slashMenuIndex === blocks.length && <AddBlockMenu index={blocks.length} anchorRef={canvasAddAnchor} onInsert={insertMenuBlock} onClose={() => setSlashMenuIndex(null)} />}
            </div>
            <MathToolbar visible={fieldFocused} onInsert={insertToolbarText} onMatrix={() => requestMatrix(blocks.length)} />
            {matrixConfig && (
                <MatrixModal
                    config={matrixConfig}
                    onChange={setMatrixConfig}
                    onClose={() => setMatrixConfig(null)}
                    onInsert={insertMatrix}
                />
            )}
        </div>
    );
}

function MatrixModal({ config, onChange, onClose, onInsert }) {
    const update = (key, value) => onChange((current) => ({ ...current, [key]: value }));
    return (
        <div className="latex-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
        }}>
            <form className="latex-matrix-modal" role="dialog" aria-modal="true" aria-labelledby="latex-matrix-title" onSubmit={(event) => {
                event.preventDefault();
                onInsert(config);
            }}>
                <button type="button" className="latex-modal-close" aria-label="Fermer" onClick={onClose}>×</button>
                <span className="latex-modal-kicker">OUTILS MATHÉMATIQUES</span>
                <h2 id="latex-matrix-title">Insérer une matrice</h2>
                <div className="latex-matrix-dimensions">
                    <label>Lignes
                        <input type="number" min="1" max="10" value={config.rows} onChange={(event) => update('rows', Math.min(10, Math.max(1, Number(event.target.value) || 1)))} />
                    </label>
                    <label>Colonnes
                        <input type="number" min="1" max="10" value={config.columns} onChange={(event) => update('columns', Math.min(10, Math.max(1, Number(event.target.value) || 1)))} />
                    </label>
                </div>
                <label htmlFor="latex-matrix-delimiter">Délimiteurs</label>
                <select id="latex-matrix-delimiter" value={config.delimiter} onChange={(event) => update('delimiter', event.target.value)}>
                    <option value="pmatrix">Parenthèses</option>
                    <option value="bmatrix">Crochets</option>
                    <option value="vmatrix">Déterminant</option>
                    <option value="matrix">Sans délimiteur</option>
                </select>
                <label htmlFor="latex-matrix-mode">Mode d’insertion</label>
                <select id="latex-matrix-mode" value={config.mode} onChange={(event) => update('mode', event.target.value)}>
                    <option value="display">Équation centrée</option>
                    <option value="inline">Math inline</option>
                </select>
                <div className="latex-matrix-presets">
                    <button type="button" onClick={() => onInsert(config, 'identity')} disabled={config.rows !== config.columns}>Matrice identité</button>
                    <button type="button" onClick={() => onInsert(config, 'ellipsis')} disabled={config.rows !== config.columns}>Points de suspension</button>
                </div>
                <div className="latex-publish-modal-actions">
                    <button type="button" className="latex-cancel-button" onClick={onClose}>Annuler</button>
                    <button type="submit" className="latex-publish-button">Insérer la matrice</button>
                </div>
            </form>
        </div>
    );
}
