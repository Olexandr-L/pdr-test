import type { QuestionWithCategory, TestData } from '@app/core/interfaces/questions.interfaces';
import { categories } from '@app/core/maps/categories.map';
import type { AnswerMap, PersistedData, ProgressMap } from '@app/core/persistence/persisted-data';
import { getAchievements } from '@app/core/utils/achievements.utils';
import { createSelector } from '@ngxs/store';
import { AnswersState } from './answers/answers.state';
import { ProgressState } from './progress/progress.state';
import { QuestionsState } from './questions/questions.state';
import { TestsState } from './tests/tests.state';

/** Everything known about the answers given. */
export const selectLearningData = createSelector(
    [TestsState, ProgressState, AnswersState],
    (tests: TestData[], progress: ProgressMap, answers: AnswerMap): PersistedData => ({ tests, progress, answers }),
);

/** Every question; null until every topic is loaded: without some of them the estimates would be wrong. */
export const selectAllQuestions = createSelector([QuestionsState], (questions: QuestionWithCategory[]) =>
    new Set(questions.map(({ category }) => category)).size === categories.length ? questions : null,
);

export const selectAchievements = createSelector([selectLearningData], (data: PersistedData) => getAchievements(data));
