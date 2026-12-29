import type { QuestionWithCategory, TestData, UserAnswer } from '../interfaces/questions.interfaces';
import { getMistakeRefs, maxMistakes, pickExamQuestions, summarizeTest } from './test.utils';

const question = (id: number, category = 1) => ({ id, category }) as QuestionWithCategory;
const many = (category: number, count: number) => Array.from({ length: count }, (_, index) => question(index + 1, category));
const reply = (questionId: number, isCorrect: boolean, answeredAt?: number): UserAnswer => ({
    questionId,
    categoryId: 1,
    answerIndex: 1,
    isCorrect,
    answeredAt,
});
const exam = (total: number, mistakes: number, skipped = 0): TestData => ({
    id: 1,
    mode: 'categoryExam',
    categoryId: 1,
    questions: many(1, total),
    answers: Array.from({ length: total }, (_, index) =>
        index < skipped ? ({} as UserAnswer) : reply(index + 1, index >= skipped + mistakes),
    ),
});

describe('maxMistakes', () => {
    it.each([[1, 0], [5, 1], [8, 1], [14, 1], [15, 2], [20, 2], [357, 2]])('for %i questions allows %i', (total, allowed) => {
        expect(maxMistakes(total)).toBe(allowed);
    });
});

describe('summarizeTest', () => {
    it('does not pass an exam of a single question answered wrongly', () => {
        expect(summarizeTest(exam(1, 1)).passed).toBe(false);
        expect(summarizeTest(exam(1, 0)).passed).toBe(true);
    });

    it('allows two mistakes of 20, and no skipped questions', () => {
        expect(summarizeTest(exam(20, 2)).passed).toBe(true);
        expect(summarizeTest(exam(20, 3)).passed).toBe(false);
        expect(summarizeTest(exam(20, 0, 1))).toMatchObject({ passed: false, skipped: 1, correct: 19 });
    });

    it('has no outcome outside an exam', () => {
        expect(summarizeTest({ ...exam(5, 5), mode: 'learning' }).passed).toBeNull();
    });
});

describe('pickExamQuestions', () => {
    const blocks = (picked: QuestionWithCategory[]) => [
        picked.filter(({ category }) => category <= 34).length,
        picked.filter(({ category }) => [35, 36, 38, 39].includes(category)).length,
        picked.filter(({ category }) => category >= 44).length,
        picked.filter(({ category }) => category === 37).length,
    ];

    it('follows the quotas of the real exam', () => {
        const picked = pickExamQuestions([1, 35, 37, 44].flatMap((category) => many(category, 30)));
        expect(blocks(picked)).toEqual([10, 4, 4, 2]);
        expect(new Set(picked).size).toBe(20);
    });

    it('keeps the size when a block did not load', () => {
        expect(pickExamQuestions([...many(1, 30), ...many(35, 30)])).toHaveLength(20);
    });
});

describe('getMistakeRefs', () => {
    it('goes by the latest answer, from the results and from the log', () => {
        const tests: TestData[] = [{ id: 10, questions: [], answers: [reply(1, false, 5), reply(2, true, 6), reply(3, false)] }];
        const log = [
            { categoryId: 1, questionId: 1, isCorrect: true, answeredAt: 7 },
            { categoryId: 1, questionId: 2, isCorrect: false, answeredAt: 8 },
            // Older than the result, which was finished at 10.
            { categoryId: 1, questionId: 3, isCorrect: true, answeredAt: 9 },
        ];
        expect(getMistakeRefs(tests, log).map(({ questionId }) => questionId)).toEqual([2, 3]);
    });
});
