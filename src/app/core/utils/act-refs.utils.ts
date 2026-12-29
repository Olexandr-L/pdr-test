import type { ActText } from '../interfaces/acts.interfaces';

/** The same number means different things: clause 1.12, sign 1.12 "Вибоїна" and marking 1.12, the stop line. */
export type RefKind = 'clause' | 'sign' | 'marking';

export interface RefPart {
    text: string;
    /** Block the text refers to; null for plain text. */
    target: number | null;
}

/** "12.4", "1.23.1"; clauses may have a suffix: "2.4-1". */
const NUMBER = String.raw`\d+(?:\.\d+)+(?:-\d+(?!\d|\.\d))?`;
/** A number or a range; not a quantity ("класу 1.4 т"). */
const REFERENCE = new RegExp(String.raw`(?<![\d.,])(${NUMBER})(?:[-–](${NUMBER}))?(?!\d|\.\d|\s(?:т|м|см|мм|км|кг)(?!\p{L}))`, 'gu');
/** What may stand between numbers of one list. */
const LIST_GAP = /^(?:,| і| й| та| або| та\/або|,? та \(або\)| [-–])\s*$/;
/** "пункту 9.10", "п. 9.10"; the space is missing in one place of the official text. */
const AFTER_CLAUSE = /(?<!\p{L})(?:(?:під)?пункт\p{L}*|пп?\.)\s*$/iu;
/** 'підпункт "в" пункту 22.5'; several items ("а" і "б") lead to the clause itself. */
const SUB_ITEM = /(?<!"(?:,| і| та| або) )"([а-яґєії])"\s+пункту\s$/i;
/** The way explanations put it: "п. 2.9 «г»". */
const SUB_ITEM_AFTER = /^\s«([а-яґєії])»/i;
/** '1.10 «Нерівна дорога»': the name tells a sign from a marking better than the words around. */
const NAME = /^\s[«"]([^»"]+)[»"]/;
const KEYWORD = /(?<!\p{L})(?:(знак|таблич)|(розміт|ліні))/giu;

const SECTION_KINDS: Record<string, RefKind> = { '33': 'sign', '34': 'marking' };

/** What a bare number means in a section of the rules; topics of questions have the same numbers. */
export const sectionKind = (section: number | string): RefKind => SECTION_KINDS[section] ?? 'clause';

/** Whether it is worth loading the act for links. */
export const mayHaveRefs = (text: string) => text.search(REFERENCE) !== -1;

function expand(first: string, last: string | undefined): string[] {
    const from = first.split('.');
    const to = last?.split('.');
    if (!to || to.length !== from.length) {
        return last ? [first, last] : [first];
    }
    const start = Number(from.at(-1));
    const length = Math.max(Number(to.at(-1)) - start + 1, 1);
    return Array.from({ length }, (_, index) => [...from.slice(0, -1), start + index].join('.'));
}

/** Numbers a paragraph defines: "1.3.1, 1.3.2 …", "1.4.1-1.4.7 …", '5.59 "…" і 5.60 "…"'. */
function ownNumbers(text: string): string[] {
    const numbers: string[] = [];
    let end = 0;
    for (const match of text.matchAll(REFERENCE)) {
        const gap = text.slice(end, match.index).replace(/^\s"[^"]*"/, '');
        if (numbers.length ? !LIST_GAP.test(gap) : gap) {
            break;
        }
        numbers.push(...expand(match[1], match[2]));
        end = match.index + match[0].length;
    }
    return numbers;
}

const cache = new WeakMap<ActText, ActRefs>();

/** The numbers of an act are collected once. */
export function refsOf(act: ActText): ActRefs {
    let refs = cache.get(act);
    if (!refs) {
        refs = new ActRefs(act);
        cache.set(act, refs);
    }
    return refs;
}

/** Finds references to clauses, signs and markings. Only the traffic rules refer to themselves by such numbers. */
export class ActRefs {
    private readonly kinds: RefKind[] = [];
    private readonly targets: Record<RefKind, Map<string, number>> = {
        clause: new Map(),
        sign: new Map(),
        marking: new Map(),
    };

    constructor(private readonly act: ActText) {
        let kind: RefKind = 'clause';
        act.blocks.forEach(({ text, level }, index) => {
            if (level === 1) {
                kind = sectionKind(/^\d+/.exec(text)?.[0] ?? '');
            }
            this.kinds.push(kind);
            if (!level) {
                // The first one is the definition; later paragraphs only add to it.
                const known = this.targets[kind];
                ownNumbers(text).filter((number) => !known.has(number)).forEach((number) => known.set(number, index));
            }
        });
    }

    /** Splits the text of a block, starting at `from`, into plain text and references. */
    public split(block: number, from = 0): RefPart[] {
        return this.splitText(this.act.blocks[block].text, this.kinds[block], [block, block], from);
    }

    /** The same for an excerpt taken from blocks [first, last]. */
    public splitExcerpt(text: string, blocks: [number, number]): RefPart[] {
        return this.splitText(text, this.kinds[blocks[0]], blocks);
    }

    /**
     * The same for any text about the act.
     * @param own what a bare number means here, see sectionKind()
     * @param blocks where the text is from: a paragraph does not link to itself
     */
    public splitText(text: string, own: RefKind, blocks: [number, number] | null = null, from = 0): RefPart[] {
        if (this.act.doc !== 'pdr') {
            return [{ text: text.slice(from), target: null }];
        }

        const parts: RefPart[] = [];
        let done = from;
        let previous: { kind: RefKind | null; end: number } | null = null;

        const add = (start: number, end: number, target: number | null) => {
            if (target === null || (blocks && target >= blocks[0] && target <= blocks[1])) {
                return;
            }
            parts.push({ text: text.slice(done, start), target: null }, { text: text.slice(start, end), target });
            done = end;
        };

        for (const match of text.matchAll(REFERENCE)) {
            const [whole, first, last] = match;
            const start = match.index;
            const before = text.slice(0, start);
            const after = text.slice(start + whole.length);
            const kind: RefKind | null = this.isSign(first, NAME.exec(after)?.[1])
                ? 'sign'
                : previous && LIST_GAP.test(text.slice(previous.end, start))
                  ? previous.kind
                  : this.kindAfter(before, own);
            previous = { kind, end: start + whole.length };

            if (!kind || start < from) {
                continue;
            }
            const target = this.find(kind, first, (SUB_ITEM.exec(before) ?? SUB_ITEM_AFTER.exec(after))?.[1]);
            const lastTarget = last ? this.find(kind, last) : target;
            if (target === lastTarget) {
                add(start, start + whole.length, target);
            } else {
                add(start, start + first.length, target);
                add(start + whole.length - last.length, start + whole.length, lastTarget);
            }
        }
        parts.push({ text: text.slice(done), target: null });
        return parts.filter((part) => part.text);
    }

    /**
     * "п. 14.6", "знака 3.29": what the block belongs to; null if unknown. Unnumbered paragraphs continue a clause,
     * but among the signs they may be about the whole group.
     */
    public name(block: number): string | null {
        const kind = this.kinds[block];
        for (let index = block; index >= 0 && !this.act.blocks[index].level; index--) {
            const [number] = ownNumbers(this.act.blocks[index].text);
            if (number && this.targets[kind].get(number) === index) {
                return `${{ clause: 'п.', sign: 'знака', marking: 'розмітки' }[kind]} ${number}`;
            }
            if (kind !== 'clause') {
                break;
            }
        }
        return null;
    }

    private isSign(number: string, name: string | undefined): boolean {
        const index = this.targets.sign.get(number);
        const plain = (text: string) => text.toLocaleLowerCase('uk-UA').replace(/[ʼ’`]/g, "'");
        return !!name && index !== undefined && plain(this.act.blocks[index].text).includes(plain(name));
    }

    private kindAfter(before: string, own: RefKind): RefKind | null {
        if (AFTER_CLAUSE.test(before)) {
            return 'clause';
        }
        const keyword = [...before.matchAll(KEYWORD)].at(-1);
        if (keyword) {
            return keyword[1] ? 'sign' : 'marking';
        }
        return own === 'clause' ? null : own;
    }

    private find(kind: RefKind, number: string, item?: string): number | null {
        const known = this.targets[kind];
        // "5.57" is described as 5.57.1, 5.57.2...; "5.57.4" may be described together with 5.57.
        const index = known.get(number) ?? known.get(`${number}.1`) ?? known.get(number.replace(/(\.\d+)\.\d+$/, '$1'));
        if (index === undefined) {
            // "Знак із лінією посередині, 4.18": there is no such marking, so it is the sign.
            return kind === 'marking' ? this.find('sign', number) : null;
        }
        return (item && this.findItem(index, item)) || index;
    }

    /** "а)", "б)"... of the clause. */
    private findItem(clause: number, letter: string): number | null {
        const { blocks } = this.act;
        for (let index = clause + 1; index < blocks.length; index++) {
            const { text, level } = blocks[index];
            if (level || ownNumbers(text).length) {
                return null;
            }
            if (text.startsWith(`${letter})`)) {
                return index;
            }
        }
        return null;
    }
}
