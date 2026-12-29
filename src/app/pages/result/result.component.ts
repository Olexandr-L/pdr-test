import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, viewChild, ElementRef } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Store } from '@ngxs/store';
import { TestsState } from '@app/core/storages/tests/tests.state';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { answerMark, getTestMode, isExamMode } from '@app/core/utils/test.utils';
import { IconComponent } from '@app/shared/components/icon/icon.component';
import { QuestionSwitcherComponent } from '@app/shared/components/question-switcher/question-switcher.component';
import { SummaryComponent } from './components/summary/summary.component';
import { QuestionCardComponent } from '@app/shared/components/question-card/question-card.component';

@Component({
	selector: 'app-result',
	imports: [QuestionSwitcherComponent, QuestionCardComponent, SummaryComponent, IconComponent, MatButtonModule, RouterLink],
	templateUrl: './result.component.html',
	styleUrl: './result.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultComponent {
	private readonly store = inject(Store);
	private readonly activatedRoute = inject(ActivatedRoute);
	private readonly card = viewChild(QuestionCardComponent, { read: ElementRef });

	/** Null until the result is here: it may still be on its way from the cloud. */
	public readonly testData = this.store.selectSignal(
		TestsState.getTestById(+this.activatedRoute.snapshot.params['id'])
	);

	public readonly answers = computed(() => this.testData()?.answers ?? []);

	/** Unknown results count as exams: "Мої результати" lists only those. */
	protected readonly isExam = computed(() => {
		const test = this.testData();
		return !test || isExamMode(getTestMode(test));
	});
	protected readonly backLink = computed(() => (this.isExam() ? '/result' : '/category-list'));

	/** Wrong and skipped questions: what is worth reviewing, so it is shown first. */
	protected readonly failed = computed(() =>
		this.answers().flatMap((answer, index) => (answerMark(answer) === 'correct' ? [] : [index])),
	);
	protected readonly hasSkipped = computed(() => this.answers().some((answer) => answerMark(answer) === 'empty'));
	protected readonly onlyFailed = linkedSignal(() => this.failed().length > 0);
	protected readonly visible = computed(() => (this.onlyFailed() ? this.failed() : this.answers().map((_, index) => index)));

	public readonly currentQuestionIndex = linkedSignal<number>(() => this.failed()[0] ?? 0);
	protected readonly position = computed(() => this.visible().indexOf(this.currentQuestionIndex()));

	public readonly currentQuestion = computed(() => this.testData()?.questions[this.currentQuestionIndex()] ?? null);
	public readonly currentAnswer = computed(() => this.answers()[this.currentQuestionIndex()] ?? null);

	protected setFilter(onlyFailed: boolean) {
		this.onlyFailed.set(onlyFailed);
		if (this.position() === -1) {
			this.currentQuestionIndex.set(this.visible()[0]);
		}
	}

	public setQuestionIndex(index: number) {
		this.currentQuestionIndex.set(index);
	}

	protected step(delta: number) {
		this.setQuestionIndex(this.visible()[this.position() + delta]);
		// The buttons are below the explanation: go back up to the new question.
		this.card()?.nativeElement.scrollIntoView({ block: 'start', behavior: 'instant' });
	}
}
