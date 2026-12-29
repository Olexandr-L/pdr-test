import type { AnswerRecord, QuestionWithCategory } from '../interfaces/questions.interfaces';
import type { AnswerMap } from '../persistence/persisted-data';
import { DAILY_SIZE, getReviews, nextReview, planDay, startOfDay } from './review.utils';

const NOON = new Date(2026, 4, 10, 12).getTime();
const questions = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ id: index + 1, category: 1 }) as QuestionWithCategory);
const log = (records: Partial<AnswerRecord>[]): AnswerMap =>
    Object.fromEntries(
        records.map((record) => [
            `1:${record.questionId}`,
            { categoryId: 1, questionId: 0, isCorrect: true, answeredAt: 1, ...record },
        ]),
    );

describe('nextReview', () => {
    it('brings a mistake back after 1, 3, 7 and 16 days, then drops it', () => {
        const days: number[] = [];
        let now = NOON;
        let review = nextReview(undefined, false, now);
        while (review) {
            days.push(Math.round((review.dueAt - startOfDay(now)) / 86_400_000));
            now = review.dueAt + 3_600_000;
            review = nextReview(review, true, now);
        }
        expect(days).toEqual([1, 3, 7, 16]);
    });

    it('does not count a correct answer given before the question is due', () => {
        const review = { step: 1, dueAt: NOON + 1 };
        expect(nextReview(review, true, NOON)).toBe(review);
    });

    it('starts over after a new mistake', () => {
        expect(nextReview({ step: 3, dueAt: NOON }, false, NOON)).toEqual({ step: 0, dueAt: startOfDay(NOON, 1) });
    });

    it('has nothing to repeat without a mistake', () => {
        expect(nextReview(undefined, true, NOON)).toBeUndefined();
    });
});

describe('getReviews', () => {
    const schedule = { reviewStep: 2, reviewAt: startOfDay(NOON, 7) };

    it('brings a lucky guess back the next day, and restores the schedule when the mark is taken off', () => {
        const review = (record: Partial<AnswerRecord>) =>
            getReviews([], log([{ questionId: 1, answeredAt: NOON, ...record }])).get('1:1');
        const nextDay = { step: 0, dueAt: startOfDay(NOON, 1) };
        expect(review({ guessed: true, guessedAt: NOON })).toEqual(nextDay);
        expect(review({ guessed: true, guessedAt: NOON, ...schedule })).toEqual(nextDay);
        expect(review({ guessed: false, guessedAt: NOON, ...schedule })).toEqual({ step: 2, dueAt: schedule.reviewAt });
        expect(review({ guessed: false, guessedAt: NOON })).toBeUndefined();
    });
});

describe('planDay', () => {
    it('fills the day with due questions first, then with new ones', () => {
        const answers = log([{ questionId: 1, isCorrect: false, reviewStep: 0, reviewAt: NOON - 1 }]);
        const plan = planDay(questions(40), [], answers, NOON);
        expect(plan.review.map(({ id }) => id)).toEqual([1]);
        expect(plan.fresh).toHaveLength(DAILY_SIZE - 1);
        expect(plan.fresh.map(({ id }) => id)).not.toContain(1);
    });

    it('puts the longest overdue first and keeps the size of the day', () => {
        const answers = log(
            Array.from({ length: 25 }, (_, index) => ({ questionId: index + 1, isCorrect: false, reviewStep: 0, reviewAt: 25 - index })),
        );
        const plan = planDay(questions(40), [], answers, NOON);
        expect(plan.review).toHaveLength(DAILY_SIZE);
        expect(plan.review[0].id).toBe(25);
        expect(plan.fresh).toEqual([]);
    });

    it('counts what was already answered today, not yesterday', () => {
        const answers = log([
            { questionId: 1, dailyAt: NOON - 1 },
            { questionId: 2, dailyAt: startOfDay(NOON) - 1 },
        ]);
        expect(planDay(questions(40), [], answers, NOON).fresh).toHaveLength(DAILY_SIZE - 1);
    });
});
