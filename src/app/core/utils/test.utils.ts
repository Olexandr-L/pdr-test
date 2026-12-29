import { AnswerRecord, QuestionRef, TestData, TestMode, UserAnswer } from '../interfaces/questions.interfaces';

export const EXAM_SIZE = 20;
export const EXAM_MINUTES = 20;
export const EXAM_MAX_MISTAKES = 2;

export const TEST_MODE_LABELS: Record<TestMode, string> = {
    exam: 'Іспит',
    categoryExam: 'Іспит по темі',
    learning: 'Навчання',
    mistakes: 'Помилки',
};

export function isExamMode(mode: TestMode): boolean {
    return mode === 'exam' || mode === 'categoryExam';
}

/** Old records have no mode: up to 20 questions is treated as an exam, more as practice. */
export function getTestMode(test: TestData): TestMode {
    return test.mode ?? (test.questions.length <= EXAM_SIZE ? 'exam' : 'learning');
}

export function isAnswered(answer: UserAnswer | null | undefined): boolean {
    return answer?.answerIndex !== undefined && answer?.answerIndex !== null;
}

export function countMistakes(answers: UserAnswer[]): number {
    return answers.filter((a) => isAnswered(a) && !a.isCorrect).length;
}

export interface TestSummary {
    mode: TestMode;
    correct: number;
    mistakes: number;
    skipped: number;
    /** null for modes without a pass/fail outcome. */
    passed: boolean | null;
}

export function summarizeTest(test: TestData): TestSummary {
    const mode = getTestMode(test);
    const correct = test.answers.filter((a) => isAnswered(a) && a.isCorrect).length;
    const mistakes = countMistakes(test.answers);
    const skipped = test.questions.length - correct - mistakes;

    return {
        mode,
        correct,
        mistakes,
        skipped,
        // Skipped questions in an exam count as mistakes.
        passed: isExamMode(mode) ? mistakes + skipped <= EXAM_MAX_MISTAKES : null,
    };
}

const refKey = (categoryId: number, questionId: number) => `${categoryId}:${questionId}`;

/**
 * A question is a mistake if the latest answer to it (in any mode) was wrong; skipped questions
 * do not count. Answers come from the finished runs and from `log`, the answers recorded as they
 * are given, so a wrong answer counts before its run is finished.
 *
 * "Latest" is by the time of the answer; answers saved before it was recorded fall back to the
 * time the run was finished (its id).
 */
export function getMistakeRefs(tests: TestData[], log: AnswerRecord[] = []): QuestionRef[] {
    const lastResult = new Map<string, { ref: QuestionRef; isCorrect: boolean; at: number }>();

    const add = (categoryId: number, questionId: number, isCorrect: boolean, at: number) => {
        const key = refKey(categoryId, questionId);
        const current = lastResult.get(key);
        // On a tie the later source wins: the log, then the newer run.
        if (!current || current.at <= at) {
            lastResult.set(key, { ref: { categoryId, questionId }, isCorrect, at });
        }
    };

    [...tests]
        .sort((a, b) => a.id - b.id)
        .forEach((test) => {
            test.answers.forEach((answer) => {
                if (isAnswered(answer)) {
                    add(answer.categoryId, answer.questionId, answer.isCorrect, answer.answeredAt ?? test.id);
                }
            });
        });

    log.forEach(({ categoryId, questionId, isCorrect, answeredAt }) => add(categoryId, questionId, isCorrect, answeredAt));

    return [...lastResult.values()].filter(({ isCorrect }) => !isCorrect).map(({ ref }) => ref);
}

export function shuffle<T>(items: T[]): T[] {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}
