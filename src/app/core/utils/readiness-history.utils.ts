import type { AnswerRecord, QuestionWithCategory, TestData, UserAnswer } from '../interfaces/questions.interfaces';
import type { AnswerMap, PersistedData } from '../persistence/persisted-data';
import { firstTry } from './answer-history.utils';
import { getReadiness } from './readiness.utils';
import { startOfDay } from './review.utils';
import { studyDays } from './streak.utils';
import { getTestMode, isAnswered, summarizeTest } from './test.utils';

/** Every point is a whole estimate: enough for a line, and quick on a phone. */
const MAX_POINTS = 20;

export interface ReadinessPoint {
    /** Start of the day; the estimate is as of its end. */
    at: number;
    /** Chance to pass the exam, 0–1. */
    chance: number;
}

/**
 * What was known at `time`. The log keeps only the first and the latest answer to a question, so
 * an answer between them counts only if it is in the results or in a topic run.
 */
export function dataAsOf({ tests, progress, answers }: PersistedData, time: number): PersistedData {
    const until = (list: UserAnswer[], fallback: number) =>
        list.map((answer) =>
            isAnswered(answer) && (answer.answeredAt ?? fallback) <= time ? answer : ({} as UserAnswer),
        );

    const log: AnswerMap = {};
    for (const [key, record] of Object.entries(answers)) {
        if (record.answeredAt <= time) {
            log[key] = record;
            continue;
        }
        const first = firstTry(record);
        if (first.at <= time) {
            const { categoryId, questionId } = record;
            log[key] = { categoryId, questionId, isCorrect: first.isCorrect, answeredAt: first.at } satisfies AnswerRecord;
        }
    }
    return {
        tests: tests.map((test) => ({ ...test, answers: until(test.answers, test.id) })),
        progress: Object.fromEntries(
            Object.entries(progress).map(([id, run]) => [id, { ...run, answers: until(run.answers, run.updatedAt) }]),
        ),
        answers: log,
    };
}

/** At most `max` items, evenly spread, always with the first and the last one. */
function thinOut<T>(items: T[], max: number): T[] {
    return items.length <= max
        ? items
        : Array.from({ length: max }, (_, index) => items[Math.round((index * (items.length - 1)) / (max - 1))]);
}

/**
 * How the readiness changed over the days with answers. It is counted again from the answers, so
 * it is there for the days before the chart existed too. Days without enough answers for an estimate are left out.
 */
export function readinessHistory(questions: QuestionWithCategory[], data: PersistedData): ReadinessPoint[] {
    const days = [...studyDays(data)].sort((a, b) => a - b);
    const chanceAt = (day: number) => getReadiness(questions, dataAsOf(data, startOfDay(day, 1) - 1))?.chance ?? null;

    // Answers only add up, so once there is an estimate there is one on every later day.
    // The days before are left out first: they must not take the places of the others.
    let from = 0;
    let to = days.length;
    while (from < to) {
        const middle = (from + to) >> 1;
        if (chanceAt(days[middle]) === null) {
            from = middle + 1;
        } else {
            to = middle;
        }
    }
    return thinOut(days.slice(from), MAX_POINTS).flatMap((at) => {
        const chance = chanceAt(at);
        return chance === null ? [] : [{ at, chance }];
    });
}

export interface ExamWeek {
    /** Monday. */
    from: number;
    /** Sunday. */
    to: number;
    passed: number;
    total: number;
}

function startOfWeek(time: number): number {
    return startOfDay(time, -((new Date(time).getDay() + 6) % 7));
}

/** Full exams (not the topic ones) of the last weeks, up to the current one; weeks without exams are zeros. */
export function examWeeks(tests: TestData[], now: number, max = 8): ExamWeek[] {
    const exams = tests.filter((test) => getTestMode(test) === 'exam');
    if (!exams.length) {
        return [];
    }
    const first = startOfWeek(Math.min(...exams.map(({ id }) => id)));
    const weeks: ExamWeek[] = [];

    for (let from = startOfWeek(now); from >= first && weeks.length < max; from = startOfDay(from, -7)) {
        const next = startOfDay(from, 7);
        const inWeek = exams.filter(({ id }) => id >= from && id < next);
        weeks.unshift({
            from,
            to: startOfDay(from, 6),
            passed: inWeek.filter((test) => summarizeTest(test).passed).length,
            total: inWeek.length,
        });
    }
    return weeks;
}
