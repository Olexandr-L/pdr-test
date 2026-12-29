import { Injectable } from '@angular/core';
import { TestData } from '@app/core/interfaces/questions.interfaces';
import { CloudActions } from '@app/core/cloud/cloud.actions';
import { PersistedDataActions } from '@app/core/persistence/persisted-data.actions';
import { answerKey, type AnswerMap } from '@app/core/persistence/persisted-data';
import { getReviews } from '@app/core/utils/review.utils';
import { getMistakeRefs, getTopicStats } from '@app/core/utils/test.utils';
import { Action, createSelector, Selector, State, StateContext } from '@ngxs/store';
import { TestsState } from '../tests/tests.state';
import { AnswersActions } from './answers.action';

/**
 * The latest answer to each question (key: "categoryId:questionId"), recorded as soon as it is
 * given, so "Робота над помилками" is up to date without finishing the run.
 */
@State<AnswerMap>({
    name: 'answers',
    defaults: {},
})
@Injectable()
export class AnswersState {
    @Selector()
    static getAll(state: AnswerMap) {
        return state;
    }

    @Action(AnswersActions.Record)
    record({ getState, setState }: StateContext<AnswerMap>, { answer }: AnswersActions.Record) {
        const key = answerKey(answer.categoryId, answer.questionId);
        const current = getState()[key];
        if (current && current.answeredAt > answer.answeredAt) {
            return;
        }
        setState({ ...getState(), [key]: answer });
    }

    @Action(AnswersActions.MarkGuess)
    markGuess({ getState, setState }: StateContext<AnswerMap>, { answer, guessed }: AnswersActions.MarkGuess) {
        const key = answerKey(answer.categoryId, answer.questionId);
        const current = getState()[key];
        if (!current?.isCorrect || current.answeredAt !== answer.answeredAt) {
            return;
        }
        // Later than the previous change even if the clock was set back.
        const guessedAt = Math.max(Date.now(), (current.guessedAt ?? 0) + 1);
        setState({ ...getState(), [key]: { ...current, guessed, guessedAt } });
    }

    @Action([CloudActions.Merge, PersistedDataActions.Replace])
    merge({ setState }: StateContext<AnswerMap>, { data }: CloudActions.Merge | PersistedDataActions.Replace) {
        if (data.answers) {
            setState(data.answers);
        }
    }
}

/**
 * Questions whose latest answer is wrong. Latest by time, across this log and the results history
 * (data from before the log has only the history).
 */
export const selectMistakes = createSelector([TestsState, AnswersState], (tests: TestData[], answers: AnswerMap) =>
    getMistakeRefs(tests, Object.values(answers)),
);

/** Questions to repeat and when, by answerKey. */
export const selectReviews = createSelector([TestsState, AnswersState], (tests: TestData[], answers: AnswerMap) =>
    getReviews(tests, answers),
);

export const selectTopicStats = createSelector([TestsState, AnswersState], (tests: TestData[], answers: AnswerMap) =>
    getTopicStats(tests, Object.values(answers)),
);
