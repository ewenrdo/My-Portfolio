'use client';

import React from 'react';
import katex from 'katex';
import { LATEX_KATEX_MACROS } from '../../../lib/latex-parser';

function renderMath(text = '') {
    const parts = [];
    const formula = /(\$\$[\s\S]+?\$\$|\$[^$\n]+\$)/g;
    let start = 0;
    let match;
    while ((match = formula.exec(text)) !== null) {
        if (match.index > start) parts.push(text.slice(start, match.index));
        const displayMode = match[0].startsWith('$$');
        const source = displayMode ? match[0].slice(2, -2) : match[0].slice(1, -1);
        parts.push(
            <span
                className={displayMode ? 'latex-preview-display-math' : ''}
                key={`math-${match.index}`}
                dangerouslySetInnerHTML={{
                    __html: katex.renderToString(source, {
                        displayMode,
                        macros: LATEX_KATEX_MACROS,
                        throwOnError: false,
                    }),
                }}
            />,
        );
        start = formula.lastIndex;
    }
    if (start < text.length) parts.push(text.slice(start));
    return parts;
}

function roman(value) {
    const numerals = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let number = value;
    let result = '';
    numerals.forEach(([amount, numeral]) => {
        while (number >= amount) {
            result += numeral;
            number -= amount;
        }
    });
    return result;
}

function listItems(source = '') {
    return source.split(/\\item\b/).slice(1).map((item) => item.trim()).filter(Boolean);
}

function PreviewBlock({ block, sectionCount, subsectionCount }) {
    const type = block.type;
    const args = block.args || [];
    const content = type === 'theorem' ? args[3] || ''
        : ['method', 'tip'].includes(type) ? args[1] || ''
            : args[0] || '';

    if (type === 'docTitle') return <h1 className="latex-paper-title">{renderMath(args[0] || '')}</h1>;
    if (type === 'section') return <h2 className="latex-paper-section"><span>{roman(sectionCount)}.</span>{renderMath(args[0] || '')}</h2>;
    if (type === 'subsection') return <h3 className="latex-paper-subsection"><span>{String.fromCharCode(64 + Math.min(subsectionCount, 26))}.</span>{renderMath(args[0] || '')}</h3>;
    if (type === 'subsubsection') return <h4 className="latex-paper-subsubsection">{renderMath(args[0] || '')}</h4>;
    if (type === 'courseEnd') return <div className="latex-paper-course-end">{renderMath(args[0] || '')}</div>;
    if (type === 'carreaux') {
        const rows = Math.min(40, Math.max(1, Number.parseInt(args[0], 10) || 6));
        return <div className="latex-paper-grid" style={{ '--grid-rows': rows }} aria-label={`${rows} lignes de grille`} />;
    }
    if (type === 'lstlisting') return <pre className="latex-paper-code">{content}</pre>;
    if (type === 'itemize' || type === 'enumerate') {
        const List = type === 'itemize' ? 'ul' : 'ol';
        return <List className="latex-paper-list">{listItems(content).map((item, index) => <li key={index}>{renderMath(item)}</li>)}</List>;
    }
    if (type === 'raw') {
        if (!block.source.trim()) return null;
        return <p className="latex-paper-paragraph">{renderMath(block.source.trim())}</p>;
    }

    const callouts = {
        definition: { label: 'Définition', icon: 'fa-book-open', color: 'blue' },
        disclaimer: { label: 'ATTENTION :', icon: 'fa-triangle-exclamation', color: 'pink' },
        theorem: { label: args[0] || 'Théorème', icon: 'fa-square-root-variable', color: 'theorem' },
        method: { label: `Méthode${args[0] ? ` — ${args[0]}` : ''}`, icon: 'fa-list-check', color: 'purple' },
        tip: { label: `Astuce${args[0] ? ` — ${args[0]}` : ''}`, icon: 'fa-lightbulb', color: 'green' },
        remark: { label: 'Remarque', icon: 'fa-circle-info', color: 'orange' },
        reminder: { label: 'Rappel', icon: 'fa-bell', color: 'yellow' },
        ndlr: { label: 'Note de rédaction', icon: 'fa-pen', color: 'gray' },
        problem: { label: 'Problème', icon: 'fa-circle-question', color: 'problem' },
        attention: { label: 'Attention', icon: 'fa-triangle-exclamation', color: 'pink' },
        illustration: { label: 'Illustration', icon: 'fa-image', color: 'green' },
        vocabulary: { label: 'Vocabulaire', icon: 'fa-book', color: 'purple' },
        example: { label: 'Exemple', icon: 'fa-lightbulb', color: 'cyan' },
        cexample: { label: 'Contre-exemple', icon: 'fa-ban', color: 'cyan' },
        training: { label: 'Application', icon: 'fa-pen-to-square', color: 'green' },
        toTrain: { label: 'Pour s’entraîner', icon: 'fa-dumbbell', color: 'blue' },
    };
    const callout = callouts[type];
    if (!callout) return null;
    const admitted = type === 'theorem' && args[2] === 'true'
        ? (args[0] === 'Propriété' ? ' (admise)' : ' (admis)')
        : '';
    return (
        <aside className={`latex-paper-callout tone-${callout.color}`}>
            <div className="latex-paper-callout-title">
                <i className={`fas ${callout.icon}`} aria-hidden="true" />
                <strong>{callout.label}{admitted && <em>{admitted}</em>}</strong>
                {type === 'theorem' && args[1] && <span>— {args[1]}</span>}
            </div>
            <div className="latex-paper-callout-content">{renderMath(content)}</div>
        </aside>
    );
}

export default function LivePreview({ blocks, view }) {
    let sectionCount = 0;
    let subsectionCount = 0;
    return (
        <section className={`latex-preview-column ${view === 'split' ? 'is-split' : ''}`} aria-label="Aperçu du document">
            <div className="latex-editor-column-header">
                <div><span className="latex-column-eyebrow">APERÇU LIVE</span><strong>Rendu du document</strong></div>
                <span className="latex-live-indicator"><i /> En direct</span>
            </div>
            <div className="latex-paper-scroll">
                <article className="latex-paper">
                    <div className="latex-paper-topline"><span>COURS DE MATHÉMATIQUES</span><span>APERÇU</span></div>
                    {blocks.map((block, index) => {
                        if (block.type === 'section') {
                            sectionCount += 1;
                            subsectionCount = 0;
                        }
                        if (block.type === 'subsection') subsectionCount += 1;
                        return <PreviewBlock key={`${index}-${block.type}`} block={block} sectionCount={sectionCount} subsectionCount={subsectionCount || 1} />;
                    })}
                    <footer className="latex-paper-footer"><span>Document de travail</span><span>•</span><span>Mathtex Studio</span></footer>
                </article>
            </div>
        </section>
    );
}
