import type { AnswerRecord } from '../interfaces/questions.interfaces';
import { startOfDay } from './review.utils';

/** Every time a record knows its question was answered at (one per day). */
export const answerTimes = ({ answeredAt, earlierAt = [] }: AnswerRecord) => [...earlierAt, answeredAt];

/** The first answer a record knows about; without a separate one it is the answer itself. */
export const firstTry = ({ firstAt, firstCorrect, answeredAt, isCorrect }: AnswerRecord) =>
    firstAt !== undefined && firstCorrect !== undefined
        ? { at: firstAt, isCorrect: firstCorrect }
        : { at: answeredAt, isCorrect };

/** The answer given at `at` is the one in the record, and it was a lucky guess. */
export const isGuess = (record: AnswerRecord | undefined, at: number): boolean =>
    record?.guessed === true && record.answeredAt === at;

/** Combines two copies of a record (this device and the cloud); returns `record` when `other` adds nothing. */
export function mergeRecords(record: AnswerRecord, other: AnswerRecord | undefined): AnswerRecord {
    const merged = keepHistory(record, other);
    // The mark belongs to one answer: it says nothing about a later one.
    return other?.guessedAt !== undefined &&
        other.answeredAt === record.answeredAt &&
        other.guessedAt > (record.guessedAt ?? 0)
        ? { ...merged, guessed: other.guessed, guessedAt: other.guessedAt }
        : merged;
}

/**
 * `record` with what `other`, a record of the same question, knows about earlier answers. The log
 * keeps one answer per question, so without this a new answer would erase:
 * - the days of the earlier ones from the streak;
 * - the first try, which tells how well new questions are answered (see getReadiness).
 *
 * Returns the same object when there is nothing to add.
 */
export function keepHistory(record: AnswerRecord, other: AnswerRecord | undefined): AnswerRecord {
    if (!other) {
        return record;
    }
    const known = new Set(answerTimes(record).map((time) => startOfDay(time)));
    const added: number[] = [];
    for (const time of answerTimes(other)) {
        const day = startOfDay(time);
        if (!known.has(day)) {
            known.add(day);
            added.push(time);
        }
    }
    const first = firstTry(other);
    const isEarlier = first.at < firstTry(record).at;

    if (!added.length && !isEarlier) {
        return record;
    }
    return {
        ...record,
        ...(added.length && { earlierAt: [...(record.earlierAt ?? []), ...added].sort((a, b) => a - b) }),
        ...(isEarlier && { firstAt: first.at, firstCorrect: first.isCorrect }),
    };
}
