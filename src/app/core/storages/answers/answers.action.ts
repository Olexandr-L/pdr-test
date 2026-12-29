import { AnswerRecord } from '@app/core/interfaces/questions.interfaces';

const ACTION_SCOPE = '[Answers]';

export namespace AnswersActions {
    export class Record {
        static readonly type = `${ACTION_SCOPE} Record`;

        constructor(public answer: AnswerRecord) { }
    }
}
