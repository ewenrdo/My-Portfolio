'use client';

import React from 'react';
import katex from 'katex';
import { extractKatexMacros, extractPreviewMetadata } from '../../../lib/latex-preview';

function readGroup(source, start) {
    if (source[start] !== '{') return null;
    let depth = 1;
    for (let index = start + 1; index < source.length; index += 1) {
        if (source[index] === '\\') {
            index += 1;
            continue;
        }
        if (source[index] === '{') depth += 1;
        if (source[index] === '}' && --depth === 0) {
            return { value: source.slice(start + 1, index), end: index + 1 };
        }
    }
    return null;
}

function renderLatexText(text = '', macros = {}) {
    const parts = [];
    let plain = '';
    let index = 0;
    const flush = () => {
        if (plain) parts.push(plain);
        plain = '';
    };
    while (index < text.length) {
        const remaining = text.slice(index);
        const math = remaining.match(/^\$\$([\s\S]+?)\$\$|^\$([^$\n]+)\$/);
        if (math) {
            flush();
            const displayMode = Boolean(math[1]);
            const source = math[1] || math[2];
            parts.push(
                <span
                    className={displayMode ? 'latex-preview-display-math' : ''}
                    key={`math-${index}`}
                    dangerouslySetInnerHTML={{
                        __html: katex.renderToString(source, {
                            displayMode,
                            macros,
                            throwOnError: false,
                        }),
                    }}
                />,
            );
            index += math[0].length;
            continue;
        }
        if (text.startsWith('\\\\', index)) {
            flush();
            parts.push(<br key={`break-${index}`} />);
            index += 2;
            continue;
        }
        const formatting = text.slice(index).match(/^\\(textbf|textit|emph|underline)\s*\{/);
        if (formatting) {
            const open = index + formatting[0].lastIndexOf('{');
            const group = readGroup(text, open);
            if (group) {
                flush();
                const Tag = formatting[1] === 'textbf' ? 'strong'
                    : formatting[1] === 'underline' ? 'u' : 'em';
                parts.push(<Tag key={`format-${index}`}>{renderLatexText(group.value, macros)}</Tag>);
                index = group.end;
                continue;
            }
        }
        const escaped = text.slice(index).match(/^\\([%#$&_{}])/);
        if (escaped) {
            plain += escaped[1];
            index += escaped[0].length;
            continue;
        }
        plain += text[index];
        index += 1;
    }
    flush();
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

function PreviewBlock({ block, sectionCount, subsectionCount, macros }) {
    const type = block.type;
    const args = block.args || [];
    const content = type === 'theorem' ? (args.length === 1 ? args[0] : args[3]) || ''
        : ['method', 'tip'].includes(type) ? args[1] || ''
            : args[0] || '';

    if (type === 'docTitle') return <h1 className="latex-paper-title">{renderLatexText(args[0] || '', macros)}</h1>;
    if (type === 'section') return <h2 className="latex-paper-section"><span>{roman(sectionCount)}.</span>{renderLatexText(args[0] || '', macros)}</h2>;
    if (type === 'subsection') return <h3 className="latex-paper-subsection"><span>{String.fromCharCode(64 + Math.min(subsectionCount, 26))}.</span>{renderLatexText(args[0] || '', macros)}</h3>;
    if (type === 'subsubsection') return <h4 className="latex-paper-subsubsection">{renderLatexText(args[0] || '', macros)}</h4>;
    if (type === 'courseEnd') return <div className="latex-paper-course-end">{renderLatexText(args[0] || '', macros)}</div>;
    if (type === 'carreaux') {
        const rows = Math.min(40, Math.max(1, Number.parseInt(args[0], 10) || 6));
        return <div className="latex-paper-grid" style={{ '--grid-rows': rows }} aria-label={`${rows} lignes de grille`} />;
    }
    if (type === 'lstlisting') return <pre className="latex-paper-code">{content}</pre>;
    if (type === 'itemize' || type === 'enumerate') {
        const List = type === 'itemize' ? 'ul' : 'ol';
        return <List className="latex-paper-list">{listItems(content).map((item, index) => <li key={index}>{renderLatexText(item, macros)}</li>)}</List>;
    }
    if (type === 'pageBreak') return <div className="latex-preview-page-break" aria-label="Saut de page" />;
    if (type === 'raw') {
        if (!block.source.trim()) return null;
        const paragraphs = block.source.trim().split(/(?:\r?\n\s*){2,}|\\par\b/).filter((paragraph) => paragraph.trim());
        return <>{paragraphs.map((paragraph, index) => <p className="latex-paper-paragraph" key={index}>{renderLatexText(paragraph.trim(), macros)}</p>)}</>;
    }

    const semanticEnvironments = {
        definition: { label: 'Définition', tone: 'blue' },
        proposition: { label: 'Proposition', tone: 'pink' },
        theoreme: { label: 'Théorème', tone: 'pink' },
        theorem: { label: 'Théorème', tone: 'pink' },
        corollaire: { label: 'Corollaire', tone: 'pink' },
        lemme: { label: 'Lemme', tone: 'pink' },
        exercice: { label: 'Exercice', tone: 'blue' },
        solution: { label: 'Solution', tone: 'green' },
        preuve: { label: 'Preuve', tone: 'proof' },
        proof: { label: 'Preuve', tone: 'proof' },
        remarque: { label: 'Remarque', tone: 'orange' },
        remark: { label: 'Remarque', tone: 'orange' },
        exemple: { label: 'Exemple', tone: 'cyan' },
        example: { label: 'Exemple', tone: 'cyan' },
    };
    if (semanticEnvironments[type]) {
        const environment = semanticEnvironments[type];
        if (['proof', 'preuve', 'remarque', 'remark', 'exemple', 'example'].includes(type)) {
            return <p className={`latex-paper-inline-environment tone-${environment.tone}`}><strong>{environment.label} :</strong> {renderLatexText(content, macros)}</p>;
        }
        return <aside className={`latex-paper-callout tone-${environment.tone}`}>
            <div className="latex-paper-callout-title"><strong>{environment.label}</strong></div>
            <div className="latex-paper-callout-content">{renderLatexText(content, macros)}</div>
        </aside>;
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
            <div className="latex-paper-callout-content">{renderLatexText(content, macros)}</div>
        </aside>
    );
}

export default function LivePreview({ blocks, view, sources = [], path = '' }) {
    let sectionCount = 0;
    let subsectionCount = 0;
    const macros = extractKatexMacros(sources);
    const metadata = extractPreviewMetadata(sources, path);
    const pageNumber = blocks.filter((block) => block.type === 'pageBreak').length + 1;
    const license = metadata.license;
    return (
        <section className={`latex-preview-column ${view === 'split' ? 'is-split' : ''}`} aria-label="Aperçu du document">
            <div className="latex-editor-column-header">
                <div><span className="latex-column-eyebrow">APERÇU LIVE</span><strong>Rendu du document</strong></div>
                <span className="latex-live-indicator"><i /> En direct</span>
            </div>
            <div className="latex-paper-scroll">
                <article className="latex-paper">
                    <div className="latex-paper-topline" aria-label="En-tête du document">
                        {[0, 1, 2].map((index) => <span key={index}>{metadata.header[index] || ''}</span>)}
                    </div>
                    {blocks.map((block, index) => {
                        if (block.type === 'section') {
                            sectionCount += 1;
                            subsectionCount = 0;
                        }
                        if (block.type === 'subsection') subsectionCount += 1;
                        return <PreviewBlock key={`${index}-${block.type}`} block={block} sectionCount={sectionCount} subsectionCount={subsectionCount || 1} macros={macros} />;
                    })}
                    <footer className="latex-paper-footer">
                        <span className="latex-paper-footer-author">{metadata.author}</span>
                        {license && <span className="latex-paper-license"><span aria-hidden="true">CC</span>{license}</span>}
                        {metadata.footer && <span>{metadata.footer}</span>}
                        <span className="latex-paper-page-number">{pageNumber}</span>
                    </footer>
                </article>
            </div>
        </section>
    );
}
