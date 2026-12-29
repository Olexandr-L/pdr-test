export type QuestionOptionsKeys = '1' | '2' | '3' | '4' | '5';

export type QuestionOptions = {
    [key in QuestionOptionsKeys]?: string;
};

export interface Question extends QuestionOptions {
    id: number;
    question: string;
    image: boolean;
    answer: number | null;
    /** Explanation shown after answering outside an exam. Optional: not every question has one. */
    explanation?: string;
    /** Rule excerpts that justify the answer, as "<document>:<entry key>", e.g. "pdr:2.3 б". */
    rules?: string[];
}

export interface QuestionWithCategory extends Question {
    category: number;
}

export interface QuestionCategory {
    id: number;
    questions: Question[];
}

export interface UserAnswer {
    questionId: number;
    categoryId: number;
    answerIndex: number;
    isCorrect: boolean;
    /** When the answer was given. Missing in answers saved before it was introduced. */
    answeredAt?: number;
}

/** The latest answer to a question, recorded the moment it is given, in any mode. */
export interface AnswerRecord {
    categoryId: number;
    questionId: number;
    isCorrect: boolean;
    answeredAt: number;
    /** When the question comes back in "Повторення на сьогодні" (see Review); missing: nothing to repeat. */
    reviewStep?: number;
    reviewAt?: number;
    /** When it was last answered in "Повторення на сьогодні": counts towards the daily number of questions. */
    dailyAt?: number;
    /** Earlier answers, one per day: the days still count towards the streak (see keepHistory). */
    earlierAt?: number[];
    /** The first answer, once there is a later one: it tells how well new questions are answered. */
    firstAt?: number;
    firstCorrect?: boolean;
    /** "Я вгадала": the answer is correct, but the question has to be repeated like a mistake. */
    guessed?: boolean;
    /** When `guessed` was last changed: between two copies of the same answer, the later change wins. */
    guessedAt?: number;
}

export type TestMode = 'exam' | 'categoryExam' | 'learning' | 'mistakes' | 'daily';

export interface TestData {
    id: number;
    /** Missing in records created before modes were introduced. See getTestMode(). */
    mode?: TestMode;
    categoryId?: number;
    questions: QuestionWithCategory[];
    /** For skipped questions this is an empty object (no answerIndex). */
    answers: UserAnswer[];
}

export interface QuestionRef {
    categoryId: number;
    questionId: number;
}

/** An unfinished "All questions" run for a topic. */
export interface TestProgress {
    categoryId: number;
    /** Question order (after shuffling), so it can be restored as it was. */
    questionIds: number[];
    /** Aligned with questionIds; an empty object for unanswered questions. */
    answers: UserAnswer[];
    currentQuestionIndex: number;
    updatedAt: number;
}
