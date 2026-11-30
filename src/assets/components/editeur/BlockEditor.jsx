'use client';

import React, { useRef, useState } from 'react';
import BlockActionMenu from './BlockActionMenu';
import MathToolbar from './MathToolbar';
import { BLOCK_CATEGORIES } from '../../../lib/latex-blocks';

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
    carreaux: 'Grille petits carreaux',
    lstlisting: 'Bloc de code',
    itemize: 'Liste à puces',
    enumerate: 'Liste numérotée',
};

function contentArgumentIndex(block) {
    if (block.type === 'theorem') return 3;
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
        const admitted = block.args?.[2] === 'true'
            ? (block.args[0] === 'Propriété' ? ' (admise)' : ' (admis)')
            : '';
        return `${block.args?.[0] || 'Théorème'}${block.args?.[1] ? ` — ${block.args[1]}` : ''}${admitted}`;
    }
    if (block.type === 'method') return `Méthode${block.args?.[0] ? ` — ${block.args[0]}` : ''}`;
    return TITLES[block.type] || block.label || 'Paragraphe';
}

function AddBlockMenu({ index, onInsert, onClose }) {
    return (
        <div className="latex-slash-menu" role="dialog" aria-label="Ajouter un bloc">
            {BLOCK_CATEGORIES.map((category) => (
                <div className="latex-slash-category" key={category.label}>
                    <span>{category.label}</span>
                    {category.items.map(([type, label]) => (
                        <button key={type} type="button" onClick={() => { onInsert(index, type); onClose(); }}>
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
}) {
    const [slashMenuIndex, setSlashMenuIndex] = useState(null);
    const [draggedIndex, setDraggedIndex] = useState(null);
    const [fieldFocused, setFieldFocused] = useState(false);
    const activeField = useRef(null);

    function resizeTextarea(element) {
        if (!element) return;
        element.style.height = 'auto';
        element.style.height = `${element.scrollHeight}px`;
    }

    function focusField(event, field) {
        activeField.current = { ...field, element: event.currentTarget };
        setFieldFocused(true);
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
                <div><span className="latex-column-eyebrow">ÉDITION</span><strong>Contenu du cours</strong></div>
                <button type="button" className="latex-add-block-button" onClick={() => setSlashMenuIndex(slashMenuIndex === -1 ? null : -1)}>＋ Ajouter</button>
            </div>
            {slashMenuIndex === -1 && <AddBlockMenu index={blocks.length} onInsert={onInsertBlock} onClose={() => setSlashMenuIndex(null)} />}

            <div className="latex-block-canvas">
                {blocks.map((block, index) => {
                    const contentIndex = contentArgumentIndex(block);
                    const isRaw = block.type === 'raw';
                    const value = isRaw ? block.source : block.args?.[contentIndex] || '';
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
                                    {block.type === 'theorem' && (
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
                                                <textarea rows={1} ref={resizeTextarea} value={block.args?.[1] || ''} onFocus={(event) => focusField(event, { blockIndex: index, argIndex: 1 })} onBlur={() => setFieldFocused(false)} onChange={(event) => { resizeTextarea(event.currentTarget); onUpdateBlock(index, updateArg(block, 1, event.target.value)); }} placeholder="Titre du résultat" />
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
                                            <textarea rows={1} ref={resizeTextarea} value={block.args?.[0] || ''} onFocus={(event) => focusField(event, { blockIndex: index, argIndex: 0 })} onBlur={() => setFieldFocused(false)} onChange={(event) => { resizeTextarea(event.currentTarget); onUpdateBlock(index, updateArg(block, 0, event.target.value)); }} placeholder="Titre du bloc" />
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
                                                value={block.args?.[0] || ''}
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
                                    <AddBlockMenu index={index + 1} onInsert={onInsertBlock} onClose={() => setSlashMenuIndex(null)} />
                                )}
                            </div>
                        </article>
                    );
                })}
                {!blocks.length && <p className="latex-editor-empty">Choisissez un bloc pour commencer à construire votre cours.</p>}
                <button type="button" className="latex-canvas-add" onClick={() => setSlashMenuIndex(blocks.length)}>＋ Ajouter un bloc</button>
                {slashMenuIndex === blocks.length && <AddBlockMenu index={blocks.length} onInsert={onInsertBlock} onClose={() => setSlashMenuIndex(null)} />}
            </div>
            <MathToolbar visible={fieldFocused} onInsert={insertToolbarText} />
        </div>
    );
}
