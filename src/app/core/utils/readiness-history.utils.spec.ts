import type { AnswerRecord, QuestionWithCategory, TestData, UserAnswer } from '../interfaces/questions.interfaces';
import type { AnswerMap, PersistedData } from '../persistence/persisted-data';
import { dataAsOf, examWeeks, readinessHistory } from './readiness-history.utils';
import { getReadiness } from './readiness.utils';

const at = (day: number, hour = 12) => new Date(2026, 4, day, hour).getTime();
const data = (part: Partial<PersistedData>): PersistedData => ({ tests: [], progress: {}, answers: {}, ...part });
const bank = [1, 35, 37, 44].flatMap((category) =>
    Array.from({ length: 100 }, (_, index) => ({ id: index + 1, category }) as QuestionWithCategory),
);
/** Questions `from`–`to` of every topic. */
const log = (from: number, to: number, record: Partial<AnswerRecord>): AnswerMap =>
    Object.fromEntries(
        bank
            .filter(({ id }) => id >= from && id <= to)
            .map(({ category, id }) => [
                `${category}:${id}`,
                { categoryId: category, questionId: id, isCorrect: true, answeredAt: at(1), ...record },
            ]),
    );

describe('dataAsOf', () => {
    it('goes back to the first try when the latest answer was given later', () => {
        const answers = log(1, 1, { answeredAt: at(5), firstAt: at(2), firstCorrect: false });
        expect(dataAsOf(data({ answers }), at(6)).answers).toEqual(answers);
        expect(dataAsOf(data({ answers }), at(3)).answers['1:1']).toEqual({
            categoryId: 1,
            questionId: 1,
            isCorrect: false,
            answeredAt: at(2),
        });
        expect(dataAsOf(data({ answers }), at(1)).answers).toEqual({});
    });

    it('takes from a run only the answers given by then', () => {
        const answers = [at(1), at(3), undefined].map((answeredAt) => ({ answerIndex: 1, answeredAt }) as UserAnswer);
        const tests = [{ id: at(4), questions: [], answers } as unknown as TestData];
        const given = (time: number) => dataAsOf(data({ tests }), time).tests[0].answers.filter((a) => a.answerIndex).length;
        expect([given(at(2)), given(at(3)), given(at(4))]).toEqual([1, 2, 3]);
    });
});

describe('readinessHistory', () => {
    it('grows as questions are learned; the last point is the readiness now', () => {
        const stored = data({
            answers: {
                ...log(1, 40, { answeredAt: at(9), firstAt: at(3), firstCorrect: false }),
                ...log(41, 100, { answeredAt: at(3) }),
                // Too few answers on the first day: there is no estimate for it.
                ...log(50, 50, { answeredAt: at(1) }),
            },
        });
        const history = readinessHistory(bank, stored);
        expect(history.map((point) => new Date(point.at).getDate())).toEqual([3, 9]);
        expect(history[0].chance).toBeLessThan(history[1].chance);
        expect(history[1].chance).toBe(getReadiness(bank, stored)!.chance);
    });

    it('does not spend the places on the days before the first estimate', () => {
        const only = (topic: number, from: number, to: number, day: number) =>
            Object.fromEntries(Object.entries(log(from, to, { answeredAt: at(day) })).filter(([key]) => key.startsWith(`${topic}:`)));
        const answers = Object.assign(
            {},
            // One topic for 29 days, the other blocks only on the day before the last.
            ...Array.from({ length: 29 }, (_, index) => only(1, index + 1, index + 1, index + 1)),
            only(1, 30, 40, 30), only(35, 1, 20, 30), only(37, 1, 20, 30), only(44, 1, 20, 30),
            only(1, 41, 41, 31),
        );
        const days = readinessHistory(bank, data({ answers })).map((point) => new Date(point.at).getDate());
        expect(days).toEqual([30, 31]);
    });

    it('keeps the first and the last day when there are too many', () => {
        const answers = Object.assign({}, ...Array.from({ length: 28 }, (_, i) => log(i * 3 + 1, i * 3 + 3, { answeredAt: at(i + 1) })));
        // Three answers a day in each block: the rules need 30, so there is an estimate from the tenth day.
        const days = readinessHistory(bank, data({ answers })).map((point) => new Date(point.at).getDate());
        expect(days).toHaveLength(19);
        expect([days[0], days.at(-1)]).toEqual([10, 28]);
    });
});

describe('examWeeks', () => {
    const exam = (id: number, isCorrect = true, mode: TestData['mode'] = 'exam') =>
        ({ id, mode, questions: [{}], answers: [{ answerIndex: 1, isCorrect }] }) as unknown as TestData;

    it('counts full exams from Monday to Sunday, with the empty weeks between', () => {
        // 4 May 2026 is a Monday.
        const tests = [exam(at(4, 0)), exam(at(10, 23), false), exam(at(6), true, 'categoryExam'), exam(at(18))];
        expect(examWeeks(tests, at(20))).toEqual([
            { from: at(4, 0), to: at(10, 0), passed: 1, total: 2 },
            { from: at(11, 0), to: at(17, 0), passed: 0, total: 0 },
            { from: at(18, 0), to: at(24, 0), passed: 1, total: 1 },
        ]);
        expect(examWeeks(tests, at(20), 2)).toHaveLength(2);
        expect(examWeeks([], at(20))).toEqual([]);
    });
});
