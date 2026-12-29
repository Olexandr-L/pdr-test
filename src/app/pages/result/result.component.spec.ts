import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { CloudActions } from '@app/core/cloud/cloud.actions';
import type { QuestionWithCategory, UserAnswer } from '@app/core/interfaces/questions.interfaces';
import { AnswersState } from '@app/core/storages/answers/answers.state';
import { ProgressState } from '@app/core/storages/progress/progress.state';
import { QuestionsState } from '@app/core/storages/questions/questions.state';
import { TestsState } from '@app/core/storages/tests/tests.state';
import { provideStore, Store } from '@ngxs/store';
import { ResultComponent } from './result.component';

describe('ResultComponent', () => {
    it('shows a result that arrives from the cloud after the page is opened, at the first mistake', async () => {
        TestBed.configureTestingModule({
            providers: [
                provideStore([QuestionsState, TestsState, ProgressState, AnswersState]),
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { snapshot: { params: { id: '7' } } } },
            ],
        });
        const fixture = TestBed.createComponent(ResultComponent);
        await fixture.whenStable();
        const page: HTMLElement = fixture.nativeElement;
        expect(page.textContent).toContain('Результат не знайдено');

        const questions = [1, 2].map(
            (id) => ({ id, category: 1, question: `Питання №${id}`, image: false, answer: 1, '1': 'так', '2': 'ні' }) as QuestionWithCategory,
        );
        const answers: UserAnswer[] = questions.map(({ id }) => ({ questionId: id, categoryId: 1, answerIndex: id, isCorrect: id === 1 }));
        TestBed.inject(Store).dispatch(new CloudActions.Merge({ tests: [{ id: 7, mode: 'exam', questions, answers }] }));
        await fixture.whenStable();

        expect(page.querySelector('app-summary h1')?.textContent).toContain('Іспит не складено');
        expect(page.querySelector('.question-text')?.textContent).toBe('Питання №2');
    });
});
