import type { AnswerRecord, TestData, TestProgress } from '../interfaces/questions.interfaces';
import { answerKey, type AnswerMap, type PersistedData, type ProgressMap } from '../persistence/persisted-data';
import { mergeRecords } from '../utils/answer-history.utils';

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
 * When each topic was last finished. A run that was finished offline is still active in the cloud:
 * the history tells that it is over, even after the app was closed.
 */
function finishedTopics(tests: TestData[]): Map<number, number> {
    const finished = new Map<number, number>();
    for (const test of tests) {
        if (test.mode === 'learning' && test.categoryId !== undefined) {
            finished.set(test.categoryId, Math.max(test.id, finished.get(test.categoryId) ?? 0));
        }
    }
    return finished;
}

/**
 * What the cloud adds to the local data. Never removes results: the history is append-only.
 * Topic progress: the newer record wins (by updatedAt); a newer tombstone removes the local run,
 * and a run that was finished later is not brought back.
 * Answer log: the newer answer to a question wins (by answeredAt), with its repetition schedule;
 * the days of both and the first try are kept, and so is the later "Я вгадала" mark of the same answer.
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

    const finished = finishedTopics(tests);
    let progressChanged = false;
    const progress: ProgressMap = { ...local.progress };

    for (const remote of Object.values(cloudProgress)) {
        const mine = progress[remote.categoryId];
        if (isTombstone(remote)) {
            if (mine && mine.updatedAt <= remote.updatedAt) {
                delete progress[remote.categoryId];
                progressChanged = true;
            }
        } else if ((finished.get(remote.categoryId) ?? 0) >= remote.updatedAt) {
            continue;
        } else if (!mine || mine.updatedAt < remote.updatedAt) {
            progress[remote.categoryId] = remote;
            progressChanged = true;
        }
    }

    let answersChanged = false;
    const answers: AnswerMap = { ...local.answers };

    for (const remote of Object.values(cloudAnswers)) {
        const key = answerKey(remote.categoryId, remote.questionId);
        const mine = answers[key];
        // The same answer without the schedule: it was saved by an earlier version of the app.
        const completes = mine?.answeredAt === remote.answeredAt && mine.reviewAt === undefined && remote.reviewAt !== undefined;
        const takeRemote = !mine || mine.answeredAt < remote.answeredAt || completes;
        const merged = takeRemote ? mergeRecords(remote, mine) : mergeRecords(mine, remote);
        if (merged !== mine) {
            answers[key] = merged;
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
 * copy (or with more of their history), and tombstones for runs removed locally
 * (`removedTopics`) or finished that are still active in the cloud.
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

    const finished = [...finishedTopics(local.tests)]
        .filter(([categoryId, at]) => at >= (cloudProgress[categoryId]?.updatedAt ?? Infinity))
        .map(([categoryId]) => categoryId);

    for (const categoryId of new Set([...removedTopics, ...finished])) {
        const remote = cloudProgress[categoryId];
        if (remote && !isTombstone(remote) && !(categoryId in local.progress)) {
            progress.push({ categoryId, deleted: true, updatedAt: Math.max(now, remote.updatedAt + 1) });
        }
    }

    const answers = Object.entries(local.answers)
        .filter(([key, mine]) => {
            const remote = cloudAnswers[key];
            return (
                !remote ||
                remote.answeredAt < mine.answeredAt ||
                // The same answer, but this device knows more: about the earlier ones, or that it was a guess.
                (remote.answeredAt === mine.answeredAt && mergeRecords(remote, mine) !== remote)
            );
        })
        .map(([, mine]) => mine);

    return { tests, progress, answers };
}
