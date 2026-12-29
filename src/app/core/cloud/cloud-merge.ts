import type { AnswerRecord, TestData, TestProgress } from '../interfaces/questions.interfaces';
import { answerKey, type AnswerMap, type PersistedData, type ProgressMap } from '../persistence/persisted-data';

/** A finished (or removed) topic run: kept in the cloud so other devices drop their copy too. */
export interface ProgressTombstone {
    categoryId: number;
    deleted: true;
    updatedAt: number;
}

export type CloudProgress = TestProgress | ProgressTombstone;

export const isTombstone = (progress: CloudProgress): progress is ProgressTombstone =>
    (progress as ProgressTombstone).deleted === true;

/**
 * What the cloud adds to the local data. Never removes results: the history is append-only.
 * Topic progress: the newer record wins (by updatedAt); a newer tombstone removes the local run.
 * Answer log: the newer answer to a question wins (by answeredAt).
 * Returns null when nothing changes.
 */
export function mergeCloudIntoLocal(
    local: PersistedData,
    cloudTests: Iterable<TestData>,
    cloudProgress: Record<number, CloudProgress>,
    cloudAnswers: AnswerMap = {},
): PersistedData | null {
    const ids = new Set(local.tests.map((test) => test.id));
    const added = [...cloudTests].filter((test) => !ids.has(test.id));
    const tests = added.length ? [...local.tests, ...added].sort((a, b) => a.id - b.id) : local.tests;

    let progressChanged = false;
    const progress: ProgressMap = { ...local.progress };

    for (const remote of Object.values(cloudProgress)) {
        const mine = progress[remote.categoryId];
        if (isTombstone(remote)) {
            if (mine && mine.updatedAt <= remote.updatedAt) {
                delete progress[remote.categoryId];
                progressChanged = true;
            }
        } else if (!mine || mine.updatedAt < remote.updatedAt) {
            progress[remote.categoryId] = remote;
            progressChanged = true;
        }
    }

    let answersChanged = false;
    const answers: AnswerMap = { ...local.answers };

    for (const remote of Object.values(cloudAnswers)) {
        const key = answerKey(remote.categoryId, remote.questionId);
        if (!answers[key] || answers[key].answeredAt < remote.answeredAt) {
            answers[key] = remote;
            answersChanged = true;
        }
    }

    if (!added.length && !progressChanged && !answersChanged) {
        return null;
    }
    return {
        tests,
        progress: progressChanged ? progress : local.progress,
        answers: answersChanged ? answers : local.answers,
    };
}

export interface CloudPushes {
    tests: TestData[];
    progress: CloudProgress[];
    answers: AnswerRecord[];
}

/**
 * What the cloud is missing: results it does not have, topic runs and answers newer than its
 * copy, and tombstones for runs removed locally (`removedTopics`) that are still active in the cloud.
 */
export function pendingPushes(
    local: PersistedData,
    cloudTestIds: ReadonlySet<number>,
    cloudProgress: Record<number, CloudProgress>,
    removedTopics: Iterable<number>,
    cloudAnswers: AnswerMap = {},
    now = Date.now(),
): CloudPushes {
    const tests = local.tests.filter((test) => !cloudTestIds.has(test.id));

    const progress: CloudProgress[] = Object.values(local.progress).filter((mine) => {
        const remote = cloudProgress[mine.categoryId];
        return !remote || remote.updatedAt < mine.updatedAt;
    });

    for (const categoryId of removedTopics) {
        const remote = cloudProgress[categoryId];
        if (remote && !isTombstone(remote) && !(categoryId in local.progress)) {
            progress.push({ categoryId, deleted: true, updatedAt: Math.max(now, remote.updatedAt + 1) });
        }
    }

    const answers = Object.entries(local.answers)
        .filter(([key, mine]) => !cloudAnswers[key] || cloudAnswers[key].answeredAt < mine.answeredAt)
        .map(([, mine]) => mine);

    return { tests, progress, answers };
}
