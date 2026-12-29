import type { QuestionWithCategory } from '../interfaces/questions.interfaces';
import type { AnswerMap } from '../persistence/persisted-data';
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
        const readiness = getReadiness(bank, [], {});
        expect(readiness).toMatchObject({ missing: 60, chance: null, weakest: null });
        expect(readiness?.missingIn).toHaveLength(4);
    });

    it('does not make up for one block with another', () => {
        const readiness = getReadiness(bank, [], log({ 1: [100, 0], 35: [12, 0], 44: [12, 0], 37: [4, 0] }));
        expect(readiness).toMatchObject({ missing: 2, missingIn: ['Домедична допомога'], chance: null });
    });

    it('is high when everything is known and grows with correct answers', () => {
        const chance = (answers: AnswerMap) => getReadiness(bank, [], answers)!.chance!;
        expect(chance(all(100, 0))).toBeGreaterThan(0.95);
        expect(chance(all(50, 25))).toBeLessThan(0.05);
        expect(chance(all(50, 5))).toBeGreaterThan(chance(all(50, 10)));
    });

    it('names the block that costs the most answers, by its share of the exam', () => {
        // First aid is known worse, but there are five times more questions about the rules.
        const answers = log({ 1: [100, 20], 35: [100, 0], 44: [100, 0], 37: [100, 40] });
        expect(getReadiness(bank, [], answers)?.weakest).toMatchObject({ name: 'Правила дорожнього руху', weakestTopic: 1 });
    });

    it('counts a corrected mistake as known, but judges new questions by first tries', () => {
        const first = all(50, 25);
        const tests = [{ id: 1, questions: [], answers: Object.values(first).map((answer) => ({ ...answer, answerIndex: 1 })) }];
        const corrected = Object.fromEntries(
            Object.entries(first).map(([key, answer]) => [key, { ...answer, isCorrect: true, answeredAt: 1000 }]),
        );
        const [block] = getReadiness(bank, tests, corrected)!.blocks;
        // Half of the questions are known, the other half is guessed as well as the first tries were.
        expect(block.chance).toBeCloseTo((0.97 + 0.5) / 2, 5);
    });

    it('has no estimate when a block did not load', () => {
        expect(getReadiness(bank.filter(({ category }) => category !== 37), [], all(50, 0))).toBeNull();
    });
});
