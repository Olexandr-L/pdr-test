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
        // An older one only tells how the first try went.
        expect(mergeCloudIntoLocal(mine, [], {}, { '1:1': answer(4, false) })?.answers['1:1']).toEqual({
            ...answer(5),
            firstAt: 4,
            firstCorrect: false,
        });
        expect(mergeCloudIntoLocal(mine, [], {}, { '1:1': answer(5) })).toBeNull();
    });
});

describe('history of an answer', () => {
    const day = (date: number) => new Date(2026, 4, date, 12).getTime();

    it('keeps the days of both devices, whichever answer is newer', () => {
        const cloudIsNewer = mergeCloudIntoLocal(local({ answers: { '1:1': answer(day(1)) } }), [], {}, { '1:1': answer(day(2)) });
        const cloudIsOlder = mergeCloudIntoLocal(local({ answers: { '1:1': answer(day(2)) } }), [], {}, { '1:1': answer(day(1)) });
        expect(cloudIsNewer?.answers['1:1']).toEqual({ ...answer(day(2)), earlierAt: [day(1)], firstAt: day(1), firstCorrect: true });
        expect(cloudIsOlder?.answers).toEqual(cloudIsNewer?.answers);
    });

    it('keeps the first try, right or wrong', () => {
        const merged = mergeCloudIntoLocal(local({ answers: { '1:1': answer(day(1), false) } }), [], {}, { '1:1': answer(day(2)) });
        expect(merged?.answers['1:1']).toMatchObject({ isCorrect: true, firstAt: day(1), firstCorrect: false });
    });

    it('sends what was added once, then both sides are quiet', () => {
        const merged = local({
            answers: { '1:1': { ...answer(day(2)), earlierAt: [day(1)], firstAt: day(1), firstCorrect: false } },
        });
        const pushed = pendingPushes(merged, new Set(), {}, [], { '1:1': answer(day(2)) }).answers;
        expect(pushed).toEqual([merged.answers['1:1']]);

        expect(pendingPushes(merged, new Set(), {}, [], { '1:1': pushed[0] }).answers).toEqual([]);
        expect(mergeCloudIntoLocal(merged, [], {}, { '1:1': pushed[0] })).toBeNull();
    });
});

describe('"Я вгадала"', () => {
    const marked = (guessed: boolean, guessedAt: number, answeredAt = 5) => ({ ...answer(answeredAt), guessed, guessedAt });
    const merge = (mine: AnswerRecord, remote: AnswerRecord) =>
        mergeCloudIntoLocal(local({ answers: { '1:1': mine } }), [], {}, { '1:1': remote })?.answers['1:1'];
    const pushed = (mine: AnswerRecord, remote: AnswerRecord) =>
        pendingPushes(local({ answers: { '1:1': mine } }), new Set(), {}, [], { '1:1': remote }).answers;

    it('goes to the other device, and so does taking it back', () => {
        expect(merge(answer(5), marked(true, 6))).toEqual(marked(true, 6));
        expect(merge(marked(true, 6), marked(false, 7))).toEqual(marked(false, 7));
        expect(pushed(marked(true, 6), answer(5))).toEqual([marked(true, 6)]);
        expect(pushed(marked(false, 7), marked(true, 6))).toEqual([marked(false, 7)]);
    });

    it('is not undone by an older copy from the cloud, and both sides are quiet when equal', () => {
        expect(merge(marked(true, 6), answer(5))).toBeUndefined();
        expect(merge(marked(true, 6), marked(true, 6))).toBeUndefined();
        expect(pushed(marked(true, 6), marked(true, 6))).toEqual([]);
        expect(pushed(marked(true, 6), marked(false, 7))).toEqual([]);
    });

    it('does not pass to a later answer', () => {
        expect(merge(marked(true, 6), answer(9))?.guessed).toBeUndefined();
        expect(merge(answer(9), marked(true, 6))?.guessed).toBeUndefined();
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
