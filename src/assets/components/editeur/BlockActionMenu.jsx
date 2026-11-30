'use client';

import React, { useEffect, useRef, useState } from 'react';

const TRANSFORM_OPTIONS = [
    ['section', 'Section'],
    ['subsection', 'Sous-section'],
    ['definition', 'Définition'],
    ['theorem', 'Théorème / propriété'],
    ['method', 'Méthode'],
    ['tip', 'Astuce'],
    ['remark', 'Remarque'],
    ['example', 'Exemple'],
];

export default function BlockActionMenu({ index, onMove, onDuplicate, onTransform, onDelete, onInsert, onDragStart, onDragEnd }) {
    const [open, setOpen] = useState(false);
    const [showTransforms, setShowTransforms] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        function closeMenu(event) {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setOpen(false);
                setShowTransforms(false);
            }
        }
        document.addEventListener('mousedown', closeMenu);
        return () => document.removeEventListener('mousedown', closeMenu);
    }, []);

    return (
        <div className="latex-block-menu-wrap" ref={menuRef}>
            <button
                type="button"
                className="latex-block-grip"
                draggable
                aria-label="Actions du bloc — glisser pour réordonner"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
                onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', String(index));
                    onDragStart();
                }}
                onDragEnd={onDragEnd}
            >
                <i className="fas fa-grip-vertical" aria-hidden="true" />
            </button>
            {open && (
                <div className="latex-block-menu" role="menu">
                    <button type="button" role="menuitem" onClick={() => { onInsert(index + 1); setOpen(false); }}>＋ Ajouter un bloc en dessous</button>
                    <button type="button" role="menuitem" onClick={() => { onMove(index, -1); setOpen(false); }}>↑ Monter</button>
                    <button type="button" role="menuitem" onClick={() => { onMove(index, 1); setOpen(false); }}>↓ Descendre</button>
                    <button type="button" role="menuitem" onClick={() => { onDuplicate(index); setOpen(false); }}>▣ Dupliquer</button>
                    <button type="button" role="menuitem" aria-expanded={showTransforms} onClick={() => setShowTransforms((value) => !value)}>⇄ Transformer en…</button>
                    {showTransforms && (
                        <div className="latex-transform-options">
                            {TRANSFORM_OPTIONS.map(([type, label]) => (
                                <button key={type} type="button" role="menuitem" onClick={() => { onTransform(index, type); setOpen(false); setShowTransforms(false); }}>{label}</button>
                            ))}
                        </div>
                    )}
                    <button type="button" role="menuitem" className="is-danger" onClick={() => { onDelete(index); setOpen(false); }}>× Supprimer</button>
                </div>
            )}
        </div>
    );
}
