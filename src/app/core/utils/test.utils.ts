import { AnswerRecord, QuestionRef, QuestionWithCategory, TestData, TestMode, UserAnswer } from '../interfaces/questions.interfaces';

export const EXAM_SIZE = 20;
export const EXAM_MINUTES = 20;
export const EXAM_MAX_MISTAKES = 2;

/** A topic exam may have fewer questions: the limit shrinks with it (2 of 20, 1 of 10, none for a single question). */
export function maxMistakes(questionsCount: number): number {
    return Math.min(EXAM_MAX_MISTAKES, Math.round((questionsCount * EXAM_MAX_MISTAKES) / EXAM_SIZE));
}

/**
 * How many questions of each block the real category B exam has (by the MVS service centre, hsc.gov.ua).
 * It gives only the names of the blocks; which topics belong to them is our reading.
 */
export const EXAM_BLOCKS: readonly { name: string; size: number; includes: (categoryId: number) => boolean }[] = [
    // Traffic rules
    { name: 'Правила дорожнього руху', size: 10, includes: (id) => id >= 1 && id <= 34 },
    // Road safety basics, with law, ethics and the European accident statement
    { name: 'Безпека, право й етика', size: 4, includes: (id) => [35, 36, 38, 39].includes(id) },
    // Vehicle design and operation: the category B topics
    { name: 'Будова й експлуатація авто', size: 4, includes: (id) => id >= 44 && id <= 47 },
    // First aid
    { name: 'Домедична допомога', size: 2, includes: (id) => id === 37 },
];

export const TEST_MODE_LABELS: Record<TestMode, string> = {
    exam: 'Іспит',
    categoryExam: 'Іспит по темі',
    learning: 'Навчання',
    mistakes: 'Помилки',
    daily: 'Повторення на сьогодні',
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

/** How a question looks in the progress lines; "empty" is not answered. */
export type AnswerMark = 'correct' | 'wrong' | 'empty';

export function answerMark(answer: UserAnswer | null | undefined): AnswerMark {
    if (!answer || !isAnswered(answer)) {
        return 'empty';
    }
    return answer.isCorrect ? 'correct' : 'wrong';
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
        // As in the real exam: every question must be answered.
        passed: isExamMode(mode) ? skipped === 0 && mistakes <= maxMistakes(test.questions.length) : null,
    };
}

const refKey = (categoryId: number, questionId: number) => `${categoryId}:${questionId}`;

export interface LatestResult {
    ref: QuestionRef;
    isCorrect: boolean;
    at: number;
}

/**
 * The latest answer to each question (in any mode); skipped questions do not count. Answers come
 * from the finished runs and from `log`, the answers recorded as they are given, so an answer
 * counts before its run is finished.
 *
 * "Latest" is by the time of the answer; answers saved before it was recorded fall back to the
 * time the run was finished (its id).
 */
export function latestResults(tests: TestData[], log: AnswerRecord[]): LatestResult[] {
    const lastResult = new Map<string, LatestResult>();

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

    return [...lastResult.values()];
}

/** A question is a mistake if the latest answer to it was wrong. */
export function getMistakeRefs(tests: TestData[], log: AnswerRecord[] = []): QuestionRef[] {
    return latestResults(tests, log).filter(({ isCorrect }) => !isCorrect).map(({ ref }) => ref);
}

export interface TopicStats {
    correct: number;
    mistakes: number;
}

/** Per topic: how many questions were last answered correctly and how many wrongly. */
export function getTopicStats(tests: TestData[], log: AnswerRecord[] = []): Record<number, TopicStats> {
    const stats: Record<number, TopicStats> = {};
    for (const { ref, isCorrect } of latestResults(tests, log)) {
        const topic = (stats[ref.categoryId] ??= { correct: 0, mistakes: 0 });
        topic[isCorrect ? 'correct' : 'mistakes']++;
    }
    return stats;
}

export function shuffle<T>(items: T[]): T[] {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

/**
 * Random questions for an exam, by the quotas of the blocks. If a block is short of questions (its
 * topic did not load), the rest comes from the other ones, so the exam keeps its size.
 */
export function pickExamQuestions(all: QuestionWithCategory[]): QuestionWithCategory[] {
    const pool = shuffle(all);
    const picked = new Set(
        EXAM_BLOCKS.flatMap(({ size, includes }) => pool.filter(({ category }) => includes(category)).slice(0, size)),
    );
    const extra = pool.filter((question) => !picked.has(question)).slice(0, EXAM_SIZE - picked.size);

    return shuffle([...picked, ...extra]);
}
