import type { QuestionWithCategory, TestData } from '../interfaces/questions.interfaces';
import { answerKey, type AnswerMap } from '../persistence/persisted-data';
import { isGuess } from './answer-history.utils';
import { latestResults, shuffle } from './test.utils';

/** Questions a day, repeated and new ones together. */
export const DAILY_SIZE = 20;

/** Days until a question with a mistake comes back: first after the mistake, then after each correct answer. */
const REVIEW_DAYS = [1, 3, 7, 16];

/** A question to repeat; `step` is the index in REVIEW_DAYS it is waiting for. */
export interface Review {
    step: number;
    /** Start of the day the question comes back on. */
    dueAt: number;
}

/** Local midnight, `days` later. */
export function startOfDay(time: number, days = 0): number {
    const date = new Date(time);
    // The hours go last: where the clocks change at midnight, some days start at 01:00.
    date.setDate(date.getDate() + days);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
}

/**
 * The schedule after an answer given in any mode. A mistake starts it over. A correct answer moves it
 * on only when the question was due: right after reading the explanation it proves nothing.
 * Undefined: nothing to repeat (never a mistake, or every step is passed).
 */
export function nextReview(current: Review | undefined, isCorrect: boolean, now: number): Review | undefined {
    if (!isCorrect) {
        return startReview(now);
    }
    if (!current || current.dueAt > now) {
        return current;
    }
    const step = current.step + 1;
    return step < REVIEW_DAYS.length ? { step, dueAt: startOfDay(now, REVIEW_DAYS[step]) } : undefined;
}

/** The schedule of a question that was just learned: after a mistake or a lucky guess. */
const startReview = (answeredAt: number): Review => ({ step: 0, dueAt: startOfDay(answeredAt, REVIEW_DAYS[0]) });

/** Questions to repeat, by answerKey. Mistakes made before the schedule existed are due the day after. */
export function getReviews(tests: TestData[], answers: AnswerMap): Map<string, Review> {
    const reviews = new Map<string, Review>();

    for (const { ref, isCorrect, at } of latestResults(tests, Object.values(answers))) {
        const key = answerKey(ref.categoryId, ref.questionId);
        const record = answers[key];
        if (isGuess(record, at)) {
            // The saved schedule is left as it was: it is back when the mark is taken off.
            reviews.set(key, startReview(at));
        } else if (record?.answeredAt === at && record.reviewAt !== undefined) {
            reviews.set(key, { step: record.reviewStep ?? 0, dueAt: record.reviewAt });
        } else if (!isCorrect) {
            reviews.set(key, startReview(at));
        }
    }
    return reviews;
}

export interface DayPlan {
    /** What is left for today: questions to repeat, the longest overdue first... */
    review: QuestionWithCategory[];
    /** ...and, in the remaining places, random ones that were never answered. */
    fresh: QuestionWithCategory[];
    /** How many questions to repeat there will be tomorrow (without today's future mistakes). */
    tomorrow: number;
}

export function planDay(questions: QuestionWithCategory[], tests: TestData[], answers: AnswerMap, now: number): DayPlan {
    const reviews = getReviews(tests, answers);
    const seen = new Set(
        latestResults(tests, Object.values(answers)).map(({ ref }) => answerKey(ref.categoryId, ref.questionId)),
    );
    const today = startOfDay(now);
    const done = Object.values(answers).filter(({ dailyAt }) => dailyAt !== undefined && dailyAt >= today).length;
    const left = Math.max(0, DAILY_SIZE - done);

    const dueBy = (time: number) =>
        questions
            .flatMap((question) => {
                const review = reviews.get(answerKey(question.category, question.id));
                return review && review.dueAt <= time ? [{ question, dueAt: review.dueAt }] : [];
            })
            .sort((a, b) => a.dueAt - b.dueAt)
            .map(({ question }) => question);

    const review = dueBy(now).slice(0, left);
    const fresh = shuffle(questions.filter(({ category, id }) => !seen.has(answerKey(category, id)))).slice(
        0,
        left - review.length,
    );
    return { review, fresh, tomorrow: Math.min(DAILY_SIZE, dueBy(startOfDay(now, 1)).length) };
}
