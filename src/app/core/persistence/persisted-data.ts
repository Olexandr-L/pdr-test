import type { TestData, TestProgress, UserAnswer } from '../interfaces/questions.interfaces';
import { isAnswered, isExamMode, getTestMode } from '../utils/test.utils';

/** Keys under which the storage plugin keeps the persisted states (the state names). */
export const TESTS_KEY = 'tests';
export const PROGRESS_KEY = 'progress';
export const PERSISTED_KEYS = [TESTS_KEY, PROGRESS_KEY] as const;
export type PersistedKey = (typeof PERSISTED_KEYS)[number];

/** Key is the topic id. */
export type ProgressMap = Record<number, TestProgress>;

export interface PersistedData {
    tests: TestData[];
    progress: ProgressMap;
}

/** The serialized values, as they are kept in localStorage; null when there is none. */
export type RawPersistedData = Record<PersistedKey, string | null>;

export interface DataSummary {
    /** All finished runs, every mode. */
    tests: number;
    exams: number;
    /** Topics with an unfinished run. */
    topics: number;
    /** Answers in unfinished runs. */
    answered: number;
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

/** A stored value that exists but cannot be read back. */
export function isCorrupt(raw: string | null): boolean {
    return raw !== null && parseJson(raw) === undefined;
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

export function sanitize(key: string, value: unknown): unknown {
    switch (key) {
        case TESTS_KEY:
            return sanitizeTests(value);
        case PROGRESS_KEY:
            return sanitizeProgress(value);
        default:
            return value;
    }
}

export function parsePersisted(raw: Partial<RawPersistedData>): Partial<PersistedData> {
    const result: Partial<PersistedData> = {};
    const tests = parseJson(raw.tests);
    const progress = parseJson(raw.progress);
    if (tests !== undefined) {
        result.tests = sanitizeTests(tests);
    }
    if (progress !== undefined) {
        result.progress = sanitizeProgress(progress);
    }
    return result;
}

export function summarize(data: Partial<PersistedData>): DataSummary {
    const tests = data.tests ?? [];
    const progress = Object.values(data.progress ?? {});

    return {
        tests: tests.length,
        exams: tests.filter((test) => isExamMode(getTestMode(test))).length,
        topics: progress.length,
        answered: progress.reduce((sum, item) => sum + item.answers.filter(isAnswered).length, 0),
    };
}

export function isEmptySummary(summary: DataSummary): boolean {
    return summary.tests === 0 && summary.topics === 0;
}

/** Cheap fingerprint (FNV-1a) to skip a backup identical to the previous one. */
export function fingerprint(raw: RawPersistedData): string {
    return PERSISTED_KEYS.map((key) => {
        const value = raw[key];
        if (value === null) {
            return '-';
        }
        let hash = 0x811c9dc5;
        for (let i = 0; i < value.length; i++) {
            hash ^= value.charCodeAt(i);
            hash = Math.imul(hash, 0x01000193);
        }
        return `${value.length}.${(hash >>> 0).toString(36)}`;
    }).join(':');
}
