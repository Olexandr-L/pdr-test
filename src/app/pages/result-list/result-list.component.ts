import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { categories } from '@app/core/maps/categories.map';
import { TestsState } from '@app/core/storages/tests/tests.state';
import { answerMark, getTestMode, isExamMode, summarizeTest } from '@app/core/utils/test.utils';
import { count } from '@app/core/utils/text.utils';
import { IconComponent } from '@app/shared/components/icon/icon.component';
import { RoadLineComponent } from '@app/shared/components/road-line/road-line.component';
import { Store } from '@ngxs/store';
import { QuestionsActions } from '@app/core/storages/questions/questions.action';
import { selectAllQuestions, selectLearningData } from '@app/core/storages/learning.selectors';
import { examWeeks, readinessHistory } from '@app/core/utils/readiness-history.utils';
import { studyTimes } from '@app/core/utils/streak.utils';
import { ExamWeeksComponent } from './components/exam-weeks/exam-weeks.component';
import { ReadinessChartComponent } from './components/readiness-chart/readiness-chart.component';

@Component({
	selector: 'app-result-list',
	imports: [RouterLink, DatePipe, MatButtonModule, IconComponent, RoadLineComponent, ReadinessChartComponent, ExamWeeksComponent],
	templateUrl: './result-list.component.html',
	styleUrl: './result-list.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultListComponent {
	private readonly store = inject(Store);
	private readonly tests = this.store.selectSignal(TestsState.getAllTests);
	private readonly data = this.store.selectSignal(selectLearningData);
	private readonly questions = this.store.selectSignal(selectAllQuestions);

	protected readonly hasAnswers = computed(() => studyTimes(this.data()).length > 0);
	/** Null until the questions are loaded. */
	protected readonly readiness = computed(() => {
		const questions = this.questions();
		return questions && readinessHistory(questions, this.data());
	});
	protected readonly weeks = computed(() => examWeeks(this.tests(), Date.now()));

	/**
	 * Newest first. The history contains all modes ("Робота над помилками" is built from it),
	 * but this page shows only exams.
	 */
	public readonly results = computed(() =>
		this.tests()
			.filter((test) => isExamMode(getTestMode(test)))
			.sort((a, b) => b.id - a.id)
			.map((test) => {
				const { correct, passed } = summarizeTest(test);
				return {
					id: test.id,
					/** null for a full exam. */
					topic: categories.find(({ id }) => id === test.categoryId)?.name ?? null,
					correct,
					passed: passed === true,
					marks: test.answers.map(answerMark),
				};
			}),
	);

	public readonly passedCount = computed(() => this.results().filter(({ passed }) => passed).length);
	public readonly examsText = computed(() => count(this.results().length, 'іспиту', 'іспитів', 'іспитів'));

	constructor() {
		// For the readiness chart.
		this.store.dispatch(new QuestionsActions.Load());
	}
}
