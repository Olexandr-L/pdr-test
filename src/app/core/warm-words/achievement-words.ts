import type { AchievementId } from '../utils/achievements.utils';

/*
 * Warm words for Марінуська. They are all in this folder, so it is easy to add your own: a list may
 * have any length, but not be empty. Separate files: the start of the app loads only the daily ones.
 */

/** For the one who earned it. */
export const ACHIEVEMENT_WORDS: Record<AchievementId, string> = {
    exam: 'Марінусько, ти це зробила! Найважчий іспит завжди перший 💛',
    'exam-3': 'Один раз може пощастити, а три це вже знання.',
    'exam-perfect': 'Двадцять із двадцяти. Екзаменатор плакав би від щастя 🌟',
    'exam-10': 'Десять іспитів позаду. Справжній буде просто одинадцятим.',
    daily: 'Гарна звичка починається з одного дня. Він у тебе вже є 🌷',
    'days-3': 'Вогник загорівся, бережи його.',
    'days-7': 'Цілий тиждень щодня. Марінусько-красотусько, оце сила волі!',
    'days-30': 'Тридцять днів без пропусків. Такою наполегливістю можна пишатися все життя.',
    'topic-perfect': 'Ця тема тепер твоя. Яка наступна?',
    mistakes: 'Помилки були, та загули. Саме так і вчаться 💛',
    'seen-100': 'Найважче, початок, уже позаду.',
    'seen-500': 'Ти вже бачиш дорогу очима водійки.',
    'seen-1000': 'Мало хто готується так ретельно, Марінусько.',
    'seen-all': 'Усі до останнього! Тепер на іспиті на тебе чекають самі знайомі 💛',
};
