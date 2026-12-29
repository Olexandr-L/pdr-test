/**
 * Numbers a paragraph about signs or markings starts with:
 * "1.4.1-1.4.3 ..." → 1.4.1, 1.4.2, 1.4.3; "2.2.1, 2.2.2 - ..." → 2.2.1, 2.2.2;
 * '5.59 "Покажчик напрямку" і 5.60 "Покажчик напрямків"' → 5.59, 5.60.
 */
export function leadingNumbers(text) {
    const number = '\\d+(?:\\.\\d+)+';
    const list = text
        .replace(/^([\d.]+) "[^"]*" і (?=\d)/, '$1 і ')
        .match(new RegExp(`^${number}(?:(?:\\s*[-–,]\\s*|\\s+і\\s+)${number})*`))?.[0] ?? '';
    return list.split(/\s*,\s*|\s+і\s+/).filter(Boolean).flatMap((part) => {
        const [first, last] = part.split(/\s*[-–]\s*/).map((value) => value.split('.'));
        if (!last) {
            return [first.join('.')];
        }
        const from = Number(first.at(-1));
        return Array.from({ length: Number(last.at(-1)) - from + 1 }, (_, index) => [...first.slice(0, -1), from + index].join('.'));
    });
}

/** Signs that have several pictures, or one with a value on it. The key is the number in the text. */
export const SIGN_VARIANTS = {
    '3.29': ['3.29-050'],
    '3.30': ['3.30-50'],
    '4.12': ['4.12-50'],
    '4.13': ['4.13-50'],
    '4.18': ['4.18.1', '4.18.2'],
    '5.33': ['5.33-50'],
    '5.57': ['5.57.1', '5.57.2', '5.57.3', '5.57.4', '5.57.5'],
    '5.58': ['5.58.1', '5.58.2'],
    '5.59': ['5.59.1', '5.59.2', '5.59.3', '5.59.4', '5.59.5'],
    '5.60': ['5.60.1', '5.60.2'],
    '5.61': ['5.61.1', '5.61.2'],
    '5.67.2': ['5.67.2.1', '5.67.2.2'],
    '5.67.3': ['5.67.3.1', '5.67.3.2'],
};

/** Sections of the traffic rules with pictures from Wikimedia Commons. */
export function sectionBlocks(blocks, title) {
    const start = blocks.findIndex(({ text, level }) => level === 1 && title.test(text));
    const end = blocks.findIndex(({ level }, index) => index > start && level === 1);
    return blocks.slice(start + 1, end === -1 ? blocks.length : end);
}
