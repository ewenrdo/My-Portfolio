'use client';

import React from 'react';

const TOOLS = [
    { label: 'Gras', title: 'Gras', before: '\\textbf{', after: '}', placeholder: 'texte', group: 'format' },
    { label: 'Italique', title: 'Italique', before: '\\textit{', after: '}', placeholder: 'texte', group: 'format' },
    { label: '$x$', title: 'Formule inline', before: '$', after: '$', placeholder: 'x', group: 'math' },
    { label: '$$x$$', title: 'Formule centrée', before: '$$', after: '$$', placeholder: 'x', group: 'math' },
    { label: '\\indic', title: 'Indicatrice', before: '\\indic{', after: '}', placeholder: 'A', group: 'math' },
    { label: '\\function', title: 'Fonction', before: '\\function{}{}{}', after: '', placeholder: '', group: 'math' },
    { label: 'ℝ', title: 'Ensemble des réels', before: '\\mathbb{R}', after: '', placeholder: '', group: 'sets' },
    { label: 'ℕ', title: 'Ensemble des naturels', before: '\\mathbb{N}', after: '', placeholder: '', group: 'sets' },
    { label: '\\frac', title: 'Fraction', before: '\\frac{}{}', after: '', placeholder: '', group: 'math' },
];

export default function MathToolbar({ onInsert, visible, onMatrix }) {
    return (
        <div className={`latex-math-toolbar ${visible ? 'is-visible' : ''}`} role="toolbar" aria-label="Outils mathématiques et mise en forme" aria-hidden={!visible}>
            <span className="latex-toolbar-label">Mise en forme</span>
            {TOOLS.map((tool) => (
                <button
                    key={tool.label}
                    type="button"
                    title={tool.title}
                    aria-label={tool.title}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onInsert(tool)}
                >
                    {tool.label}
                </button>
            ))}
            <button type="button" title="Insérer une matrice" aria-label="Insérer une matrice" onMouseDown={(event) => event.preventDefault()} onClick={onMatrix}>
                <i className="fas fa-table-cells" aria-hidden="true" /> Matrice
            </button>
        </div>
    );
}
