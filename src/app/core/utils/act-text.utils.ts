import type { ActBlock, ActText } from '../interfaces/acts.interfaces';

/** A paragraph split for display: the number stands out, sub-items are indented. */
export interface ActLine {
    kind: 'clause' | 'item' | 'text';
    /** "12.4.", "а)" or, for a sign, its number and name; empty when there is none. */
    lead: string;
    text: string;
}

export interface ActSection {
    /** Index of the heading in the blocks. */
    index: number;
    level: 1 | 2;
    /** "12", "121-1", "IV"; empty when the heading has none. */
    num: string;
    title: string;
}

export interface TextPart {
    text: string;
    match: boolean;
}

export interface ActHit {
    /** Block index. */
    index: number;
    /** Heading the block is under; empty for a heading itself. */
    place: string;
    parts: TextPart[];
}

/** "1.1", "2.4-1", "1.4.1-1.4.7". */
const DOTTED = String.raw`\d+(?:\.\d+)+(?:-\d+(?:\.\d+)*)?`;
/** A dotted number, or several ("1.3.1, 1.3.2"), with the name of the sign; or a plain "3." ("09 березня" is not a number). */
const CLAUSE = new RegExp(String.raw`^(?:${DOTTED}(?:(?:, | і )${DOTTED})*\.?(?: "[^"]+"\.?)?|\d+(?:-\d+)?\.)(?=\s|$)`);
const ITEM = /^(?:[а-яґєії]\)|\d+\)|-)(?=\s)/;

export function splitLine(text: string): ActLine {
    const clause = CLAUSE.exec(text)?.[0];
    const lead = clause ?? ITEM.exec(text)?.[0] ?? '';
    return { kind: clause ? 'clause' : lead ? 'item' : 'text', lead, text: text.slice(lead.length).trimStart() };
}

/** Every heading of the first aid order starts with the same words, which hides the part that differs. */
const COMMON_START = /^Порядок надання домедичної допомоги (?:постраждалим )?/;

function toSection({ text, level }: ActBlock, index: number): ActSection[] {
    if (!level) {
        return [];
    }
    const [, num = '', rest] = /^(?:(?:Розділ |Стаття )?([IVXLC]+|\d+(?:-\d+)?)\. )?([\s\S]*)$/.exec(text)!;
    const title = rest.replace(COMMON_START, '').replace(/[.*]$/, '');
    return [{ index, level, num, title: title.charAt(0).toLocaleUpperCase('uk-UA') + title.slice(1) }];
}

export function sectionsOf({ blocks }: ActText): ActSection[] {
    return blocks.flatMap(toSection);
}

/**
 * A word in any of its forms: "обгін" also finds "обгону", "швидкість" finds "швидкості".
 * The ending is dropped, and і/о/е in the last syllable are interchangeable.
 */
function wordPattern(word: string): string {
    if (/\d/.test(word)) {
        return String.raw`(?<![\d.])${word.replace(/\./g, String.raw`\.`)}(?!\d)`;
    }
    const stem = word.replace(/(?<=.{4})[аеєиіїоуюяйь]{1,2}$/, '');
    const forms = stem.length > 3 ? stem.replace(/[іоеє](?=[^аеєиіїоуюя]{1,3}$)/, '[іоеє]') : stem;
    return String.raw`(?<!\p{L})${forms.replace(/'/g, `['ʼ’\`]`)}[\p{L}'ʼ’]*`;
}

/** One pattern per word of the query; empty while there is nothing to look for. */
export function searchPatterns(query: string): string[] {
    const words = query
        .toLocaleLowerCase('uk-UA')
        .replace(/[ʼ’`]/g, "'")
        .split(/[^\p{L}\d.'-]+/u)
        .map((word) => word.replace(/^[.'-]+|[.'-]+$/g, ''))
        // Single letters ("п. 12.4", "і") match everywhere and say nothing.
        .filter((word) => word.length > 1 || /\d/.test(word));
    return [...new Set(words.map(wordPattern))];
}

/** Matches any of the words; for highlighting. */
export const anyWord = (patterns: string[]) => new RegExp(patterns.join('|'), 'giu');

const SNIPPET_BEFORE = 40;
const SNIPPET_LENGTH = 150;

function snippet(text: string, words: RegExp): TextPart[] {
    const line = text.replace(/\s+/g, ' ');
    const first = line.search(words);
    const start = first > SNIPPET_BEFORE ? line.lastIndexOf(' ', first - SNIPPET_BEFORE) + 1 : 0;
    const cut = line.indexOf(' ', start + SNIPPET_LENGTH);
    const end = cut === -1 ? line.length : cut;

    const parts: TextPart[] = [];
    let from = start;
    for (const match of line.matchAll(words)) {
        if (match.index < start || match.index + match[0].length > end) {
            continue;
        }
        parts.push({ text: line.slice(from, match.index), match: false }, { text: match[0], match: true });
        from = match.index + match[0].length;
    }
    parts.push({ text: line.slice(from, end), match: false });

    if (start > 0) {
        parts.unshift({ text: '…', match: false });
    }
    if (end < line.length) {
        parts.push({ text: '…', match: false });
    }
    return parts.filter(({ text }) => text);
}

/** Paragraphs with all the words. First the clause with exactly this number, then headings, then the text in order. */
export function searchAct({ blocks }: ActText, query: string): ActHit[] {
    const patterns = searchPatterns(query);
    if (!patterns.length) {
        return [];
    }
    const every = patterns.map((pattern) => new RegExp(pattern, 'iu'));
    const words = anyWord(patterns);
    const number = /\d+(?:[.-]\d+)*/.exec(query)?.[0];

    const ranked: ActHit[][] = [[], [], []];
    let place = '';

    blocks.forEach((block, index) => {
        if (block.level) {
            const [{ num, title }] = toSection(block, index);
            // Sign groups are numbered too: "2. Знаки пріоритету" would look like section 2.
            place = num && !(block.level === 2 && /^\d/.test(block.text)) ? `${num}. ${title}` : title;
        }
        if (!every.every((word) => word.test(block.text))) {
            return;
        }
        const own = /^\d+(?:[.-]\d+)*/.exec(block.text)?.[0];
        const rank = patterns.length === 1 && number && own === number ? 0 : block.level ? 1 : 2;
        ranked[rank].push({ index, place: block.level ? '' : place, parts: snippet(block.text, words) });
    });
    return ranked.flat();
}
