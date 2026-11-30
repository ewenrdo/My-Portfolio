export const LATEX_KATEX_MACROS = {
    '\\indic': '\\mathbb{1}_{#1}',
    '\\toMesurable': '\\xrightarrow{#1}',
    '\\function': '#1\\colon #2\\to #3',
    '\\functionSets': '#1\\colon #2\\longrightarrow #3',
    '\\R': '\\mathbb{R}',
    '\\N': '\\mathbb{N}',
    '\\Z': '\\mathbb{Z}',
    '\\Q': '\\mathbb{Q}',
    '\\C': '\\mathbb{C}',
};

const SINGLE_ARGUMENT_COMMANDS = new Set([
    'docTitle', 'section', 'subsection', 'subsubsection', 'courseEnd',
    'definition', 'disclaimer', 'remark', 'reminder', 'ndlr', 'problem',
    'attention', 'illustration', 'vocabulary', 'example', 'cexample',
    'training', 'toTrain', 'carreaux',
]);

const DOUBLE_ARGUMENT_COMMANDS = new Set(['method', 'tip']);
const KNOWN_ENVIRONMENTS = new Set([
    'itemize', 'enumerate', 'lstlisting',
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
                    args: [source.slice(start + begin.length, nextEnd)],
                    end: cursor,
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

    const envMatch = source.slice(index).match(/^\\begin\{(itemize|enumerate|lstlisting|definition|proposition|theoreme|theorem|corollaire|lemme|remarque|remark|exemple|example|exercice|solution|preuve|proof)\}/);
    if (envMatch) {
        const parsed = readEnvironment(source, index, envMatch[1]);
        if (parsed) {
            return {
                type: envMatch[1],
                command: envMatch[1],
                args: parsed.args,
                end: parsed.end,
            };
        }
    }

    const commandMatch = source.slice(index).match(/^\\([A-Za-z]+)/);
    if (!commandMatch) return null;

    const command = commandMatch[1];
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
    return { type: command, command, args: parsed.args, end: parsed.end };
}

export function parseLatex(source = '') {
    const blocks = [];
    let rawStart = 0;
    let pendingWhitespace = '';

    for (let index = 0; index < source.length; index += 1) {
        if (source[index] !== '\\' || isCommented(source, index) || isEscaped(source, index)) continue;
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
        return { preamble: '', blocks: parseLatex(source), suffix: '' };
    }

    const bodyStart = begin.index + begin[0].length;
    const end = findDocumentCommand(source, 'end', bodyStart);
    const bodyEnd = end ? end.index : source.length;
    return {
        preamble: source.slice(0, bodyStart),
        blocks: parseLatex(source.slice(bodyStart, bodyEnd)),
        suffix: end ? source.slice(end.index) : '',
    };
}

export function serializeLatexDocument(document = {}) {
    return `${document.preamble || ''}${serializeLatex(document.blocks || [])}${document.suffix || ''}`;
}

export function serializeBlock(block) {
    if (!block) return '';
    if (block.type === 'raw' || !block.command) return `${block.leading || ''}${block.source || ''}${block.trailing || ''}`;
    if (!block.changed && block.source) return `${block.leading || ''}${block.source}${block.trailing || ''}`;
    const leading = block.leading || '';
    const trailing = block.trailing || '';
    if (block.command === 'theorem') {
        return `${leading}\\theorem{${block.args[0] || ''}}{${block.args[1] || ''}}{${block.args[2] || ''}}{${block.args[3] || ''}}${trailing}`;
    }
    if (KNOWN_ENVIRONMENTS.has(block.command)) {
        return `${leading}\\begin{${block.command}}${block.args[0] || ''}\\end{${block.command}}${trailing}`;
    }
    return `${leading}\\${block.command}${(block.args || []).map((argument) => `{${argument}}`).join('')}${trailing}`;
}

export function serializeLatex(blocks = []) {
    return blocks.map(serializeBlock).join('');
}

export function commandArgumentCount(command) {
    if (command === 'theorem') return 4;
    if (DOUBLE_ARGUMENT_COMMANDS.has(command)) return 2;
    if (SINGLE_ARGUMENT_COMMANDS.has(command) || KNOWN_ENVIRONMENTS.has(command)) return 1;
    return 0;
}

export function commandLabel(command) {
    return LABELS[command] || 'LaTeX brut / texte';
}
