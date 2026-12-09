import { LATEX_KATEX_MACROS } from './latex-parser';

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

function skipWhitespace(source, start) {
    let cursor = start;
    while (cursor < source.length && /\s/.test(source[cursor])) cursor += 1;
    return cursor;
}

function readGroup(source, start, open = '{', close = '}') {
    if (source[start] !== open) return null;
    let depth = 1;
    for (let cursor = start + 1; cursor < source.length; cursor += 1) {
        if (source[cursor] === '\\') {
            cursor += 1;
            continue;
        }
        if (source[cursor] === open) depth += 1;
        if (source[cursor] === close && --depth === 0) {
            return { value: source.slice(start + 1, cursor), end: cursor + 1 };
        }
    }
    return null;
}

function readCommandName(source, start) {
    let cursor = skipWhitespace(source, start);
    if (source[cursor] === '{') {
        const group = readGroup(source, cursor);
        if (!group || !/^\\[A-Za-z]+$/.test(group.value.trim())) return null;
        return { name: group.value.trim(), end: group.end };
    }
    const match = source.slice(cursor).match(/^\\[A-Za-z]+/);
    return match ? { name: match[0], end: cursor + match[0].length } : null;
}

export function extractKatexMacros(sources = []) {
    const macros = { ...LATEX_KATEX_MACROS };
    sources.forEach((source = '') => {
        const commandPattern = /\\(?:newcommand|renewcommand|providecommand)\*?|\\DeclareMathOperator\*?|\\def\b/g;
        let match;
        while ((match = commandPattern.exec(source)) !== null) {
            if (isCommented(source, match.index)) continue;
            let cursor = match.index + match[0].length;
            const command = match[0].replace(/\*$/, '');
            const namedCommand = readCommandName(source, cursor);
            if (!namedCommand) continue;
            cursor = skipWhitespace(source, namedCommand.end);

            if (command === '\\def') {
                let argumentCount = 0;
                while (cursor < source.length && source[cursor] !== '{') {
                    if (source[cursor] === '#') {
                        const argument = Number.parseInt(source[cursor + 1], 10);
                        if (argument > argumentCount && argument <= 9) argumentCount = argument;
                    }
                    cursor += 1;
                }
                const body = readGroup(source, cursor);
                if (body && argumentCount <= 9) macros[namedCommand.name] = body.value;
                continue;
            }

            let argumentCount = 0;
            let hasOptionalDefault = false;
            if (source[cursor] === '[') {
                const count = readGroup(source, cursor, '[', ']');
                if (count && /^\d+$/.test(count.value.trim())) {
                    argumentCount = Number.parseInt(count.value, 10);
                    cursor = skipWhitespace(source, count.end);
                }
            }
            if (source[cursor] === '[') {
                const optionalDefault = readGroup(source, cursor, '[', ']');
                if (optionalDefault) {
                    hasOptionalDefault = true;
                    cursor = skipWhitespace(source, optionalDefault.end);
                }
            }
            const body = readGroup(source, cursor);
            if (!body || hasOptionalDefault) continue;
            const definition = body.value.trim().replace(/^\$([\s\S]*)\$$/, '$1');
            if (command.startsWith('\\DeclareMathOperator')) {
                macros[namedCommand.name] = `\\operatorname{${definition}}`;
            } else {
                macros[namedCommand.name] = definition;
            }
            if (argumentCount > 9) delete macros[namedCommand.name];
        }
    });
    return macros;
}

function firstCommandValue(sources, command) {
    for (const source of sources) {
        const matcher = new RegExp(`\\\\${command}\\s*(?:\\[[^\\]]*\\])?\\s*\\{`, 'g');
        let match;
        while ((match = matcher.exec(source)) !== null) {
            if (isCommented(source, match.index)) continue;
            const open = source.indexOf('{', match.index + match[0].length - 1);
            const group = readGroup(source, open);
            if (group) return group.value;
        }
    }
    return '';
}

function cleanMetadata(value) {
    return value.replace(/\\[A-Za-z]+\*?(?:\[[^\]]*\])?/g, '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
}

function headerCommand(sources, short, side) {
    const commandValue = firstCommandValue(sources, short);
    if (commandValue) return cleanMetadata(commandValue);
    for (const source of sources) {
        const expression = /\\fancyhead\s*\[([^\]]+)\]\s*\{/g;
        let match;
        while ((match = expression.exec(source)) !== null) {
            if (isCommented(source, match.index) || !new RegExp(`(?:^|[,\\s])${side}(?:$|[,\\s])`).test(match[1])) continue;
            const group = readGroup(source, source.indexOf('{', match.index));
            if (group) return cleanMetadata(group.value);
        }
    }
    return '';
}

export function extractPreviewMetadata(sources = [], path = '') {
    const title = cleanMetadata(firstCommandValue(sources, 'title'));
    const author = cleanMetadata(firstCommandValue(sources, 'author'));
    const date = cleanMetadata(firstCommandValue(sources, 'date'));
    const course = cleanMetadata(firstCommandValue(sources, 'course'));
    const theme = cleanMetadata(firstCommandValue(sources, 'theme'));
    const allSources = sources.join('\n');
    const licenseMatch = allSources.match(/(?:Creative\s+Commons|CC\s+(?:BY|BY-SA|BY-NC|BY-NC-SA|0)(?:[-\w.]*)?)/i);
    const license = /\\ccbyncsa\b/i.test(allSources)
        ? 'CC BY-NC-SA 4.0'
        : licenseMatch ? cleanMetadata(licenseMatch[0]) : '';
    const basename = path.split('/').pop()?.replace(/\.tex$/i, '') || '';
    return {
        header: [
            headerCommand(sources, 'lhead', 'L') || course || title || basename,
            headerCommand(sources, 'chead', 'C') || theme || author,
            headerCommand(sources, 'rhead', 'R') || date,
        ],
        author,
        license,
        footer: firstCommandValue(sources, 'fancyfoot') ? cleanMetadata(firstCommandValue(sources, 'fancyfoot')) : '',
    };
}
