export const LATEX_KATEX_MACROS = {
    '\\indic': '\\mathds{1}_{#1}',
    '\\mathds': '\\mathbb',
    '\\toMesurable': '\\xrightarrow{\\text{\\textcircled{\\tiny m}}}',
    '\\function': '#1 : \\substack{#2 \\\\ #3}',
    '\\functionSets': '#1 : #2',
    '\\functionsSet': '#1 : #2',
    '\\R': '\\mathbb{R}',
    '\\N': '\\mathbb{N}',
    '\\Z': '\\mathbb{Z}',
    '\\Q': '\\mathbb{Q}',
    '\\C': '\\mathbb{C}',
    '\\K': '\\mathbb{K}',
};

const SINGLE_ARGUMENT_COMMANDS = new Set([
    'docTitle', 'title', 'section', 'subsection', 'subsubsection', 'courseEnd',
    'definition', 'disclaimer', 'remark', 'reminder', 'ndlr', 'problem',
    'attention', 'illustration', 'vocabulary', 'example', 'cexample',
    'training', 'toTrain', 'carreaux',
]);

const DOUBLE_ARGUMENT_COMMANDS = new Set(['method', 'tip']);
const KNOWN_ENVIRONMENTS = new Set([
    'itemize', 'enumerate', 'lstlisting', 'center', 'align', 'align*', 'cases',
    'definition', 'proposition', 'theoreme', 'theorem', 'corollaire', 'lemme',
    'remarque', 'remark', 'exemple', 'example', 'exercice', 'solution', 'preuve', 'proof',
]);
const LABELS = {
    docTitle: 'Titre du document',
    section: 'Section',
    subsection: 'Sous-section',
    subsubsection: 'Sous-sous-section',
    courseEnd: 'Fin du cours',
    definition: 'Définition',
    disclaimer: 'Avertissement',
    theorem: 'Théorème / propriété',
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
    carreaux: 'Grille à carreaux',
    itemize: 'Liste à puces',
    enumerate: 'Liste numérotée',
    lstlisting: 'Code',
    proposition: 'Proposition',
    theoreme: 'Théorème',
    corollaire: 'Corollaire',
    lemme: 'Lemme',
    remarque: 'Remarque',
    exemple: 'Exemple',
    exercice: 'Exercice',
    solution: 'Solution',
    preuve: 'Preuve',
    proof: 'Preuve',
};

function readGroup(source, start) {
    if (source[start] !== '{') return null;

    let depth = 1;
    let escaped = false;
    for (let index = start + 1; index < source.length; index += 1) {
        const character = source[index];
        if (character === '\\' && !escaped) {
            escaped = true;
            continue;
        }
        if (!escaped && character === '{') depth += 1;
        if (!escaped && character === '}') {
            depth -= 1;
            if (depth === 0) {
                return { value: source.slice(start + 1, index), end: index + 1 };
            }
        }
        escaped = false;
    }
    return null;
}

export function stripLatexComments(source = '') {
    let result = '';
    let inComment = false;
    for (let index = 0; index < source.length; index += 1) {
        const character = source[index];
        if (inComment) {
            if (character === '\n') {
                inComment = false;
                result += character;
            }
            continue;
        }
        if (character === '%') {
            let slashes = 0;
            for (let cursor = index - 1; cursor >= 0 && source[cursor] === '\\'; cursor -= 1) slashes += 1;
            if (slashes % 2 === 0) {
                inComment = true;
                continue;
            }
        }
        result += character;
    }
    return result;
}

function skipWhitespaceAndComments(source, start) {
    let cursor = start;
    while (cursor < source.length) {
        if (/\s/.test(source[cursor])) {
            cursor += 1;
            continue;
        }
        if (source[cursor] === '%') {
            let slashes = 0;
            for (let back = cursor - 1; back >= 0 && source[back] === '\\'; back -= 1) slashes += 1;
            if (slashes % 2 !== 0) break;
            const newline = source.indexOf('\n', cursor);
            if (newline === -1) return source.length;
            cursor = newline + 1;
            continue;
        }
        break;
    }
    return cursor;
}

function readCommandArguments(source, commandEnd, count) {
    const args = [];
    let cursor = commandEnd;
    for (let index = 0; index < count; index += 1) {
        cursor = skipWhitespaceAndComments(source, cursor);
        const group = readGroup(source, cursor);
        if (!group) return null;
        args.push(group.value);
        cursor = group.end;
    }
    return { args, end: cursor };
}

function readUnknownArguments(source, commandEnd) {
    let cursor = commandEnd;
    let foundArgument = false;
    while (cursor < source.length) {
        cursor = skipWhitespaceAndComments(source, cursor);
        const group = readGroup(source, cursor);
        if (!group) break;
        foundArgument = true;
        cursor = group.end;
    }
    return foundArgument ? cursor : commandEnd;
}

function readEnvironment(source, start, name) {
    const begin = `\\begin{${name}}`;
    const end = `\\end{${name}}`;
    let cursor = start + begin.length;
    let options = '';
    let contentStart = cursor;
    if (source[cursor] === '[') {
        let depth = 1;
        const optionStart = cursor + 1;
        cursor += 1;
        while (cursor < source.length && depth) {
            if (source[cursor] === '[') depth += 1;
            if (source[cursor] === ']') depth -= 1;
            cursor += 1;
        }
        if (depth) return null;
        options = source.slice(optionStart, cursor - 1);
        contentStart = cursor;
    }
    let depth = 1;
    while (cursor < source.length) {
        const nextBegin = source.indexOf(begin, cursor);
        const nextEnd = source.indexOf(end, cursor);
        if (nextEnd === -1) return null;
        if (nextBegin !== -1 && nextBegin < nextEnd) {
            depth += 1;
            cursor = nextBegin + begin.length;
        } else {
            depth -= 1;
            cursor = nextEnd + end.length;
            if (depth === 0) {
                return {
                    args: [source.slice(contentStart, nextEnd)],
                    end: cursor,
                    options,
                };
            }
        }
    }
    return null;
}

function isCommented(source, index) {
    let cursor = index - 1;
    while (cursor >= 0 && source[cursor] !== '\n') {
        if (source[cursor] === '%') {
            let slashes = 0;
            for (let back = cursor - 1; back >= 0 && source[back] === '\\'; back -= 1) slashes += 1;
            return slashes % 2 === 0;
        }
        cursor -= 1;
    }
    return false;
}

function isEscaped(source, index) {
    let slashes = 0;
    for (let cursor = index - 1; cursor >= 0 && source[cursor] === '\\'; cursor -= 1) slashes += 1;
    return slashes % 2 === 1;
}

function findMathRegionEnd(source, start) {
    let opening = '';
    let closing = '';
    if (source.startsWith('$$', start)) {
        opening = '$$';
        closing = '$$';
    } else if (source.startsWith('\\[', start)) {
        opening = '\\[';
        closing = '\\]';
    } else if (source.startsWith('\\(', start)) {
        opening = '\\(';
        closing = '\\)';
    } else if (source[start] === '$') {
        opening = '$';
        closing = '$';
    }
    if (!opening) return -1;

    let cursor = start + opening.length;
    while (cursor < source.length) {
        const end = source.indexOf(closing, cursor);
        if (end < 0) return source.length;
        if (closing[0] !== '$' || !isEscaped(source, end)) return end + closing.length;
        cursor = end + closing.length;
    }
    return source.length;
}

function findNextSection(source, start) {
    const expression = /\\section\*?\s*\{/g;
    expression.lastIndex = start;
    let match;
    while ((match = expression.exec(source)) !== null) {
        if (!isCommented(source, match.index) && !isEscaped(source, match.index)) return match.index;
    }
    return -1;
}

function findTitle(source) {
    const expression = /\\(title|docTitle)\s*\{/g;
    let match;
    while ((match = expression.exec(source)) !== null) {
        if (isCommented(source, match.index)) continue;
        const group = readGroup(source, source.indexOf('{', match.index));
        if (group) {
            return {
                command: match[1],
                value: group.value,
                source: source.slice(match.index, group.end),
                start: match.index,
            };
        }
    }
    return null;
}

function extractCreditsFields(source) {
    let text = source;
    let licenseUrl = '';
    const urlCommand = /\\url\s*\{/g;
    let match;
    while ((match = urlCommand.exec(text)) !== null) {
        const groupStart = text.indexOf('{', match.index);
        const group = readGroup(text, groupStart);
        if (!group) continue;
        licenseUrl = group.value;
        text = `${text.slice(0, match.index)}${text.slice(group.end)}`;
        break;
    }
    text = text.replace(/\\ccbyncsa\b/g, '');
    return { credits: stripLatexComments(text).trim(), licenseUrl };
}

function isCommentStart(source, index) {
    if (source[index] !== '%') return false;
    let slashes = 0;
    for (let cursor = index - 1; cursor >= 0 && source[cursor] === '\\'; cursor -= 1) slashes += 1;
    return slashes % 2 === 0;
}

function recognizedBlockAt(source, index) {
    const beginMatch = source.slice(index).match(/^\\begin\{([^}]+)\}/);
    if (beginMatch && beginMatch[1] !== 'document') {
        const envName = beginMatch[1];
        const parsed = readEnvironment(source, index, envName);
        if (parsed && KNOWN_ENVIRONMENTS.has(envName)) {
            return {
                type: envName,
                command: envName,
                args: parsed.args,
                options: parsed.options,
                end: parsed.end,
            };
        }
        if (parsed) {
            return {
                type: 'raw',
                args: [],
                end: parsed.end,
            };
        }
    }

    const envMatch = source.slice(index).match(/^\\begin\{(itemize|enumerate|lstlisting|center|align\*?|cases|definition|proposition|theoreme|theorem|corollaire|lemme|remarque|remark|exemple|example|exercice|solution|preuve|proof)\}/);
    if (envMatch) {
        const parsed = readEnvironment(source, index, envMatch[1]);
        if (parsed && KNOWN_ENVIRONMENTS.has(envMatch[1])) {
            return {
                type: envMatch[1],
                command: envMatch[1],
                args: parsed.args,
                options: parsed.options,
                end: parsed.end,
            };
        }
    }

    if (/^\\noindent\b/.test(source.slice(index))) {
        const commandEnd = index + '\\noindent'.length;
        let outerStart = skipWhitespaceAndComments(source, commandEnd);
        const outer = readGroup(source, outerStart);
        if (outer) {
            const boldStart = outer.value.search(/\\textbf\s*\{/);
            if (boldStart >= 0) {
                const boldOpen = outer.value.indexOf('{', boldStart);
                const bold = readGroup(outer.value, boldOpen);
                if (bold && /^Preuve\s*:?$/i.test(bold.value.trim())) {
                    return {
                        type: 'proof',
                        command: 'proof',
                        args: [outer.value.slice(bold.end).trimStart()],
                        end: outer.end,
                    };
                }
            }
        }
    }

    const commandMatch = source.slice(index).match(/^\\([A-Za-z]+)(\*)?/);
    if (!commandMatch) return null;

    const command = commandMatch[1];
    const starred = Boolean(commandMatch[2]);
    if (command === 'tableofcontents' && !starred) {
        return { type: 'tableofcontents', command, args: [], end: index + commandMatch[0].length };
    }
    if (['section', 'subsection', 'subsubsection'].includes(command)) {
        const parsed = readCommandArguments(source, index + commandMatch[0].length, 1);
        if (!parsed) return null;
        if (starred && command === 'section' && /^cr[eé]dits(?:\s*&\s*licence)?$/i.test(parsed.args[0].trim())) {
            const nextSection = findNextSection(source, parsed.end);
            const end = nextSection === -1 ? source.length : nextSection;
            return {
                type: 'credits',
                command,
                args: [source.slice(parsed.end, end)],
                heading: parsed.args[0],
                headingSource: source.slice(index, parsed.end),
                end,
            };
        }
        return { type: command, command, args: parsed.args, starred, end: parsed.end };
    }
    if (command === 'newpage') {
        return { type: 'pageBreak', command, args: [], end: index + commandMatch[0].length };
    }
    const argumentCount = command === 'theorem'
        ? 4
        : SINGLE_ARGUMENT_COMMANDS.has(command)
            ? 1
            : DOUBLE_ARGUMENT_COMMANDS.has(command)
                ? 2
                : 0;
    if (!argumentCount) {
        const end = readUnknownArguments(source, index + commandMatch[0].length);
        return end > index + commandMatch[0].length
            ? { type: 'raw', args: [], end }
            : null;
    }

    const parsed = readCommandArguments(source, index + commandMatch[0].length, argumentCount);
    if (!parsed) return null;
    return { type: command === 'docTitle' || command === 'title' ? 'title' : command, command, args: parsed.args, end: parsed.end };
}

export function parseLatex(source = '') {
    const blocks = [];
    let rawStart = 0;
    let pendingWhitespace = '';

    for (let index = 0; index < source.length; index += 1) {
        if (isCommented(source, index) || isEscaped(source, index)) continue;
        if (isCommentStart(source, index)) {
            const newline = source.indexOf('\n', index);
            const commentEnd = newline < 0 ? source.length : newline + 1;
            const rawSource = source.slice(rawStart, index);
            if (rawSource.trim()) {
                blocks.push({ type: 'raw', label: 'LaTeX brut / texte', args: [], source: rawSource });
                pendingWhitespace = '';
            } else {
                pendingWhitespace += rawSource;
            }
            blocks.push({
                type: 'comment',
                label: 'Commentaire',
                args: [],
                source: source.slice(index, commentEnd),
                leading: pendingWhitespace,
            });
            pendingWhitespace = '';
            index = commentEnd - 1;
            rawStart = commentEnd;
            continue;
        }
        if (source[index] === '$') {
            index = findMathRegionEnd(source, index) - 1;
            continue;
        }
        if (source[index] !== '\\') continue;
        if (source.startsWith('\\(', index) || source.startsWith('\\[', index)) {
            index = findMathRegionEnd(source, index) - 1;
            continue;
        }
        const parsed = recognizedBlockAt(source, index);
        if (!parsed) continue;

        const rawSource = source.slice(rawStart, index);
        if (rawSource.trim()) {
            blocks.push({
                type: 'raw',
                label: 'LaTeX brut / texte',
                args: [],
                source: rawSource,
            });
        } else pendingWhitespace += rawSource;
        blocks.push({
            type: parsed.type,
            command: parsed.command,
            label: LABELS[parsed.type] || parsed.type,
            args: parsed.args,
            source: source.slice(index, parsed.end),
            leading: pendingWhitespace,
            ...(parsed.starred ? { starred: true } : {}),
            ...(parsed.options ? { options: parsed.options } : {}),
            ...(parsed.headingSource ? { headingSource: parsed.headingSource } : {}),
        });
        pendingWhitespace = '';
        index = parsed.end - 1;
        rawStart = parsed.end;
    }

    const rawSource = source.slice(rawStart);
    if (rawSource.trim()) {
        blocks.push({
            type: 'raw',
            label: 'LaTeX brut / texte',
            args: [],
            source: rawSource,
        });
    } else if (blocks.length) {
        blocks[blocks.length - 1].trailing = rawSource;
    }
    return blocks;
}

function findDocumentCommand(source, command, start = 0) {
    const expression = command === 'begin'
        ? /\\begin\s*\{\s*document\s*\}/g
        : /\\end\s*\{\s*document\s*\}/g;
    expression.lastIndex = start;
    let match;
    while ((match = expression.exec(source)) !== null) {
        if (!isCommented(source, match.index) && !isEscaped(source, match.index)) return match;
    }
    return null;
}

export function parseLatexDocument(source = '') {
    const begin = findDocumentCommand(source, 'begin');
    if (!begin) {
        const blocks = parseLatex(source);
        return splitDocumentMetadata('', blocks, '');
    }

    const bodyStart = begin.index + begin[0].length;
    const end = findDocumentCommand(source, 'end', bodyStart);
    const bodyEnd = end ? end.index : source.length;
    const preamble = source.slice(0, bodyStart);
    const bodyBlocks = parseLatex(source.slice(bodyStart, bodyEnd));
    const document = splitDocumentMetadata(preamble, bodyBlocks, end ? source.slice(end.index) : '');
    return document;
}

function splitDocumentMetadata(preamble, parsedBlocks, suffix) {
    const blocks = [];
    const metadata = { title: '', titleOriginal: '', credits: '', creditsOriginal: '', items: [] };
    const preambleTitle = findTitle(preamble);
    if (preambleTitle) {
        metadata.title = stripLatexComments(preambleTitle.value);
        metadata.titleOriginal = metadata.title;
        metadata.items.push({
            kind: 'title',
            location: 'preamble',
            editable: true,
            command: preambleTitle.command,
            source: preambleTitle.source,
            originalValue: metadata.title,
            before: 0,
        });
    }

    parsedBlocks.forEach((block) => {
        if (['title', 'tableofcontents', 'credits'].includes(block.type)) {
            const source = `${block.leading || ''}${block.source || ''}${block.trailing || ''}`;
            if (block.type === 'title') {
                const editable = !preambleTitle && !metadata.items.some((item) => item.kind === 'title' && item.editable);
                if (editable) {
                    metadata.title = stripLatexComments(block.args?.[0] || '');
                    metadata.titleOriginal = metadata.title;
                }
                metadata.items.push({
                    kind: 'title',
                    location: 'body',
                    editable,
                    command: block.command,
                    source,
                    originalValue: metadata.title,
                    before: blocks.length,
                });
            } else if (block.type === 'tableofcontents') {
                metadata.items.push({ kind: 'tableofcontents', source, before: blocks.length });
            } else {
                const headingSource = block.headingSource || '\\section*{Crédits}';
                const prefix = `${block.leading || ''}${headingSource}`;
                const value = block.args?.[0] || '';
                const leadingContent = value.match(/^\s*/)?.[0] || '';
                const trailingContent = value.match(/\s*$/)?.[0] || '';
                const extracted = extractCreditsFields(value);
                if (!metadata.items.some((item) => item.kind === 'credits')) {
                    metadata.credits = extracted.credits;
                    metadata.creditsOriginal = extracted.credits;
                    metadata.licenseUrl = extracted.licenseUrl;
                    metadata.licenseUrlOriginal = extracted.licenseUrl;
                }
                metadata.items.push({
                    kind: 'credits',
                    source,
                    prefix,
                    leadingContent,
                    trailingContent,
                    originalValue: extracted.credits,
                    originalLicenseUrl: extracted.licenseUrl,
                    before: blocks.length,
                });
            }
            return;
        }
        blocks.push(block);
    });

    return {
        preamble,
        blocks,
        suffix,
        metadata,
    };
}

export function serializeLatexDocument(document = {}) {
    const blocks = document.blocks || [];
    const metadata = document.metadata || { title: '', items: [] };
    let preamble = document.preamble || '';
    const itemsByBlock = new Map();
    (metadata.items || []).forEach((item) => {
        if (item.location === 'preamble') {
            if (item.kind === 'title' && item.editable && metadata.title !== item.originalValue && item.source) {
                const replacement = `\\${item.command}{${metadata.title || ''}}`;
                preamble = preamble.replace(item.source, replacement);
            }
            return;
        }
        const position = Math.min(item.before ?? blocks.length, blocks.length);
        if (!itemsByBlock.has(position)) itemsByBlock.set(position, []);
        itemsByBlock.get(position).push(item);
    });
    if (!(metadata.items || []).some((item) => item.kind === 'title' && item.location === 'preamble')
        && !(metadata.items || []).some((item) => item.kind === 'title')
        && metadata.title) {
        itemsByBlock.set(0, [{ kind: 'title', command: 'docTitle', originalValue: '', source: '', before: 0 }, ...(itemsByBlock.get(0) || [])]);
    }

    let body = '';
    for (let index = 0; index <= blocks.length; index += 1) {
        (itemsByBlock.get(index) || []).forEach((item) => {
            if (item.kind === 'title') {
                body += !item.editable && item.source
                    ? item.source
                    : metadata.title === item.originalValue && item.source
                    ? item.source
                    : `\\${item.command || 'docTitle'}{${metadata.title || ''}}`;
            } else if (item.kind === 'tableofcontents') {
                body += item.source;
            } else if (item.kind === 'credits') {
                body += metadata.credits === item.originalValue
                    && (metadata.licenseUrl || '') === (item.originalLicenseUrl || '')
                    && item.source
                    ? item.source
                    : `${item.prefix || '\\section*{Crédits}'}${item.leadingContent || '\n'}${metadata.credits || ''}${metadata.licenseUrl ? `\n\\ccbyncsa\n\\url{${metadata.licenseUrl}}` : ''}${item.trailingContent || '\n'}`;
            }
        });
        if (index < blocks.length) body += serializeBlock(blocks[index]);
    }
    if (!(metadata.items || []).some((item) => item.kind === 'credits') && (metadata.credits?.trim() || metadata.licenseUrl?.trim())) {
        body += `\\section*{Crédits}\n${metadata.credits || ''}${metadata.licenseUrl ? `\n\\ccbyncsa\n\\url{${metadata.licenseUrl}}` : ''}\n`;
    }
    return `${preamble}${body}${document.suffix || ''}`;
}

export function serializeBlock(block) {
    if (!block) return '';
    if (block.type === 'raw' || !block.command) return `${block.leading || ''}${block.source || ''}${block.trailing || ''}`;
    if (!block.changed && block.source) return `${block.leading || ''}${block.source}${block.trailing || ''}`;
    const leading = block.leading || '';
    const trailing = block.trailing || '';
    if (block.command === 'proof') {
        return `${leading}\\noindent{\\textbf{Preuve :} ${block.args?.[0] || ''}}${trailing}`;
    }
    if (block.command === 'theorem') {
        return `${leading}\\theorem{${block.args[0] || ''}}{${block.args[1] || ''}}{${block.args[2] || ''}}{${block.args[3] || ''}}${trailing}`;
    }
    if (KNOWN_ENVIRONMENTS.has(block.command)) {
        const options = block.options ? `[${block.options}]` : '';
        return `${leading}\\begin{${block.command}}${options}${block.args[0] || ''}\\end{${block.command}}${trailing}`;
    }
    if (block.command === 'title' || block.command === 'docTitle') {
        return `${leading}\\${block.command}{${block.args?.[0] || ''}}${trailing}`;
    }
    const starred = block.starred && ['section', 'subsection', 'subsubsection'].includes(block.command) ? '*' : '';
    return `${leading}\\${block.command}${starred}${(block.args || []).map((argument) => `{${argument}}`).join('')}${trailing}`;
}

export function serializeLatex(blocks = []) {
    return blocks.map(serializeBlock).join('');
}

export function commandArgumentCount(command) {
    if (command === 'theorem') return 4;
    if (command === 'proof') return 1;
    if (DOUBLE_ARGUMENT_COMMANDS.has(command)) return 2;
    if (SINGLE_ARGUMENT_COMMANDS.has(command) || KNOWN_ENVIRONMENTS.has(command)) return 1;
    return 0;
}

export function commandLabel(command) {
    return LABELS[command] || 'LaTeX brut / texte';
}
