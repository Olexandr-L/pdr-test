import type { QuestionWithCategory, TestData, TestProgress, UserAnswer } from '../interfaces/questions.interfaces';
import type { AnswerMap, PersistedData } from '../persistence/persisted-data';
import { keepHistory } from './answer-history.utils';
import { getReadiness, passChance } from './readiness.utils';

/** One topic of every block, 100 questions each. */
const TOPICS = [1, 35, 37, 44];
const bank = TOPICS.flatMap((category) =>
    Array.from({ length: 100 }, (_, index) => ({ id: index + 1, category }) as QuestionWithCategory),
);
/** The first `total` questions of the topic are answered, the first `wrong` of them wrongly. */
const log = (topics: Record<number, [total: number, wrong: number]>): AnswerMap =>
    Object.fromEntries(
        Object.entries(topics).flatMap(([topic, [total, wrong]]) =>
            Array.from({ length: total }, (_, index) => [
                `${topic}:${index + 1}`,
                { categoryId: Number(topic), questionId: index + 1, isCorrect: index >= wrong, answeredAt: index + 1 },
            ]),
        ),
    );
const all = (total: number, wrong: number) => log(Object.fromEntries(TOPICS.map((topic) => [topic, [total, wrong]])));

const data = (answers: AnswerMap, rest: Partial<PersistedData> = {}): PersistedData => ({ tests: [], progress: {}, answers, ...rest });

describe('passChance', () => {
    it('matches the binomial distribution', () => {
        const twenty = (chance: number) => Array.from({ length: 20 }, () => chance);
        expect(passChance(twenty(1))).toBe(1);
        expect(passChance(twenty(0))).toBe(0);
        expect(passChance(twenty(0.9))).toBeCloseTo(0.6769, 4);
        expect(passChance(twenty(0.8))).toBeCloseTo(0.2061, 4);
    });
});

describe('getReadiness', () => {
    it('asks for as many answers as three exams have', () => {
        const readiness = getReadiness(bank, data({}));
        expect(readiness).toMatchObject({ missing: 60, chance: null, weakestTopic: null });
        expect(readiness?.missingIn).toHaveLength(4);
    });

    it('does not make up for one block with another', () => {
        const readiness = getReadiness(bank, data(log({ 1: [100, 0], 35: [12, 0], 44: [12, 0], 37: [4, 0] })));
        expect(readiness).toMatchObject({ missing: 2, missingIn: ['Домедична допомога'], chance: null });
    });

    it('is high when everything is known and grows with correct answers', () => {
        const chance = (answers: AnswerMap) => getReadiness(bank, data(answers))!.chance!;
        expect(chance(all(100, 0))).toBeGreaterThan(0.95);
        expect(chance(all(50, 25))).toBeLessThan(0.05);
        expect(chance(all(50, 5))).toBeGreaterThan(chance(all(50, 10)));
    });

    it('does not take a lucky guess for knowledge', () => {
        const known = all(100, 0);
        const guessed = Object.fromEntries(Object.entries(known).map(([key, answer]) => [key, { ...answer, guessed: true, guessedAt: 200 }]));
        expect(getReadiness(bank, data(guessed))!.blocks[0].chance).toBeCloseTo(1 / 3, 5);
    });

    it('names the topic that costs the most answers, by the share of its block in the exam', () => {
        // First aid is known worse, but there are five times more questions about the rules.
        const answers = log({ 1: [100, 20], 35: [100, 0], 44: [100, 0], 37: [100, 40] });
        expect(getReadiness(bank, data(answers))?.weakestTopic).toBe(1);
    });

    it('compares topics of different blocks, not only those of the weakest block', () => {
        // The rules lose more answers than first aid, but over ten topics: each of them costs less.
        const rules = Array.from({ length: 10 }, (_, index) => index + 1);
        const wide = [...rules, 35, 37, 44].flatMap((category) =>
            Array.from({ length: 100 }, (_, index) => ({ id: index + 1, category }) as QuestionWithCategory),
        );
        const answers = log({
            ...Object.fromEntries(rules.map((topic) => [topic, [100, 15]])),
            35: [100, 0],
            37: [100, 50],
            44: [100, 0],
        });
        expect(getReadiness(wide, data(answers))?.weakestTopic).toBe(37);
    });

    describe('counts a corrected mistake as known, but judges new questions by first tries', () => {
        const first = all(50, 25);
        const given: UserAnswer[] = Object.values(first).map((answer) => ({ ...answer, answerIndex: 1 }));
        const corrected = Object.fromEntries(
            Object.entries(first).map(([key, answer]) => [key, { ...answer, isCorrect: true, answeredAt: 1000 }]),
        );
        const check = (stored: PersistedData) =>
            // Half of the questions are known, the other half is guessed as well as the first tries were.
            expect(getReadiness(bank, stored)!.blocks[0].chance).toBeCloseTo((0.97 + 0.5) / 2, 5);

        it('from a finished run', () => {
            check(data(corrected, { tests: [{ id: 1, questions: [], answers: given } as TestData] }));
        });

        it('from a topic that is not finished', () => {
            const run = { categoryId: 1, questionIds: [], answers: given, currentQuestionIndex: 0, updatedAt: 60 } as TestProgress;
            check(data(corrected, { progress: { 1: run } }));
        });

        it('from the log, when the run was abandoned', () => {
            check(data(Object.fromEntries(Object.entries(corrected).map(([key, answer]) => [key, keepHistory(answer, first[key])]))));
        });
    });

    it('has no estimate when a block did not load', () => {
        expect(getReadiness(bank.filter(({ category }) => category !== 37), data(all(50, 0)))).toBeNull();
    });
});
