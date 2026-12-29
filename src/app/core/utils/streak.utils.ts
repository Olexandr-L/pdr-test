import type { PersistedData } from '../persistence/persisted-data';
import { answerTimes } from './answer-history.utils';
import { startOfDay } from './review.utils';
import { isAnswered } from './test.utils';

/** When the answers were given, in any mode; the same answer may be there twice. */
export function studyTimes({ tests, progress, answers }: PersistedData): number[] {
    return [
        ...tests.flatMap((test) => test.answers.filter(isAnswered).map(({ answeredAt }) => answeredAt ?? test.id)),
        ...Object.values(progress).flatMap((run) =>
            run.answers.filter(isAnswered).map(({ answeredAt }) => answeredAt ?? run.updatedAt),
        ),
        ...Object.values(answers).flatMap(answerTimes),
    ];
}

/** Starts of the days with at least one answer. */
export function studyDays(data: PersistedData): Set<number> {
    return new Set(studyTimes(data).map((time) => startOfDay(time)));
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
