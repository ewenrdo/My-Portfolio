'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export default function CreditsModal({ open, value, onClose, onSave }) {
    const [credits, setCredits] = useState(value || '');
    const [licenseUrl, setLicenseUrl] = useState('');
    useEffect(() => {
        if (open) {
            setCredits(typeof value === 'string' ? value : value?.credits || '');
            setLicenseUrl(typeof value === 'string' ? '' : value?.licenseUrl || '');
        }
    }, [open, value]);
    if (!open) return null;

    return createPortal(
        <div className="latex-modal-backdrop latex-credits-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
        }}>
            <form className="latex-credits-modal" role="dialog" aria-modal="true" aria-labelledby="latex-credits-title" onSubmit={(event) => {
                event.preventDefault();
                onSave({ credits, licenseUrl });
            }}>
                <button type="button" className="latex-modal-close" aria-label="Fermer" onClick={onClose}>×</button>
                <span className="latex-modal-kicker">DOCUMENT</span>
                <h2 id="latex-credits-title">Crédits &amp; Licence</h2>
                <label htmlFor="latex-credits-text">Texte des crédits / remerciements</label>
                <textarea id="latex-credits-text" rows={6} value={credits} onChange={(event) => setCredits(event.target.value)} placeholder="Ajoutez les crédits et remerciements du cours…" />
                <label htmlFor="latex-license-url">URL de la licence</label>
                <input
                    id="latex-license-url"
                    type="url"
                    value={licenseUrl}
                    onChange={(event) => setLicenseUrl(event.target.value)}
                    placeholder="https://creativecommons.org/licenses/by-nc-sa/4.0/"
                />
                <div className="latex-publish-modal-actions">
                    <button type="button" className="latex-cancel-button" onClick={onClose}>Annuler</button>
                    <button type="submit" className="latex-publish-button">Enregistrer les crédits</button>
                </div>
            </form>
        </div>
    , document.body);
}
