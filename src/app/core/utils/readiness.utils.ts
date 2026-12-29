import type { QuestionWithCategory } from '../interfaces/questions.interfaces';
import { answerKey, type PersistedData } from '../persistence/persisted-data';
import { firstTry, isGuess } from './answer-history.utils';
import { EXAM_BLOCKS, EXAM_MAX_MISTAKES, isAnswered, latestResults } from './test.utils';

/** Answers needed in a block before it is judged: as many as three exams have. */
const EXAMS_TO_JUDGE = 3;
/** A question last answered correctly can still be forgotten or misread. */
const KNOWN_CHANCE = 0.97;
/** "Я вгадала": most questions have three options or so. */
const GUESS_CHANCE = 1 / 3;
/** New questions are judged by the latest first tries, so what was not known long ago stops counting. */
const FIRST_TRIES = 50;

export interface BlockReadiness {
    name: string;
    /** Questions of the block in an exam. */
    size: number;
    /** Chance to answer a random question of the block, 0–1. */
    chance: number;
}

export interface Readiness {
    /** How many more answers the estimate needs; 0: there are enough. */
    missing: number;
    /** The blocks these answers are needed in. */
    missingIn: string[];
    /** Chance to pass the exam now, 0–1; null until there are enough answers. */
    chance: number | null;
    blocks: BlockReadiness[];
    /** The topic that is likely to bring the most mistakes in an exam; null until there are enough answers. */
    weakestTopic: number | null;
}

/** For the screen. It is an estimate: never promise that the exam will certainly be passed or failed. */
export const toPercent = (chance: number) => Math.min(99, Math.max(1, Math.round(chance * 100)));

/** Chance to make at most `allowed` mistakes when question i is answered correctly with chance `chances[i]`. */
export function passChance(chances: number[], allowed = EXAM_MAX_MISTAKES): number {
    // byMistakes[m]: the chance of exactly m mistakes so far; more than allowed is a fail and is not tracked.
    let byMistakes = [1, ...Array.from({ length: allowed }, () => 0)];
    for (const chance of chances) {
        byMistakes = byMistakes.map((same, m) => same * chance + (m ? byMistakes[m - 1] * (1 - chance) : 0));
    }
    return byMistakes.reduce((sum, value) => sum + value, 0);
}

/** The first known answer to each question, oldest first. */
export function firstTries({ tests, progress, answers }: PersistedData): { key: string; isCorrect: boolean; at: number }[] {
    const given = [
        ...tests.flatMap((test) =>
            test.answers.filter(isAnswered).map((answer) => ({ ...answer, at: answer.answeredAt ?? test.id })),
        ),
        // A topic that is not finished yet is not in the results.
        ...Object.values(progress).flatMap((run) =>
            run.answers.filter(isAnswered).map((answer) => ({ ...answer, at: answer.answeredAt ?? run.updatedAt })),
        ),
        ...Object.values(answers).map((answer) => ({ ...answer, ...firstTry(answer) })),
    ].sort((a, b) => a.at - b.at);

    const first = new Map<string, { isCorrect: boolean; at: number }>();
    for (const { categoryId, questionId, isCorrect, at } of given) {
        const key = answerKey(categoryId, questionId);
        if (!first.has(key)) {
            first.set(key, { isCorrect, at });
        }
    }
    return [...first].map(([key, answer]) => ({ key, ...answer }));
}

/**
 * An estimate of how the real exam would go now, with its quotas of questions per block. A question
 * last answered correctly is known (a lucky guess is not), a mistake is not until it is corrected,
 * and one never seen has the chance of a first try in its block.
 *
 * Null when a block has no questions (they did not load): there is nothing to compare with.
 */
export function getReadiness(questions: QuestionWithCategory[], data: PersistedData): Readiness | null {
    /** The chance to answer each question seen before. */
    const latest = new Map<string, number>(
        latestResults(data.tests, Object.values(data.answers)).map(({ ref, isCorrect, at }) => {
            const key = answerKey(ref.categoryId, ref.questionId);
            return [key, !isCorrect ? 0 : isGuess(data.answers[key], at) ? GUESS_CHANCE : KNOWN_CHANCE];
        }),
    );
    const tries = firstTries(data);

    const missingIn: string[] = [];
    let missing = 0;
    const blocks: BlockReadiness[] = [];
    /** Answers each topic is expected to cost in an exam: comparable between the blocks. */
    const lostByTopic = new Map<number, number>();

    for (const { name, size, includes } of EXAM_BLOCKS) {
        const pool = questions.filter(({ category }) => includes(category));
        if (!pool.length) {
            return null;
        }
        const keys = new Set(pool.map(({ category, id }) => answerKey(category, id)));
        const blockTries = tries.filter(({ key }) => keys.has(key));

        const short = Math.min(size * EXAMS_TO_JUDGE, pool.length) - blockTries.length;
        if (short > 0) {
            missing += short;
            missingIn.push(name);
        }

        const recent = blockTries.slice(-FIRST_TRIES);
        // One imaginary answer of each kind: a few lucky ones do not make it 100%.
        const newChance = (recent.filter(({ isCorrect }) => isCorrect).length + 1) / (recent.length + 2);

        let expected = 0;
        for (const { category, id } of pool) {
            const chance = latest.get(answerKey(category, id)) ?? newChance;
            expected += chance;
            lostByTopic.set(category, (lostByTopic.get(category) ?? 0) + (size * (1 - chance)) / pool.length);
        }
        blocks.push({ name, size, chance: expected / pool.length });
    }

    const [weakestTopic] = [...lostByTopic].reduce((worst, topic) => (topic[1] > worst[1] ? topic : worst));

    return {
        missing,
        missingIn,
        chance: missing ? null : passChance(blocks.flatMap(({ size, chance }) => Array.from({ length: size }, () => chance))),
        blocks,
        weakestTopic: missing ? null : weakestTopic,
    };
}
