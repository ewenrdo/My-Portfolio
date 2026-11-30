import { commandArgumentCount, commandLabel, serializeBlock } from './latex-parser.js';

export const BLOCK_CATEGORIES = [
    {
        label: 'Structure',
        items: [
            ['section', 'Section'],
            ['subsection', 'Sous-section'],
            ['subsubsection', 'Sous-sous-section'],
            ['paragraph', 'Paragraphe'],
            ['courseEnd', 'Fin de cours'],
        ],
    },
    {
        label: 'Encadrés majeurs',
        items: [
            ['definition', 'Définition'],
            ['theorem', 'Théorème / Propriété'],
            ['proof', 'Preuve'],
            ['method', 'Méthode'],
            ['tip', 'Astuce'],
            ['disclaimer', 'Attention majeure'],
        ],
    },
    {
        label: 'Notes & pédagogie',
        items: [
            ['example', 'Exemple'],
            ['cexample', 'Contre-exemple'],
            ['remark', 'Remarque'],
            ['reminder', 'Rappel'],
            ['ndlr', 'Note de rédaction'],
            ['problem', 'Problème'],
            ['attention', 'Attention'],
            ['illustration', 'Illustration'],
            ['vocabulary', 'Vocabulaire'],
            ['training', 'Application'],
            ['toTrain', 'Pour s’entraîner'],
        ],
    },
    {
        label: 'Outils',
        items: [
            ['carreaux', 'Grille petits carreaux'],
            ['lstlisting', 'Bloc de code'],
            ['itemize', 'Liste à puces'],
            ['enumerate', 'Liste numérotée'],
            ['raw', 'LaTeX brut'],
            ['matrix', 'Matrice'],
        ],
    },
];

export const BLOCK_TYPES = Object.fromEntries(
    BLOCK_CATEGORIES.flatMap((category) => category.items).map(([type, label]) => [type, label]),
);

export function createBlock(type) {
    if (type === 'paragraph' || type === 'raw') {
        return { type: 'raw', label: type === 'paragraph' ? 'Paragraphe' : 'LaTeX brut', args: [], source: '\n' };
    }

    const args = Array.from({ length: commandArgumentCount(type) }, () => '');
    if (type === 'theorem') {
        args[0] = 'Théorème';
        args[2] = 'false';
    }
    if (type === 'carreaux') args[0] = '6';
    if (type === 'itemize') args[0] = '\n\\item Premier élément\n';
    if (type === 'enumerate') args[0] = '\n\\item Premier élément\n';
    if (type === 'lstlisting') args[0] = '\n';
    if (type === 'proof') args[0] = '';

    const block = { type, command: type, label: commandLabel(type), args, source: '', changed: true };
    block.source = serializeBlock(block);
    return block;
}

export function convertBlock(block, type) {
    const next = createBlock(type);
    const sourceText = block.type === 'raw'
        ? block.source.trim()
        : block.type === 'theorem'
            ? block.args?.[3] || ''
            : ['method', 'tip'].includes(block.type)
                ? block.args?.[1] || ''
                : block.args?.[0] || '';

    if (type === 'paragraph' || type === 'raw') return { ...next, source: sourceText };
    const contentIndex = type === 'theorem' ? 3 : ['method', 'tip'].includes(type) ? 1 : 0;
    next.args = next.args.map((value, index) => index === contentIndex ? sourceText : value);
    next.changed = true;
    next.source = serializeBlock(next);
    return next;
}
