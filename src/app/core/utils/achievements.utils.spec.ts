import type { AnswerRecord, TestData, TestMode, UserAnswer } from '../interfaces/questions.interfaces';
import type { AnswerMap, PersistedData } from '../persistence/persisted-data';
import { type AchievementId, earnedSince, getAchievements, nextAchievement } from './achievements.utils';

const at = (day: number, hour = 12) => new Date(2026, 4, day, hour).getTime();
const data = (part: Partial<PersistedData>): PersistedData => ({ tests: [], progress: {}, answers: {}, ...part });

/** A run of `size` questions, the first `wrong` of them answered wrongly, all a second before the end. */
const run = (id: number, mode: TestMode = 'exam', wrong = 0, size = 20): TestData => ({
    id,
    mode,
    questions: Array.from({ length: size }, () => ({})) as TestData['questions'],
    answers: Array.from({ length: size }, (_, index) => ({
        questionId: index + 1,
        categoryId: 1,
        answerIndex: 1,
        isCorrect: index >= wrong,
        answeredAt: id - 1000,
    })) as UserAnswer[],
});
const log = (count: number, answeredAt: (index: number) => number): AnswerMap =>
    Object.fromEntries(
        Array.from({ length: count }, (_, index) => [
            `1:${index}`,
            { categoryId: 1, questionId: index, isCorrect: true, answeredAt: answeredAt(index) } as AnswerRecord,
        ]),
    );
const find = (stored: PersistedData, id: AchievementId) =>
    getAchievements(stored).find((item) => item.id === id)!;

describe('getAchievements', () => {
    it('has nothing earned without answers', () => {
        expect(getAchievements(data({})).every(({ earnedAt, value }) => earnedAt === null && value === 0)).toBe(true);
    });

    it('is given for the first passed exam, not for a failed or a topic one', () => {
        const tests = [run(at(1), 'exam', 3), run(at(2), 'categoryExam'), run(at(3), 'exam', 2), run(at(4))];
        expect(find(data({ tests }), 'exam').earnedAt).toBe(at(3));
        expect(find(data({ tests }), 'exam-perfect').earnedAt).toBe(at(4));
    });

    it('is not lost when results from another device turn up between the others', () => {
        const mine = [run(at(1)), run(at(3)), run(at(5))];
        const before = getAchievements(data({ tests: mine }));
        const after = getAchievements(data({ tests: [...mine, run(at(2), 'exam', 3), run(at(4), 'exam', 3)] }));
        const earned = (list: typeof before) => list.filter(({ earnedAt }) => earnedAt !== null).map(({ id }) => id);
        expect(earned(before)).toContain('exam-3');
        expect(earned(after)).toEqual(expect.arrayContaining(earned(before)));
    });

    it('is given for the days in a row at the first answer of the last of them', () => {
        const days = [1, 2, 4, 5, 6];
        const answers = log(10, (index) => at(days[index % 5], index < 5 ? 9 : 20));
        expect(find(data({ answers }), 'days-3').earnedAt).toBe(at(6, 9));
        expect(find(data({ answers }), 'days-7')).toMatchObject({ earnedAt: null, value: 3 });
    });

    it('counts different questions, up to all of them', () => {
        const answers = log(100, (index) => at(1) + index);
        expect(find(data({ answers }), 'seen-100').earnedAt).toBe(at(1) + 99);
        expect(find(data({ answers }), 'seen-500')).toMatchObject({ earnedAt: null, value: 100 });
        expect(find(data({ answers: log(1761, () => at(1)) }), 'seen-all').earnedAt).toBeNull();
        expect(find(data({ answers: log(1762, () => at(1)) }), 'seen-all').earnedAt).toBe(at(1));
    });

    it('does not count a topic or a set of mistakes that is too short', () => {
        const tests = [run(at(1), 'categoryExam', 0, 1), run(at(2), 'mistakes', 0, 9), run(at(3), 'categoryExam', 1)];
        expect(find(data({ tests }), 'topic-perfect').earnedAt).toBeNull();
        expect(find(data({ tests }), 'mistakes').earnedAt).toBeNull();
        expect(find(data({ tests: [run(at(4), 'mistakes', 0, 10)] }), 'mistakes').earnedAt).toBe(at(4));
    });
});

describe('earnedSince', () => {
    const ids = (stored: PersistedData, index: number) =>
        earnedSince(getAchievements(stored), stored.tests[index], stored.tests).map(({ id }) => id);

    it('tells about each achievement once, with the first result after it', () => {
        const stored = data({ tests: [run(at(1)), run(at(2)), run(at(3)), run(at(4))] });
        expect([0, 1, 2, 3].map((index) => ids(stored, index))).toEqual([['exam', 'exam-perfect'], [], ['exam-3', 'days-3'], []]);
    });

    it('does not miss what was earned before midnight or in a run left unfinished', () => {
        // 100 answers late in the evening, the only result is after midnight and has none of them.
        const answers = log(100, (index) => at(1, 23) + index);
        expect(ids(data({ answers, tests: [run(at(2, 0) + 300_000, 'learning', 1, 5)] }), 0)).toEqual(['seen-100']);
    });
});

describe('nextAchievement', () => {
    it('is the closest one, null when everything is earned', () => {
        const answers = log(80, () => at(1));
        const all = getAchievements(data({ answers }));
        expect(nextAchievement(all)?.id).toBe('seen-100');
        expect(nextAchievement(all.map((item) => ({ ...item, earnedAt: 1 })))).toBeNull();
    });
});
