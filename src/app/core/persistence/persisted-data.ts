import type { AnswerRecord, TestData, TestProgress, UserAnswer } from '../interfaces/questions.interfaces';

/** Keys under which the storage plugin keeps the persisted states (the state names). */
export const TESTS_KEY = 'tests';
export const PROGRESS_KEY = 'progress';
export const ANSWERS_KEY = 'answers';

/** Key is the topic id. */
export type ProgressMap = Record<number, TestProgress>;

/** Key: answerKey(categoryId, questionId). */
export type AnswerMap = Record<string, AnswerRecord>;

export const answerKey = (categoryId: number, questionId: number) => `${categoryId}:${questionId}`;

export interface PersistedData {
    tests: TestData[];
    progress: ProgressMap;
    answers: AnswerMap;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Never throws: undefined for anything that is not valid JSON. */
export function parseJson(raw: string | null | undefined): unknown {
    if (raw === null || raw === undefined || raw === 'undefined') {
        return undefined;
    }
    try {
        return JSON.parse(raw);
    } catch {
        return undefined;
    }
}

function sanitizeAnswers(value: unknown): UserAnswer[] | null {
    if (!Array.isArray(value)) {
        return null;
    }
    // A broken entry becomes "not answered" so the array stays aligned with the questions.
    return value.map((answer) => (isObject(answer) ? (answer as unknown as UserAnswer) : ({} as UserAnswer)));
}

/** Keeps every record that can be used and drops the broken ones, so one bad record does not break the app. */
export function sanitizeTests(value: unknown): TestData[] {
    if (!Array.isArray(value)) {
        return [];
    }
    return value.flatMap((test) => {
        if (!isObject(test) || !isNumber(test['id']) || !Array.isArray(test['questions'])) {
            return [];
        }
        const answers = sanitizeAnswers(test['answers']);
        const questions = (test['questions'] as unknown[]).filter(isObject);
        if (!answers || questions.length !== (test['questions'] as unknown[]).length) {
            return [];
        }
        return [{ ...(test as unknown as TestData), answers }];
    });
}

export function sanitizeProgress(value: unknown): ProgressMap {
    if (!isObject(value)) {
        return {};
    }
    const result: ProgressMap = {};

    for (const [key, progress] of Object.entries(value)) {
        if (!isObject(progress) || !Array.isArray(progress['questionIds'])) {
            continue;
        }
        const answers = sanitizeAnswers(progress['answers']);
        const categoryId = isNumber(progress['categoryId']) ? progress['categoryId'] : Number(key);
        if (!answers || !Number.isFinite(categoryId)) {
            continue;
        }
        result[categoryId] = {
            categoryId,
            questionIds: progress['questionIds'] as number[],
            answers,
            currentQuestionIndex: isNumber(progress['currentQuestionIndex']) ? progress['currentQuestionIndex'] : 0,
            updatedAt: isNumber(progress['updatedAt']) ? progress['updatedAt'] : 0,
        };
    }
    return result;
}

/** Keeps the valid records, keyed consistently. */
export function sanitizeAnswerLog(value: unknown): AnswerMap {
    const result: AnswerMap = {};
    const records = Array.isArray(value) ? value : isObject(value) ? Object.values(value) : [];

    for (const record of records) {
        if (
            !isObject(record) ||
            !isNumber(record['categoryId']) ||
            !isNumber(record['questionId']) ||
            !isNumber(record['answeredAt']) ||
            typeof record['isCorrect'] !== 'boolean'
        ) {
            continue;
        }
        const earlierAt = Array.isArray(record['earlierAt']) ? record['earlierAt'].filter(isNumber) : [];
        const answer: AnswerRecord = {
            categoryId: record['categoryId'],
            questionId: record['questionId'],
            isCorrect: record['isCorrect'],
            answeredAt: record['answeredAt'],
            ...(isNumber(record['reviewAt']) && {
                reviewStep: isNumber(record['reviewStep']) ? record['reviewStep'] : 0,
                reviewAt: record['reviewAt'],
            }),
            ...(isNumber(record['dailyAt']) && { dailyAt: record['dailyAt'] }),
            ...(earlierAt.length && { earlierAt }),
            ...(isNumber(record['firstAt']) &&
                typeof record['firstCorrect'] === 'boolean' && {
                    firstAt: record['firstAt'],
                    firstCorrect: record['firstCorrect'],
                }),
            ...(isNumber(record['guessedAt']) &&
                typeof record['guessed'] === 'boolean' && {
                    guessed: record['guessed'],
                    guessedAt: record['guessedAt'],
                }),
        };
        const key = answerKey(answer.categoryId, answer.questionId);
        if (!result[key] || result[key].answeredAt < answer.answeredAt) {
            result[key] = answer;
        }
    }
    return result;
}

export function sanitize(key: string, value: unknown): unknown {
    switch (key) {
        case TESTS_KEY:
            return sanitizeTests(value);
        case PROGRESS_KEY:
            return sanitizeProgress(value);
        case ANSWERS_KEY:
            return sanitizeAnswerLog(value);
        default:
            return value;
    }
}
