import type { TestData } from '../interfaces/questions.interfaces';
import { DAILY_WORDS, dailyWords } from './daily-words';
import { resultWords } from './result-words';

describe('dailyWords', () => {
    it('changes at midnight, not during the day, and goes through the whole list', () => {
        const at = (day: number, hour: number) => new Date(2026, 2, day, hour).getTime();
        expect(dailyWords(at(10, 0))).toBe(dailyWords(at(10, 23)));
        // Includes the day when the clocks change.
        const all = Array.from({ length: DAILY_WORDS.length }, (_, index) => dailyWords(at(20 + index, 12)));
        expect(new Set(all).size).toBe(DAILY_WORDS.length);
    });
});

describe('resultWords', () => {
    it('has words for every outcome', () => {
        const result = (mode: TestData['mode'], ...correct: boolean[]) =>
            ({
                id: 3,
                mode,
                questions: Array.from({ length: 20 }, () => ({})),
                answers: Array.from({ length: 20 }, (_, i) => ({ answerIndex: 1, isCorrect: correct[i] ?? true })),
            }) as unknown as TestData;
        const words = [
            resultWords(result('exam')),
            resultWords(result('exam', false)),
            resultWords(result('exam', false, false, false)),
            resultWords(result('learning', false)),
        ];
        expect(words.every(Boolean)).toBe(true);
        expect(new Set(words).size).toBe(4);
    });
});
