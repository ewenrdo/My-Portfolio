'use client';

import React from 'react';
import katex from 'katex';
import { extractKatexMacros, extractPreviewMetadata } from '../../../lib/latex-preview';
import { stripLatexComments } from '../../../lib/latex-parser';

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

function expandFunctionSetCalls(source) {
    let result = '';
    let cursor = 0;
    const command = /\\functionSets\b/g;
    let match;
    while ((match = command.exec(source)) !== null) {
        const whitespace = source.slice(match.index + match[0].length).match(/^\s*/)?.[0] || '';
        const firstStart = match.index + match[0].length + whitespace.length;
        const first = readGroup(source, firstStart);
        const between = first ? source.slice(first.end).match(/^\s*/)?.[0] || '' : '';
        const second = first ? readGroup(source, first.end + between.length) : null;
        if (!first || !second) continue;
        const end = second.end;
        const expanded = `{${first.value}} : {${second.value}}`;
        result += source.slice(cursor, match.index) + expanded;
        cursor = end;
        command.lastIndex = end;
    }
    return result ? result + source.slice(cursor) : source;
}

function findClosingMath(source, start, closing) {
    let cursor = start;
    while (cursor < source.length) {
        const index = source.indexOf(closing, cursor);
        if (index < 0) return null;
        let slashes = 0;
        for (let back = index - 1; back >= 0 && source[back] === '\\'; back -= 1) slashes += 1;
        if (slashes % 2 === 0) return { value: source.slice(start, index), end: index + closing.length };
        cursor = index + closing.length;
    }
    return null;
}

function findEnvironmentContent(source, start, name, beginEnd) {
    const expression = /\\(begin|end)\{([^}]+)\}/g;
    expression.lastIndex = beginEnd;
    let depth = 1;
    let match;
    while ((match = expression.exec(source)) !== null) {
        if (match[2] !== name) continue;
        if (match[1] === 'begin') depth += 1;
        else depth -= 1;
        if (!depth) return { content: source.slice(beginEnd, match.index), end: expression.lastIndex };
    }
    return null;
}

function splitListItems(source) {
    const itemExpression = /\\(begin|end)\{(itemize|enumerate)\}|\\item(?:\s*\[[^\]]*\])?/g;
    const items = [];
    let depth = 0;
    let itemStart = -1;
    let cursor = 0;
    let match;
    while ((match = itemExpression.exec(source)) !== null) {
        if (match[1]) {
            depth += match[1] === 'begin' ? 1 : -1;
            continue;
        }
        if (depth !== 0) continue;
        if (itemStart >= 0) items.push(source.slice(itemStart, match.index).trim());
        itemStart = itemExpression.lastIndex;
        cursor = itemStart;
    }
    if (itemStart >= 0) items.push(source.slice(cursor).trim());
    return items.filter(Boolean);
}

function safeHref(value) {
    const candidate = value.trim();
    try {
        const url = new URL(candidate, 'https://localhost');
        return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? candidate : '';
    } catch {
        return '';
    }
}

function renderMath(source, displayMode, macros, key) {
    const normalized = expandFunctionSetCalls(source)
        .replace(/\\begin\{align\*?\}/g, '\\begin{aligned}')
        .replace(/\\end\{align\*?\}/g, '\\end{aligned}');
    return (
        <span
            className={displayMode ? 'latex-preview-display-math' : ''}
            key={key}
            dangerouslySetInnerHTML={{
                __html: katex.renderToString(normalized, {
                    displayMode,
                    macros,
                    throwOnError: false,
                }),
            }}
        />
    );
}

function renderLatexText(text = '', macros = {}) {
    text = stripLatexComments(text);
    const parts = [];
    let plain = '';
    let index = 0;
    const flush = () => {
        if (plain) parts.push(plain);
        plain = '';
    };
    while (index < text.length) {
        const remaining = text.slice(index);
        let math = null;
        let displayMode = false;
        let source = '';
        let end = index;
        if (text.startsWith('$$', index)) {
            math = findClosingMath(text, index + 2, '$$');
            displayMode = true;
            if (math) {
                source = math.value;
                end = math.end;
            }
        } else if (text.startsWith('$', index)) {
            math = findClosingMath(text, index + 1, '$');
            if (math && !math.value.includes('\n')) {
                source = math.value;
                end = math.end;
            } else math = null;
        } else if (text.startsWith('\\(', index) || text.startsWith('\\[', index)) {
            displayMode = text.startsWith('\\[', index);
            const openingLength = 2;
            const closing = displayMode ? '\\]' : '\\)';
            math = findClosingMath(text, index + openingLength, closing);
            if (math) {
                source = math.value;
                end = math.end;
            }
        }
        if (math) {
            flush();
            parts.push(renderMath(source, displayMode, macros, `math-${index}`));
            index = end;
            continue;
        }
        const environment = remaining.match(/^\\begin\{(itemize|enumerate|center|align\*?|cases)\}(?:\s*\[[^\]]*\])?/);
        if (environment) {
            const envName = environment[1];
            const contentStart = index + environment[0].length;
            const parsedEnvironment = findEnvironmentContent(text, index, envName, contentStart);
            if (parsedEnvironment) {
                flush();
                if (envName === 'itemize' || envName === 'enumerate') {
                    const List = envName === 'itemize' ? 'ul' : 'ol';
                    parts.push(<List className="latex-paper-list latex-paper-nested-list" key={`list-${index}`}>
                        {splitListItems(parsedEnvironment.content).map((item, itemIndex) => <li key={itemIndex}>{renderLatexText(item, macros)}</li>)}
                    </List>);
                } else if (envName === 'center') {
                    parts.push(<div className="latex-paper-centered" key={`center-${index}`}>{renderLatexText(parsedEnvironment.content, macros)}</div>);
                } else {
                    parts.push(renderMath(`\\begin{${envName}}${parsedEnvironment.content}\\end{${envName}}`, true, macros, `environment-${index}`));
                }
                index = parsedEnvironment.end;
                continue;
            }
        }
        if (text.startsWith('\\\\', index)) {
            flush();
            parts.push(<br key={`break-${index}`} />);
            index += 2;
            continue;
        }
        if (text.startsWith('\\noindent', index) && !/[A-Za-z]/.test(text[index + '\\noindent'.length] || '')) {
            index += '\\noindent'.length;
            continue;
        }
        if (text.startsWith('\\hfill', index) && !/[A-Za-z]/.test(text[index + '\\hfill'.length] || '')) {
            flush();
            parts.push(<span className="latex-paper-hfill" key={`hfill-${index}`} />);
            index += '\\hfill'.length;
            continue;
        }
        if (text.startsWith('\\ccbyncsa', index)) {
            flush();
            parts.push(<span className="latex-paper-cc-badge" key={`cc-${index}`}>CC BY-NC-SA 4.0</span>);
            index += '\\ccbyncsa'.length;
            continue;
        }
        const functionCommand = remaining.match(/^\\(function|functionSets|functionsSet)\b/);
        if (functionCommand) {
            let cursor = index + functionCommand[0].length;
            const argumentsList = [];
            const argumentCount = functionCommand[1] === 'function' ? 3 : 2;
            for (let argIndex = 0; argIndex < argumentCount; argIndex += 1) {
                const whitespace = text.slice(cursor).match(/^\s*/)?.[0] || '';
                cursor += whitespace.length;
                const group = readGroup(text, cursor);
                if (!group) break;
                argumentsList.push(group.value);
                cursor = group.end;
            }
            if (argumentsList.length === argumentCount) {
                flush();
                const name = functionCommand[1] === 'functionsSet' ? 'functionSets' : functionCommand[1];
                const command = `\\${name}${argumentsList.map((argument) => `{${argument}}`).join('')}`;
                parts.push(renderMath(command, false, macros, `function-${index}`));
                index = cursor;
                continue;
            }
        }
        const linkCommand = remaining.match(/^\\(url|href)\s*\{/);
        if (linkCommand) {
            const first = readGroup(text, index + linkCommand[0].lastIndexOf('{'));
            const second = linkCommand[1] === 'href' && first ? readGroup(text, first.end + (text.slice(first.end).match(/^\s*/)?.[0].length || 0)) : null;
            if (first && (linkCommand[1] === 'url' || second)) {
                const url = safeHref(linkCommand[1] === 'url' ? first.value : first.value);
                flush();
                if (url) {
                    parts.push(<a href={url} target="_blank" rel="noopener noreferrer" key={`link-${index}`}>{linkCommand[1] === 'url' ? first.value : renderLatexText(second.value, macros)}</a>);
                } else {
                    parts.push(linkCommand[1] === 'url' ? first.value : renderLatexText(second.value, macros));
                }
                index = linkCommand[1] === 'url' ? first.end : second.end;
                continue;
            }
        }
        if (text.startsWith('\\par', index) && !/[A-Za-z]/.test(text[index + 4] || '')) {
            flush();
            parts.push(<br key={`par-${index}`} />);
            index += 4;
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

function PreviewBlock({ block, sectionCount, subsectionCount, macros }) {
    const type = block.type;
    const args = block.args || [];
    const content = type === 'theorem' ? (args.length === 1 ? args[0] : args[3]) || ''
        : ['method', 'tip'].includes(type) ? args[1] || ''
            : args[0] || '';

    if (type === 'docTitle' || type === 'title') return null;
    if (type === 'section') return <h2 className="latex-paper-section">{!block.starred && <span>{roman(sectionCount)}.</span>}{renderLatexText(args[0] || '', macros)}</h2>;
    if (type === 'subsection') return <h3 className="latex-paper-subsection">{!block.starred && <span>{String.fromCharCode(64 + Math.min(subsectionCount, 26))}.</span>}{renderLatexText(args[0] || '', macros)}</h3>;
    if (type === 'subsubsection') return <h4 className="latex-paper-subsubsection">{renderLatexText(args[0] || '', macros)}</h4>;
    if (type === 'center') return <div className="latex-paper-centered">{renderLatexText(content, macros)}</div>;
    if (type === 'align' || type === 'align*' || type === 'cases') return renderMath(`\\begin{${type}}${content}\\end{${type}}`, true, macros, `environment-${block.source || type}`);
    if (type === 'courseEnd') return <div className="latex-paper-course-end">{renderLatexText(args[0] || '', macros)}</div>;
    if (type === 'carreaux') {
        const rows = Math.min(40, Math.max(1, Number.parseInt(args[0], 10) || 6));
        return <div className="latex-paper-grid" style={{ '--grid-rows': rows }} aria-label={`${rows} lignes de grille`} />;
    }
    if (type === 'lstlisting') return <pre className="latex-paper-code">{content}</pre>;
    if (type === 'itemize' || type === 'enumerate') {
        const List = type === 'itemize' ? 'ul' : 'ol';
        return <List className="latex-paper-list">{splitListItems(content).map((item, index) => <li key={index}>{renderLatexText(item, macros)}</li>)}</List>;
    }
    if (type === 'pageBreak') return <div className="latex-preview-page-break" aria-label="Saut de page" />;
    if (type === 'proof') return <p className="latex-paper-inline-environment tone-proof"><strong>Preuve :</strong> {renderLatexText(content, macros)}</p>;
    if (type === 'raw') {
        if (!block.source.trim()) return null;
        const paragraphs = block.source.trim().split(/(?:\r?\n\s*){2,}|\\par\b/).filter((paragraph) => paragraph.trim());
        return <>{paragraphs.map((paragraph, index) => <p className="latex-paper-paragraph" key={index}>{renderLatexText(paragraph.trim(), macros)}</p>)}</>;
    }

    const semanticEnvironments = {
        definition: { label: 'Définition', tone: 'blue' },
        proposition: { label: 'Proposition', tone: 'pink' },
        theoreme: { label: 'Théorème', tone: 'pink' },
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
    if (semanticEnvironments[type] || (type === 'theorem' && args.length === 1)) {
        const environment = semanticEnvironments[type] || { label: 'Théorème', tone: 'pink' };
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
                <strong>{type === 'theorem' ? args[0] || 'Théorème' : callout.label}{type === 'theorem' && args[1] ? ` : ${args[1]}` : ''}</strong>
                {admitted && <em>{admitted}</em>}
            </div>
            <div className="latex-paper-callout-content">{renderLatexText(content, macros)}</div>
        </aside>
    );
}

export default function LivePreview({ blocks, view, sources = [], path = '', title = '', credits = '', licenseUrl = '' }) {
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
                    {title && <h1 className="latex-paper-title">{renderLatexText(title, macros)}</h1>}
                    {blocks.map((block, index) => {
                        if (block.type === 'section' && !block.starred) {
                            sectionCount += 1;
                            subsectionCount = 0;
                        }
                        if (block.type === 'subsection' && !block.starred) subsectionCount += 1;
                        return <PreviewBlock key={`${index}-${block.type}`} block={block} sectionCount={sectionCount} subsectionCount={subsectionCount || 1} macros={macros} />;
                    })}
                    {credits.trim() && (
                        <aside className="latex-paper-credits">
                            <strong>Crédits &amp; Licence</strong>
                            <div>{renderLatexText(credits, macros)}</div>
                            {licenseUrl && <a href={safeHref(licenseUrl) || undefined} target="_blank" rel="noopener noreferrer">{licenseUrl}</a>}
                        </aside>
                    )}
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
