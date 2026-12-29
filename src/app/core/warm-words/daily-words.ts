import { startOfDay } from '../utils/review.utils';

/*
 * Warm words for Марінуська. They are all in this folder, so it is easy to add your own: a list may
 * have any length, but not be empty. Separate files: the start of the app loads only the daily ones.
 */

/** On the home page, a new one every day. */
export const DAILY_WORDS: readonly string[] = [
    'Маленький крок сьогодні теж наближає до прав 💛',
    'Ти вчишся швидше, ніж тобі здається.',
    'Навіть пʼять питань сьогодні вже перемога.',
    'Дорога любить уважних. Тобто таких, як ти.',
    'Не поспішай: спокій за кермом починається тут.',
    'Помилка тут не коштує нічого, а вчить багато.',
    'Марінусько, у тебе все вийде 🌷',
    'Зроби собі чаю, а тоді кілька питань ☕',
    'Уяви: вікно відчинене, грає музика, а за кермом ти.',
    'Втомилась? Перепочинь. Знання нікуди не подінуться.',
    'Кожна відповідь сьогодні додає впевненості на іспиті.',
    'Світ чекає на ще одну чудову водійку 🚗',
    'Красотуська за кермом: скоро на всіх дорогах.',
    'Ти вже знаєш більше, ніж учора.',
];

const DAY_MS = 86_400_000;

/** The same all day, another one tomorrow. */
export function dailyWords(now: number): string {
    const date = new Date(startOfDay(now));
    // The number of the calendar day, whatever the time zone and the clock changes are.
    const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
    return DAILY_WORDS[day % DAILY_WORDS.length];
}
