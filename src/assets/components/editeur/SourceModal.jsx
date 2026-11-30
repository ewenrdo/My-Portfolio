'use client';

import React from 'react';

export default function SourceModal({ source, onClose }) {
    return (
        <div className="latex-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
        }}>
            <section className="latex-source-modal" role="dialog" aria-modal="true" aria-labelledby="latex-source-title">
                <header>
                    <div><span className="latex-modal-kicker">INSPECTION</span><h2 id="latex-source-title">Code .tex généré</h2></div>
                    <button type="button" className="latex-modal-close" aria-label="Fermer" onClick={onClose}>×</button>
                </header>
                <pre>{source}</pre>
                <button type="button" className="latex-cancel-button" onClick={onClose}>Fermer</button>
            </section>
        </div>
    );
}
