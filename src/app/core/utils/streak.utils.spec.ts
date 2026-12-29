import type { AnswerRecord, TestData, UserAnswer } from '../interfaces/questions.interfaces';
import { sanitizeAnswerLog, type PersistedData } from '../persistence/persisted-data';
import { startOfDay } from './review.utils';
import { getStreak, keepDays, studyDays } from './streak.utils';

const at = (day: number, hour = 12, month = 4) => new Date(2026, month, day, hour).getTime();
const days = (...list: number[]) => new Set(list.map((day) => startOfDay(at(day))));
const record = (answeredAt: number, earlierAt?: number[]): AnswerRecord => ({
    categoryId: 1,
    questionId: 1,
    isCorrect: true,
    answeredAt,
    ...(earlierAt && { earlierAt }),
});
const data = (part: Partial<PersistedData>): PersistedData => ({ tests: [], progress: {}, answers: {}, ...part });

describe('getStreak', () => {
    it('is empty without answers', () => {
        expect(getStreak(new Set(), at(10))).toMatchObject({ current: 0, best: 0, doneToday: false });
    });

    it('counts the days in a row up to today', () => {
        expect(getStreak(days(6, 8, 9, 10), at(10))).toMatchObject({ current: 3, best: 3, doneToday: true });
    });

    it('is not over until the day ends', () => {
        expect(getStreak(days(8, 9), at(10, 23))).toMatchObject({ current: 2, doneToday: false });
        expect(getStreak(days(8, 9), at(11, 0))).toMatchObject({ current: 0, best: 2 });
    });

    it('remembers the longest one', () => {
        expect(getStreak(days(1, 2, 3, 4, 9, 10), at(10))).toMatchObject({ current: 2, best: 4 });
    });

    it('is not broken by the days when the clocks change', () => {
        for (const month of [2, 9]) {
            const all = new Set(Array.from({ length: 31 }, (_, index) => startOfDay(at(index + 1, 12, month))));
            expect(getStreak(all, at(31, 12, month)).current).toBe(31);
        }
    });

    it('shows the last seven days, today last', () => {
        const { week } = getStreak(days(4, 10), at(10));
        expect(week.map(({ done }) => done)).toEqual([true, false, false, false, false, false, true]);
        expect(week.map(({ today }) => today).lastIndexOf(true)).toBe(6);
    });
});

describe('studyDays', () => {
    it('takes answers from the results, unfinished topics and the log, without skipped questions', () => {
        const reply = (answeredAt?: number) => ({ questionId: 1, categoryId: 1, answerIndex: 1, isCorrect: true, answeredAt }) as UserAnswer;
        const result = studyDays(
            data({
                // The second answer is from before the time was recorded: the time of the run is used.
                tests: [{ id: at(2), questions: [], answers: [reply(at(1)), reply()] } as TestData, { id: at(7), questions: [], answers: [{} as UserAnswer] }],
                progress: { 1: { categoryId: 1, questionIds: [1], answers: [reply(at(3))], currentQuestionIndex: 0, updatedAt: at(8) } },
                answers: { '1:1': record(at(5), [at(4)]) },
            }),
        );
        expect(result).toEqual(days(1, 2, 3, 4, 5));
    });
});

describe('keepDays', () => {
    it('adds only the days that are missing', () => {
        expect(keepDays(record(at(3)), record(at(2), [at(1)])).earlierAt).toEqual([at(1), at(2)]);
        const same = record(at(3, 20));
        expect(keepDays(same, record(at(3, 9)))).toBe(same);
        expect(keepDays(same, undefined)).toBe(same);
    });

    it('survives saving', () => {
        const saved = record(at(3), [at(1)]);
        expect(sanitizeAnswerLog(JSON.parse(JSON.stringify({ '1:1': saved })))).toEqual({ '1:1': saved });
        expect(sanitizeAnswerLog([{ ...saved, earlierAt: ['x', null] }])['1:1']).toEqual(record(at(3)));
    });
});
