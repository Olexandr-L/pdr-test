import { AnswerRecord, UserAnswer } from '@app/core/interfaces/questions.interfaces';

const ACTION_SCOPE = '[Answers]';

export namespace AnswersActions {
    export class Record {
        static readonly type = `${ACTION_SCOPE} Record`;

        constructor(public answer: AnswerRecord) { }
    }

    /** "Я вгадала", or taking it back; only for the latest answer to the question. */
    export class MarkGuess {
        static readonly type = `${ACTION_SCOPE} Mark guess`;

        constructor(public answer: Pick<UserAnswer, 'categoryId' | 'questionId' | 'answeredAt'>, public guessed: boolean) { }
    }
}
