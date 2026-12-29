import { computed, inject, Injectable, signal } from '@angular/core';
import { AnswerRecord, QuestionWithCategory, TestData, TestMode, TestProgress, UserAnswer } from '../interfaces/questions.interfaces';
import { ProgressActions } from '../storages/progress/progress.action';
import { ProgressState } from '../storages/progress/progress.state';
import { Store } from '@ngxs/store';
import { QuestionsState } from '../storages/questions/questions.state';
import { QuestionsActions } from '../storages/questions/questions.action';
import { TestsActions } from '../storages/tests/tests.action';
import { TestsState } from '../storages/tests/tests.state';
import { AnswersState, selectMistakes, selectReviews } from '../storages/answers/answers.state';
import { AnswersActions } from '../storages/answers/answers.action';
import { Router } from '@angular/router';
import { categories } from '../maps/categories.map';
import { answerKey } from '../persistence/persisted-data';
import { nextReview, planDay } from '../utils/review.utils';
import { keepHistory } from '../utils/answer-history.utils';
import { countMistakes, EXAM_SIZE, isAnswered, isExamMode, maxMistakes, pickExamQuestions, shuffle } from '../utils/test.utils';

@Injectable({
    providedIn: 'root',
})
export class TestService {
    private readonly store = inject(Store);
    private readonly router = inject(Router);

    private readonly _mode = signal<TestMode>('exam');
    public readonly mode = this._mode.asReadonly();

    private categoryId = signal<number | undefined>(undefined);
    private questions = signal<QuestionWithCategory[]>([]);
    private finished = false;

    private readonly _loaded = signal(false);
    public readonly loaded = this._loaded.asReadonly();

    /** The questions could not be loaded (offline, blocked request...). Saved progress is left untouched. */
    private readonly _loadError = signal(false);
    public readonly loadError = this._loadError.asReadonly();

    /** Guards against a slow load of a previous run finishing after a new run started. */
    private runId = 0;

    private _currentQuestionIndex = signal<number>(0);
    public readonly currentQuestionIndex = this._currentQuestionIndex.asReadonly();

    private _answers = signal<UserAnswer[]>([]);
    public readonly answers = this._answers.asReadonly();

    public readonly isExam = computed(() => isExamMode(this._mode()));

    public readonly questionsCount = computed(() => this.questions().length);

    public readonly currentQuestion = computed(() => this.questions()[this._currentQuestionIndex()] ?? null);

    public readonly currentAnswer = computed(() => this._answers()[this._currentQuestionIndex()] ?? null);

    /** An exam has answers and is not finished: leaving the page would lose it. */
    public hasUnsavedExam(): boolean {
        return this.isExam() && this._loaded() && !this.finished && this._answers().some(isAnswered);
    }

    public setAnswer(answer: number) {
        const question = this.currentQuestion();
        const index = this._currentQuestionIndex();

        // The answer is final: the same question cannot be answered again.
        if (this.finished || !question || isAnswered(this._answers()[index])) {
            return;
        }

        const userAnswer: UserAnswer = {
            questionId: question.id,
            categoryId: question.category,
            answerIndex: answer,
            isCorrect: question.answer === answer,
            answeredAt: Date.now(),
        };

        this._answers.update(answers => {
            const updatedAnswers = [...answers];
            updatedAnswers[index] = userAnswer;
            return updatedAnswers;
        });

        // Right away, in every mode: "Робота над помилками" must not wait for the run to be finished.
        this.store.dispatch(new AnswersActions.Record(this.toRecord(userAnswer, userAnswer.answeredAt!)));

        if (this.isExam() && countMistakes(this._answers()) > maxMistakes(this.questionsCount())) {
            this.finishTest();
            return;
        }

        this.saveProgress();
    }

    /** The answer with what follows from it: when to repeat the question, and today's count. */
    private toRecord({ categoryId, questionId, isCorrect }: UserAnswer, answeredAt: number): AnswerRecord {
        const key = answerKey(categoryId, questionId);
        const review = nextReview(this.store.selectSnapshot(selectReviews).get(key), isCorrect, answeredAt);
        const previous = this.store.selectSnapshot(AnswersState.getAll)[key];
        // Kept when the question is answered again in another mode: it still counts for that day.
        const dailyAt = this._mode() === 'daily' ? answeredAt : previous?.dailyAt;

        const record: AnswerRecord = {
            categoryId,
            questionId,
            isCorrect,
            answeredAt,
            ...(review && { reviewStep: review.step, reviewAt: review.dueAt }),
            ...(dailyAt !== undefined && { dailyAt }),
        };
        return keepHistory(record, previous);
    }

    public nextQuestion() {
        if (this.finished) {
            return;
        }

        const answers = this.answers();
        const currentIndex = this.currentQuestionIndex();

        const nextUnanswered = answers.findIndex(
            (answer, index) => index > currentIndex && !isAnswered(answer)
        );

        if (nextUnanswered !== -1) {
            this.updateCurrentQuestionIndex(nextUnanswered);
            return;
        }

        const firstUnanswered = answers.findIndex((answer) => !isAnswered(answer));

        if (firstUnanswered !== -1) {
            this.updateCurrentQuestionIndex(firstUnanswered);
            return;
        }

        this.finishTest();
    }

    public updateCurrentQuestionIndex(index: number) {
        this._currentQuestionIndex.set(index);
        this.saveProgress();
    }

    public startTest(mode: TestMode, categoryId?: number) {
        this._mode.set(mode);
        this.categoryId.set(categoryId);
        this.finished = false;
        this._loaded.set(false);
        this._loadError.set(false);
        this.questions.set([]);
        this._answers.set([]);
        this._currentQuestionIndex.set(0);

        const run = ++this.runId;

        this.store.dispatch(new QuestionsActions.Load()).subscribe({
            next: () => {
                if (run !== this.runId) {
                    return;
                }

                // Without the questions, starting over would hide (and later overwrite) the saved progress.
                if (this.questionsMissing(mode, categoryId)) {
                    this._loadError.set(true);
                    return;
                }

                if (this.restoreProgress()) {
                    this._loaded.set(true);
                    return;
                }

                const questions = this.selectQuestions(mode, categoryId);

                this._answers.set(
                    Array.from({ length: questions.length }, () => ({} as UserAnswer))
                );
                this.questions.set(questions);
                this._loaded.set(true);
            },
            error: () => {
                if (run === this.runId) {
                    this._loadError.set(true);
                }
            },
        });
    }

    public finishTest() {
        if (this.finished) {
            return;
        }
        this.finished = true;

        const testData = this.getTestData();

        if (!testData.questions.length) {
            this.router.navigateByUrl(this._mode() === 'learning' ? '/category-list' : '/');
            return;
        }

        // The result is saved first: the progress is removed only once it is in the history.
        this.store.dispatch(new TestsActions.Save(testData)).subscribe(() => {
            this.clearProgress();
            this.router.navigateByUrl(`/result/${testData.id}`);
        });
    }

    public getTestData(): TestData {
        let questions = this.questions();
        let answers = this.answers();

        // Outside an exam, save only the questions that were answered.
        if (!this.isExam()) {
            const answeredIndexes = answers
                .map((answer, index) => (isAnswered(answer) ? index : -1))
                .filter((index) => index !== -1);
            questions = answeredIndexes.map((index) => questions[index]);
            answers = answeredIndexes.map((index) => answers[index]);
        }

        // Explanations are not stored with the result: the result page reads them from the current questions.
        questions = questions.map(({ explanation, rules, ...question }) => question);

        return {
            id: new Date().getTime(),
            mode: this._mode(),
            categoryId: this.categoryId(),
            questions,
            answers,
        };
    }

    /** Progress is saved only for "All questions" of a topic: an exam has a timer and is taken in one go. */
    private get progressCategoryId(): number | undefined {
        return this._mode() === 'learning' ? this.categoryId() : undefined;
    }

    private saveProgress() {
        const categoryId = this.progressCategoryId;

        if (this.finished || categoryId === undefined || !this._loaded()) {
            return;
        }

        // Until there is at least one answer, there is nothing to save. Earlier progress is not
        // removed here: it is replaced only by a run that has answers, or removed on finishing.
        if (!this._answers().some(isAnswered)) {
            return;
        }

        const progress: TestProgress = {
            categoryId,
            questionIds: this.questions().map((question) => question.id),
            answers: this._answers(),
            currentQuestionIndex: this._currentQuestionIndex(),
            updatedAt: Date.now(),
        };

        this.store.dispatch(new ProgressActions.Save(progress));
    }

    private clearProgress() {
        const categoryId = this.progressCategoryId;

        if (categoryId !== undefined) {
            this.store.dispatch(new ProgressActions.Clear(categoryId));
        }
    }

    /** Restores an unfinished topic run. Returns false if there is nothing to restore. */
    private restoreProgress(): boolean {
        const categoryId = this.progressCategoryId;

        if (categoryId === undefined) {
            return false;
        }

        const progress = this.store.selectSnapshot(ProgressState.getByCategory(categoryId));

        if (!progress) {
            return false;
        }

        const categoryQuestions = this.store.selectSnapshot(QuestionsState.getByCategory(categoryId));
        const byId = new Map(categoryQuestions.map((question) => [question.id, question]));

        const questions: QuestionWithCategory[] = [];
        const answers: UserAnswer[] = [];
        let currentQuestionIndex = 0;

        // Drop questions that no longer exist in the database; shift the current index accordingly.
        progress.questionIds.forEach((id, index) => {
            const question = byId.get(id);
            if (!question) {
                return;
            }
            if (index <= progress.currentQuestionIndex) {
                currentQuestionIndex = questions.length;
            }
            questions.push(question);
            answers.push(progress.answers[index] ?? ({} as UserAnswer));
            byId.delete(id);
        });

        // New questions added to the topic after saving go to the end.
        const added = shuffle([...byId.values()]);
        questions.push(...added);
        answers.push(...added.map(() => ({} as UserAnswer)));

        // Nothing usable (the saved questions are gone from the database): start over, but keep the
        // saved record; it is replaced only with the first answer.
        if (!answers.some(isAnswered)) {
            return false;
        }

        this.questions.set(questions);
        this._answers.set(answers);
        this._currentQuestionIndex.set(currentQuestionIndex);

        return true;
    }

    /** Nothing to show because the topic of this run (or, without a topic, every topic) failed to load. */
    private questionsMissing(mode: TestMode, categoryId?: number): boolean {
        if (categoryId !== undefined) {
            // An address with an unknown topic is not a failure: there is nothing to try again.
            return (
                categories.some(({ id }) => id === categoryId) &&
                !this.store.selectSnapshot(QuestionsState.getByCategory(categoryId)).length
            );
        }

        const loaded = new Set(this.store.selectSnapshot(QuestionsState.getAll).map(({ category }) => category));
        if (!loaded.size || mode !== 'mistakes') {
            return !loaded.size;
        }
        // "No mistakes" must not be shown when there are some, but their topics did not load.
        const refs = this.store.selectSnapshot(selectMistakes);
        return (
            !this.store.selectSnapshot(QuestionsState.getByRefs(refs)).length &&
            refs.some((ref) => !loaded.has(ref.categoryId))
        );
    }

    private selectQuestions(mode: TestMode, categoryId?: number): QuestionWithCategory[] {
        const byCategory = () =>
            categoryId === undefined ? [] : this.store.selectSnapshot(QuestionsState.getByCategory(categoryId));

        switch (mode) {
            case 'exam':
                return pickExamQuestions(this.store.selectSnapshot(QuestionsState.getAll));
            case 'categoryExam':
                return shuffle(byCategory()).slice(0, EXAM_SIZE);
            case 'learning':
                return shuffle(byCategory());
            case 'mistakes': {
                const refs = this.store.selectSnapshot(selectMistakes);
                return shuffle(this.store.selectSnapshot(QuestionsState.getByRefs(refs)));
            }
            case 'daily': {
                const { review, fresh } = planDay(
                    this.store.selectSnapshot(QuestionsState.getAll),
                    this.store.selectSnapshot(TestsState.getAllTests),
                    this.store.selectSnapshot(AnswersState.getAll),
                    Date.now(),
                );
                return shuffle([...review, ...fresh]);
            }
        }
    }
}
