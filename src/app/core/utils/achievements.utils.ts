import type { TestData } from '../interfaces/questions.interfaces';
import type { PersistedData } from '../persistence/persisted-data';
import { firstTries } from './readiness.utils';
import { startOfDay } from './review.utils';
import { studyTimes } from './streak.utils';
import { getTestMode, isAnswered, summarizeTest } from './test.utils';

export type AchievementIcon = 'trophy' | 'star' | 'flame' | 'book' | 'repeat' | 'calendar' | 'heart';

export type AchievementId =
    | 'exam'
    | 'exam-3'
    | 'exam-perfect'
    | 'exam-10'
    | 'daily'
    | 'days-3'
    | 'days-7'
    | 'days-30'
    | 'topic-perfect'
    | 'mistakes'
    | 'seen-100'
    | 'seen-500'
    | 'seen-1000'
    | 'seen-all';

export interface Achievement {
    id: AchievementId;
    icon: AchievementIcon;
    title: string;
    /** What it is given for. */
    condition: string;
    /** Null until it is earned. */
    earnedAt: number | null;
    /** How much is done, up to `goal`. */
    value: number;
    goal: number;
    /** `value` is the longest series so far, not the current one. */
    inRow?: boolean;
}

type AchievementText = Pick<Achievement, 'id' | 'icon' | 'title' | 'condition'>;

/** A topic or a set of mistakes must be at least this long to count: some topics have one question. */
const MIN_QUESTIONS = 10;
/** Fixed, not the current size of the bank: with new questions the achievement would be taken away. */
const ALL_QUESTIONS = 1762;

/** `times`: when each of the things counted was done, oldest first. */
function byCount(text: AchievementText, times: number[], goal = 1): Achievement {
    return { ...text, earnedAt: times[goal - 1] ?? null, value: Math.min(times.length, goal), goal };
}

/** `steps`: oldest first; `length` is that of the series the step belongs to, up to it. */
function byRow(text: AchievementText, steps: { at: number; length: number }[], goal: number): Achievement {
    return {
        ...text,
        earnedAt: steps.find(({ length }) => length >= goal)?.at ?? null,
        value: Math.min(goal, steps.reduce((best, { length }) => Math.max(best, length), 0)),
        goal,
        inRow: true,
    };
}

/** Days with answers: when each began to count, and how many days in a row it makes. */
function daySteps(data: PersistedData): { at: number; length: number }[] {
    const firstAt = new Map<number, number>();
    for (const time of studyTimes(data)) {
        const day = startOfDay(time);
        firstAt.set(day, Math.min(time, firstAt.get(day) ?? Infinity));
    }
    const lengths = new Map<number, number>();
    return [...firstAt]
        .sort(([a], [b]) => a - b)
        .map(([day, at]) => {
            const length = (lengths.get(startOfDay(day, -1)) ?? 0) + 1;
            lengths.set(day, length);
            return { at, length };
        });
}

/**
 * Everything is counted from the data itself, so there is nothing more to save or sync. An
 * achievement must never be lost: use only what other devices can add to, but not take from
 * (passed exams, days, first tries). "Three exams in a row" is not like that: a failed exam from
 * another device may turn up between them.
 */
export function getAchievements(data: PersistedData): Achievement[] {
    const tests = [...data.tests].sort((a, b) => a.id - b.id);
    const timesOf = (matches: (test: TestData) => boolean) => tests.filter(matches).map(({ id }) => id);
    const isPerfect = (test: TestData) => {
        const { mistakes, skipped } = summarizeTest(test);
        return !mistakes && !skipped;
    };

    const exams = tests.filter((test) => getTestMode(test) === 'exam');
    const passed = exams.filter((test) => summarizeTest(test).passed);

    const days = daySteps(data);
    const seen = firstTries(data).map(({ at }) => at);

    return [
        byCount(
            {
                id: 'exam',
                icon: 'trophy',
                title: 'Перший іспит складено',
                condition: 'Склади іспит',
            },
            passed.map(({ id }) => id),
        ),
        byCount(
            {
                id: 'exam-3',
                icon: 'trophy',
                title: 'Три складених',
                condition: 'Склади три іспити',
            },
            passed.map(({ id }) => id),
            3,
        ),
        byCount(
            {
                id: 'exam-perfect',
                icon: 'star',
                title: 'Без жодної помилки',
                condition: 'Склади іспит на 20 з 20',
            },
            exams.filter(isPerfect).map(({ id }) => id),
        ),
        byCount(
            {
                id: 'exam-10',
                icon: 'trophy',
                title: 'Десять складених',
                condition: 'Склади десять іспитів',
            },
            passed.map(({ id }) => id),
            10,
        ),
        byCount(
            {
                id: 'daily',
                icon: 'calendar',
                title: 'Перша добірка',
                condition: 'Пройди «Повторення на сьогодні»',
            },
            timesOf((test) => getTestMode(test) === 'daily'),
        ),
        byRow(
            {
                id: 'days-3',
                icon: 'flame',
                title: 'Три дні поспіль',
                condition: 'Відповідай на питання три дні поспіль',
            },
            days,
            3,
        ),
        byRow(
            {
                id: 'days-7',
                icon: 'flame',
                title: 'Тиждень поспіль',
                condition: 'Відповідай на питання сім днів поспіль',
            },
            days,
            7,
        ),
        byRow(
            {
                id: 'days-30',
                icon: 'flame',
                title: 'Місяць поспіль',
                condition: 'Відповідай на питання тридцять днів поспіль',
            },
            days,
            30,
        ),
        byCount(
            {
                id: 'topic-perfect',
                icon: 'book',
                title: 'Тема без помилок',
                condition: `Склади іспит по темі без помилок (від ${MIN_QUESTIONS} питань)`,
            },
            timesOf(
                (test) =>
                    getTestMode(test) === 'categoryExam' && test.questions.length >= MIN_QUESTIONS && isPerfect(test),
            ),
        ),
        byCount(
            {
                id: 'mistakes',
                icon: 'repeat',
                title: 'Роботу над помилками зроблено',
                condition: `У «Роботі над помилками» дай ${MIN_QUESTIONS} або більше відповідей, і всі правильні`,
            },
            timesOf(
                (test) =>
                    getTestMode(test) === 'mistakes' &&
                    test.answers.filter(isAnswered).length >= MIN_QUESTIONS &&
                    isPerfect(test),
            ),
        ),
        ...([
            [100, 'Перша сотня'],
            [500, 'Пʼятсот питань'],
            [1000, 'Тисяча питань'],
        ] as const).map(([goal, title]) =>
            byCount(
                { id: `seen-${goal}` as const, icon: 'star', title, condition: `Дай відповідь на ${goal} різних питань` },
                seen,
                goal,
            ),
        ),
        byCount(
            {
                id: 'seen-all',
                icon: 'heart',
                title: 'Усі питання',
                condition: `Дай відповідь на всі ${ALL_QUESTIONS} питання`,
            },
            seen,
            ALL_QUESTIONS,
        ),
    ];
}

/**
 * What to tell about with the result `test`: everything earned since the previous one of `tests`. So each
 * achievement is told about once, even when it was earned in a run that was left unfinished.
 */
export function earnedSince(achievements: Achievement[], test: TestData, tests: TestData[]): Achievement[] {
    const previous = tests.reduce((last, { id }) => (id < test.id ? Math.max(last, id) : last), 0);
    return achievements.filter(({ earnedAt }) => earnedAt !== null && earnedAt > previous && earnedAt <= test.id);
}

/** The one closest to being earned, by the share that is done. */
export function nextAchievement(achievements: Achievement[]): Achievement | null {
    return achievements
        .filter(({ earnedAt }) => earnedAt === null)
        .reduce<Achievement | null>(
            (next, item) => (!next || item.value / item.goal > next.value / next.goal ? item : next),
            null,
        );
}

/** "12 з 20", for a goal of more than one step. */
export function progressText({ value, goal, inRow }: Achievement): string {
    if (goal === 1) {
        return '';
    }
    return inRow ? `Найдовша серія: ${value} з ${goal}` : `${value} з ${goal}`;
}
