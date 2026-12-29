import type { AnswerRecord, TestData, TestProgress } from '../interfaces/questions.interfaces';
import type { PersistedData } from '../persistence/persisted-data';
import { mergeCloudIntoLocal, pendingPushes, type ProgressTombstone } from './cloud-merge';

const local = (data: Partial<PersistedData> = {}): PersistedData => ({ tests: [], progress: {}, answers: {}, ...data });
const run = (id: number, categoryId = 1): TestData => ({ id, mode: 'learning', categoryId, questions: [], answers: [] });
const progress = (updatedAt: number, categoryId = 1): TestProgress => ({
    categoryId,
    questionIds: [1],
    answers: [],
    currentQuestionIndex: 0,
    updatedAt,
});
const tombstone = (updatedAt: number): ProgressTombstone => ({ categoryId: 1, deleted: true, updatedAt });
const answer = (answeredAt: number, isCorrect = true): AnswerRecord => ({ categoryId: 1, questionId: 1, isCorrect, answeredAt });

describe('mergeCloudIntoLocal', () => {
    it('returns null when the cloud adds nothing', () => {
        expect(mergeCloudIntoLocal(local({ tests: [run(1)] }), [run(1)], {})).toBeNull();
    });

    it('adds results in the order of time and keeps the local ones', () => {
        const merged = mergeCloudIntoLocal(local({ tests: [run(2)] }), [run(3), run(1)], {});
        expect(merged?.tests.map(({ id }) => id)).toEqual([1, 2, 3]);
    });

    it('takes the newer topic run', () => {
        expect(mergeCloudIntoLocal(local({ progress: { 1: progress(5) } }), [], { 1: progress(9) })?.progress[1].updatedAt).toBe(9);
        expect(mergeCloudIntoLocal(local({ progress: { 1: progress(9) } }), [], { 1: progress(5) })).toBeNull();
    });

    it('removes a run finished on another device, but not one started after that', () => {
        expect(mergeCloudIntoLocal(local({ progress: { 1: progress(5) } }), [], { 1: tombstone(6) })?.progress).toEqual({});
        expect(mergeCloudIntoLocal(local({ progress: { 1: progress(7) } }), [], { 1: tombstone(6) })).toBeNull();
    });

    it('does not bring back a run that was finished offline', () => {
        expect(mergeCloudIntoLocal(local({ tests: [run(10)] }), [], { 1: progress(8) })).toBeNull();
    });

    it('takes the newer answer', () => {
        const mine = local({ answers: { '1:1': answer(5) } });
        expect(mergeCloudIntoLocal(mine, [], {}, { '1:1': answer(6, false) })?.answers['1:1'].isCorrect).toBe(false);
        expect(mergeCloudIntoLocal(mine, [], {}, { '1:1': answer(4, false) })).toBeNull();
    });
});

describe('pendingPushes', () => {
    it('sends only what the cloud does not have', () => {
        const data = local({ tests: [run(1), run(2)], progress: { 2: progress(5, 2) }, answers: { '1:1': answer(5) } });
        const pushes = pendingPushes(data, new Set([1]), { 2: progress(5, 2) }, [], { '1:1': answer(4) });
        expect(pushes.tests.map(({ id }) => id)).toEqual([2]);
        expect(pushes.progress).toEqual([]);
        expect(pushes.answers).toEqual([answer(5)]);
    });

    it('marks a finished topic as removed', () => {
        const pushes = pendingPushes(local({ tests: [run(10)] }), new Set([10]), { 1: progress(8) }, [], {}, 20);
        expect(pushes.progress).toEqual([tombstone(20)]);
    });

    it('sends the new run of a topic that was started over', () => {
        const data = local({ tests: [run(10)], progress: { 1: progress(15) } });
        expect(pendingPushes(data, new Set([10]), { 1: progress(8) }, [1], {}, 20).progress).toEqual([progress(15)]);
    });
});
