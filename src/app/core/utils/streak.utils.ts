import type { AnswerRecord } from '../interfaces/questions.interfaces';
import type { PersistedData } from '../persistence/persisted-data';
import { startOfDay } from './review.utils';
import { isAnswered } from './test.utils';

/** Every time a record knows its question was answered at (one per day). */
const answerTimes = ({ answeredAt, earlierAt = [] }: AnswerRecord) => [...earlierAt, answeredAt];

/**
 * `record` with the days `other`, a record of the same question, was answered on. The log keeps one
 * answer per question: without them, answering yesterday's questions again would erase yesterday
 * from the streak. Returns the same object when there is nothing to add.
 */
export function keepDays(record: AnswerRecord, other: AnswerRecord | undefined): AnswerRecord {
    const known = new Set(answerTimes(record).map((time) => startOfDay(time)));
    const added: number[] = [];
    for (const time of other ? answerTimes(other) : []) {
        const day = startOfDay(time);
        if (!known.has(day)) {
            known.add(day);
            added.push(time);
        }
    }
    return added.length
        ? { ...record, earlierAt: [...(record.earlierAt ?? []), ...added].sort((a, b) => a - b) }
        : record;
}

/** Starts of the days with at least one answer, in any mode. */
export function studyDays({ tests, progress, answers }: PersistedData): Set<number> {
    const times = [
        ...tests.flatMap((test) => test.answers.filter(isAnswered).map(({ answeredAt }) => answeredAt ?? test.id)),
        ...Object.values(progress).flatMap((run) =>
            run.answers.filter(isAnswered).map(({ answeredAt }) => answeredAt ?? run.updatedAt),
        ),
        ...Object.values(answers).flatMap(answerTimes),
    ];
    return new Set(times.map((time) => startOfDay(time)));
}

export interface StreakDay {
    /** Start of the day. */
    at: number;
    done: boolean;
    today: boolean;
}

export interface Streak {
    /** Days in a row up to today; until there is an answer today, up to yesterday. */
    current: number;
    best: number;
    doneToday: boolean;
    /** The last seven days, today is the last one. */
    week: StreakDay[];
}

function lengthUpTo(days: ReadonlySet<number>, last: number): number {
    let length = 0;
    // Calendar steps, not 24 hours: two days a year are shorter or longer.
    for (let day = last; days.has(day); day = startOfDay(day, -1)) {
        length++;
    }
    return length;
}

export function getStreak(days: ReadonlySet<number>, now: number): Streak {
    const today = startOfDay(now);
    const doneToday = days.has(today);
    const lastDays = [...days].filter((day) => !days.has(startOfDay(day, 1)));

    return {
        current: lengthUpTo(days, doneToday ? today : startOfDay(now, -1)),
        best: Math.max(0, ...lastDays.map((day) => lengthUpTo(days, day))),
        doneToday,
        week: Array.from({ length: 7 }, (_, index) => {
            const at = startOfDay(now, index - 6);
            return { at, done: days.has(at), today: at === today };
        }),
    };
}
