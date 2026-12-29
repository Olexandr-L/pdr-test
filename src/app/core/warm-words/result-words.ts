import type { TestData } from '../interfaces/questions.interfaces';
import { summarizeTest } from '../utils/test.utils';

/*
 * Warm words for Марінуська. They are all in this folder, so it is easy to add your own: a list may
 * have any length, but not be empty. Separate files: the start of the app loads only the daily ones.
 */

/** On the result page, by the outcome. */
const RESULT_WORDS = {
    perfect: [
        'Марінусько, ти неймовірна 💛',
        'Ідеально. Просто ідеально 🌟',
        'Чистий результат! Час пишатися собою.',
    ],
    passed: [
        'Марінуська-красотуська склала! Так тримати 🌷',
        'Є! Ще один крок до прав.',
        'Чудова робота! Саме так і на справжньому іспиті.',
    ],
    failed: [
        'Нічого страшного: тут для того й тренуються 💛',
        'Краще помилитися тут, ніж на іспиті. Розберемо й спробуємо ще.',
        'Не засмучуйся, Марінусько. Кожна помилка тепер стане знанням.',
    ],
    practice: [
        'Гарна робота! Ці питання вже ближчі.',
        'Ще трохи знань у скарбничку 🌷',
        'Молодчинка, Марінусько! Можна й перепочити.',
    ],
} as const satisfies Record<string, readonly string[]>;

type ResultMood = keyof typeof RESULT_WORDS;

/** The same whenever the result is opened. */
export function resultWords(test: TestData): string {
    const { passed, mistakes, skipped } = summarizeTest(test);
    const mood: ResultMood =
        passed === false ? 'failed' : !mistakes && !skipped ? 'perfect' : passed ? 'passed' : 'practice';
    const words = RESULT_WORDS[mood];
    return words[test.id % words.length];
}
