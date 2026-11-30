'use client';

import React, { useEffect, useState } from 'react';

export default function CreditsModal({ open, value, onClose, onSave }) {
    const [credits, setCredits] = useState(value || '');
    useEffect(() => {
        if (open) setCredits(value || '');
    }, [open, value]);
    if (!open) return null;

    return (
        <div className="latex-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
        }}>
            <form className="latex-credits-modal" role="dialog" aria-modal="true" aria-labelledby="latex-credits-title" onSubmit={(event) => {
                event.preventDefault();
                onSave(credits);
            }}>
                <button type="button" className="latex-modal-close" aria-label="Fermer" onClick={onClose}>×</button>
                <span className="latex-modal-kicker">DOCUMENT</span>
                <h2 id="latex-credits-title">Crédits &amp; Licence</h2>
                <label htmlFor="latex-credits-text">Remerciements et crédits</label>
                <textarea id="latex-credits-text" rows={8} value={credits} onChange={(event) => setCredits(event.target.value)} placeholder="Ajoutez les crédits et remerciements du cours…" />
                <p>La commande <code>\ccbyncsa</code> est conservée et affichée comme badge de licence.</p>
                <div className="latex-publish-modal-actions">
                    <button type="button" className="latex-cancel-button" onClick={onClose}>Annuler</button>
                    <button type="submit" className="latex-publish-button">Enregistrer les crédits</button>
                </div>
            </form>
        </div>
    );
}
