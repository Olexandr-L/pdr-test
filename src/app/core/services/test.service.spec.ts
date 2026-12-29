import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { provideStore, Store } from '@ngxs/store';
import { of } from 'rxjs';
import type { QuestionWithCategory } from '../interfaces/questions.interfaces';
import { AnswersActions } from '../storages/answers/answers.action';
import { AnswersState } from '../storages/answers/answers.state';
import { ProgressState } from '../storages/progress/progress.state';
import { QuestionsState } from '../storages/questions/questions.state';
import { TestsState } from '../storages/tests/tests.state';
import { summarizeTest } from '../utils/test.utils';
import { QuestionsService } from './questions.service';
import { TestService } from './test.service';

const question = (category: number, id: number) =>
    ({ id, category, question: `${category}:${id}`, image: false, answer: 1, '1': 'так', '2': 'ні' }) as QuestionWithCategory;

describe('TestService', () => {
    let service: TestService;
    let store: Store;
    let bank: QuestionWithCategory[];
    const router = { navigateByUrl: vi.fn() };

    beforeEach(() => {
        bank = [];
        router.navigateByUrl.mockClear();
        TestBed.configureTestingModule({
            providers: [
                provideStore([QuestionsState, TestsState, ProgressState, AnswersState]),
                { provide: QuestionsService, useValue: { loadQuestions: () => of(bank) } },
                { provide: Router, useValue: router },
            ],
        });
        service = TestBed.inject(TestService);
        store = TestBed.inject(Store);
    });

    const recordMistake = (categoryId: number, questionId = 1) =>
        store.dispatch(new AnswersActions.Record({ categoryId, questionId, isCorrect: false, answeredAt: 1 }));

    it('fails an exam of a single question answered wrongly', () => {
        bank = [question(29, 1)];
        service.startTest('categoryExam', 29);
        service.setAnswer(2);

        const [test] = store.selectSnapshot(TestsState.getAllTests);
        expect(summarizeTest(test).passed).toBe(false);
        expect(router.navigateByUrl).toHaveBeenCalledWith(`/result/${test.id}`);
    });

    it('ends an exam with the third mistake', () => {
        bank = Array.from({ length: 20 }, (_, index) => question(1, index + 1));
        service.startTest('categoryExam', 1);
        for (let mistakes = 1; mistakes <= 3; mistakes++) {
            expect(store.selectSnapshot(TestsState.getAllTests)).toHaveLength(0);
            service.setAnswer(2);
            service.nextQuestion();
        }
        expect(store.selectSnapshot(TestsState.getAllTests)).toHaveLength(1);
    });

    it('reports an error, not "no mistakes", when the topic of a mistake did not load', () => {
        bank = [question(1, 1)];
        recordMistake(29);
        service.startTest('mistakes');
        expect(service.loadError()).toBe(true);
        expect(service.loaded()).toBe(false);

        bank = [question(29, 1)];
        service.startTest('mistakes');
        expect(service.loadError()).toBe(false);
        expect(service.currentQuestion()?.category).toBe(29);
    });

    it('shows that there are no mistakes when there are none', () => {
        bank = [question(1, 1)];
        service.startTest('mistakes');
        expect([service.loaded(), service.loadError(), service.questionsCount()]).toEqual([true, false, 0]);
    });

    it('tells an unknown topic from one that did not load', () => {
        bank = [question(1, 1)];
        service.startTest('learning', 999);
        expect([service.loaded(), service.loadError()]).toEqual([true, false]);
        service.startTest('learning', 2);
        expect([service.loaded(), service.loadError()]).toEqual([false, true]);
    });

    it('remembers the day and the first try when a question is answered again', () => {
        bank = [question(1, 1)];
        recordMistake(1);
        service.startTest('mistakes');
        service.setAnswer(1);
        const record = store.selectSnapshot(AnswersState.getAll)['1:1'];
        expect(record).toMatchObject({ isCorrect: true, earlierAt: [1], firstAt: 1, firstCorrect: false });
    });

    it('marks only the latest correct answer as a guess, and the next answer has no mark', () => {
        bank = [question(1, 1)];
        const record = () => store.selectSnapshot(AnswersState.getAll)['1:1'];
        const mark = (answeredAt: number, guessed = true) =>
            store.dispatch(new AnswersActions.MarkGuess({ categoryId: 1, questionId: 1, answeredAt }, guessed));

        recordMistake(1);
        mark(1);
        expect(record().guessed).toBeUndefined();

        service.startTest('mistakes');
        service.setAnswer(1);
        const { answeredAt } = record();
        mark(1);
        expect(record().guessed).toBeUndefined();
        mark(answeredAt);
        const marked = record();
        expect(marked).toMatchObject({ guessed: true, isCorrect: true });
        mark(answeredAt, false);
        expect(record().guessed).toBe(false);
        expect(record().guessedAt).toBeGreaterThan(marked.guessedAt!);
        mark(answeredAt);

        service.startTest('learning', 1);
        service.setAnswer(1);
        expect(record().guessed).toBeUndefined();
        // Learned as after a mistake: it still comes back.
        expect(record().reviewStep).toBe(0);
    });

    it('goes on with an unfinished topic from the same question', () => {
        bank = Array.from({ length: 5 }, (_, index) => question(1, index + 1));
        service.startTest('learning', 1);
        service.setAnswer(1);
        service.nextQuestion();
        const current = service.currentQuestion();

        service.startTest('exam');
        service.startTest('learning', 1);
        expect(service.currentQuestion()).toEqual(current);
        expect(service.currentQuestionIndex()).toBe(1);

        service.finishTest();
        expect(store.selectSnapshot(ProgressState.getAll)).toEqual({});
    });
});
