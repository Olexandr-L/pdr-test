import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { QuestionOptionsKeys, TestMode } from '@app/core/interfaces/questions.interfaces';
import { categories } from '@app/core/maps/categories.map';
import { TestService } from '@app/core/services/test.service';
import { EXAM_MAX_MISTAKES, EXAM_MINUTES, isAnswered } from '@app/core/utils/test.utils';
import { countQuestions } from '@app/core/utils/text.utils';
import { ConfirmDialogComponent, ConfirmDialogData } from '@app/shared/components/confirm-dialog/confirm-dialog.component';
import { IconComponent } from '@app/shared/components/icon/icon.component';
import { QuestionCardComponent } from '@app/shared/components/question-card/question-card.component';
import { openQuestionGrid } from '@app/shared/components/question-grid-dialog/question-grid-dialog.component';
import { QuestionSwitcherComponent } from '@app/shared/components/question-switcher/question-switcher.component';
import { TimerComponent } from '@app/shared/components/timer/timer.component';
import { map, Observable, of } from 'rxjs';

const TITLES: Record<TestMode, string> = {
	exam: 'Іспит',
	categoryExam: 'Іспит',
	learning: 'Тема',
	mistakes: 'Робота над помилками',
};

/** A single page for all modes; the mode is set in the route data. */
@Component({
	selector: 'app-test',
	imports: [MatButtonModule, RouterLink, TimerComponent, QuestionSwitcherComponent, QuestionCardComponent, IconComponent],
	templateUrl: './test.component.html',
	styleUrl: './test.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		'(document:keydown)': 'onKey($event)',
		'(window:beforeunload)': 'onUnload($event)',
	},
})
export class TestComponent implements OnInit {
	private readonly testService = inject(TestService);
	private readonly activatedRoute = inject(ActivatedRoute);
	private readonly dialog = inject(MatDialog);
	private readonly card = viewChild(QuestionCardComponent);

	private readonly categoryId = Number(this.activatedRoute.snapshot.params['id']) || undefined;

	public readonly examMinutes = EXAM_MINUTES;

	public readonly isExam = this.testService.isExam;
	public readonly mode = this.testService.mode;
	public readonly loaded = this.testService.loaded;
	public readonly questionsCount = this.testService.questionsCount;

	public readonly currentQuestion = this.testService.currentQuestion;
	public readonly currentQuestionIndex = this.testService.currentQuestionIndex;
	public readonly currentAnswer = this.testService.currentAnswer;
	public readonly answers = this.testService.answers;

	public readonly loadError = this.testService.loadError;

	public readonly title = computed(() => {
		const topic = categories.find(({ id }) => id === this.categoryId)?.name;
		const title = TITLES[this.mode()];
		return topic ? (this.isExam() ? `${title}: ${topic}` : topic) : title;
	});

	public readonly exitLink = computed(() => (this.categoryId === undefined ? '/' : '/category-list'));

	public readonly hasUnanswered = computed(() => this.answers().some((answer) => !isAnswered(answer)));

	/** "Робота над помилками" is finished only when every question is answered. */
	public readonly canFinish = computed(() => this.mode() !== 'mistakes' || !this.hasUnanswered());

	private readonly isLast = computed(() => this.currentQuestionIndex() >= this.questionsCount() - 1);

	/** After the last question "Далі" leads back to the skipped ones; null when there is nowhere to go. */
	public readonly nextLabel = computed(() => {
		if (!this.isLast()) {
			return 'Далі';
		}
		const current = this.currentQuestionIndex();
		return this.answers().some((answer, index) => index !== current && !isAnswered(answer)) ? 'До пропущених' : null;
	});

	/** Which button is the main one now. */
	public readonly finishFirst = computed(() => this.canFinish() && (!this.hasUnanswered() || !this.nextLabel()));
	public readonly nextFirst = computed(() => !this.finishFirst() && isAnswered(this.currentAnswer()));

	constructor() {
		// A dialog must not stay over another page (e.g. when the time runs out).
		inject(DestroyRef).onDestroy(() => this.dialog.closeAll());
	}

	ngOnInit() {
		this.start();
	}

	public start() {
		const mode: TestMode = this.activatedRoute.snapshot.data['mode'];
		this.testService.startTest(mode, this.categoryId);
	}

	/** Outside an exam the user stays on the question to read the explanation and moves on with "Далі". */
	public onSetAnswer(answer: number) {
		this.testService.setAnswer(answer);

		if (this.isExam()) {
			this.testService.nextQuestion();
			this.scrollToTop();
		} else {
			this.card()?.revealExplanation();
		}
	}

	public setQuestionIndex(index: number) {
		this.testService.updateCurrentQuestionIndex(index);
		this.scrollToTop();
	}

	public onPrev() {
		this.setQuestionIndex(this.currentQuestionIndex() - 1);
	}

	public onNext() {
		if (this.isLast()) {
			this.testService.nextQuestion();
			this.scrollToTop();
			return;
		}
		this.setQuestionIndex(this.currentQuestionIndex() + 1);
	}

	public openGrid() {
		openQuestionGrid(this.dialog, {
			answers: this.answers(),
			current: this.currentQuestionIndex(),
			reveal: !this.isExam(),
		}).subscribe((index) => this.setQuestionIndex(index));
	}

	public onTimeEnd() {
		this.testService.finishTest();
	}

	public onFinish() {
		const skipped = this.answers().filter((answer) => !isAnswered(answer)).length;

		if (this.isExam()) {
			this.confirm({
				title: 'Завершити іспит?',
				message: skipped
					? `Без відповіді: ${countQuestions(skipped)}. Пропущені питання рахуються як помилки, а їх може бути не більше ${EXAM_MAX_MISTAKES}.`
					: 'На всі питання є відповідь.',
				confirmText: 'Завершити',
				cancelText: 'Повернутись',
			}).subscribe((confirmed) => confirmed && this.testService.finishTest());
			return;
		}

		// Finishing a topic starts it over next time.
		if (this.mode() === 'learning' && skipped && skipped < this.questionsCount()) {
			this.confirm({
				title: 'Завершити тему?',
				message: `Без відповіді: ${countQuestions(skipped)}. Наступного разу тема почнеться спочатку. Щоб продовжити з цього місця, просто вийди: прогрес збережено.`,
				confirmText: 'Завершити',
				cancelText: 'Повернутись',
			}).subscribe((confirmed) => confirmed && this.testService.finishTest());
			return;
		}

		this.testService.finishTest();
	}

	/** Route guard: an unfinished exam is not saved. */
	public canLeave(): Observable<boolean> {
		if (!this.testService.hasUnsavedExam()) {
			return of(true);
		}
		return this.confirm({
			title: 'Вийти з іспиту?',
			message: 'Іспит не збережеться, доведеться почати новий.',
			confirmText: 'Вийти',
			cancelText: 'Продовжити іспит',
		});
	}

	protected onUnload(event: BeforeUnloadEvent) {
		if (this.testService.hasUnsavedExam()) {
			event.preventDefault();
		}
	}

	/** 1–5 answer the question, the arrows switch questions. */
	protected onKey(event: KeyboardEvent) {
		if (
			event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.repeat ||
			this.dialog.openDialogs.length || !this.loaded() || !this.questionsCount()
		) {
			return;
		}
		if (event.key === 'ArrowLeft' && this.currentQuestionIndex() > 0) {
			this.onPrev();
		} else if (event.key === 'ArrowRight' && this.nextLabel()) {
			this.onNext();
		} else if (/^[1-5]$/.test(event.key)) {
			// Straight from the service: the card may not be rendered yet when keys are pressed quickly.
			if (this.currentQuestion()?.[event.key as QuestionOptionsKeys] && !isAnswered(this.currentAnswer())) {
				this.onSetAnswer(Number(event.key));
			}
		}
	}

	private confirm(data: ConfirmDialogData): Observable<boolean> {
		return this.dialog
			.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, { data, maxWidth: 'min(440px, calc(100vw - 32px))' })
			.afterClosed()
			.pipe(map((confirmed) => confirmed === true));
	}

	private scrollToTop() {
		window.scrollTo({ top: 0, behavior: 'instant' });
	}
}
