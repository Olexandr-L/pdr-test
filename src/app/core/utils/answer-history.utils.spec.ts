import type { AnswerRecord } from '../interfaces/questions.interfaces';
import { sanitizeAnswerLog } from '../persistence/persisted-data';
import { keepHistory } from './answer-history.utils';

const at = (day: number, hour = 12) => new Date(2026, 4, day, hour).getTime();
const record = (answeredAt: number, rest: Partial<AnswerRecord> = {}): AnswerRecord => ({
    categoryId: 1,
    questionId: 1,
    isCorrect: true,
    answeredAt,
    ...rest,
});

describe('keepHistory', () => {
    it('adds only the days that are missing', () => {
        expect(keepHistory(record(at(3)), record(at(2), { earlierAt: [at(1)] })).earlierAt).toEqual([at(1), at(2)]);
        expect(keepHistory(record(at(3, 20)), record(at(3, 9))).earlierAt).toBeUndefined();
    });

    it('keeps the first try through any number of answers', () => {
        const mistake = record(at(1), { isCorrect: false });
        const corrected = keepHistory(record(at(1, 13)), mistake);
        const repeated = keepHistory(record(at(5)), corrected);
        for (const answer of [corrected, repeated]) {
            expect(answer).toMatchObject({ isCorrect: true, firstAt: at(1), firstCorrect: false });
        }
    });

    it('returns the same record when there is nothing to add', () => {
        const mine = record(at(3), { earlierAt: [at(1)], firstAt: at(1), firstCorrect: false });
        expect(keepHistory(mine, undefined)).toBe(mine);
        expect(keepHistory(mine, { ...mine })).toBe(mine);
        expect(keepHistory(mine, record(at(1)))).toBe(mine);
    });

    it('survives saving, without broken values', () => {
        const saved = record(at(3), { earlierAt: [at(1)], firstAt: at(1), firstCorrect: false });
        expect(sanitizeAnswerLog(JSON.parse(JSON.stringify({ '1:1': saved })))).toEqual({ '1:1': saved });
        const broken = { ...saved, earlierAt: ['x', null], firstCorrect: 'no' };
        expect(sanitizeAnswerLog([broken])['1:1']).toEqual(record(at(3)));
    });
});
