import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideStore, Store } from '@ngxs/store';
import { of } from 'rxjs';
import { QuestionsService } from '@app/core/services/questions.service';
import { AnswersActions } from '@app/core/storages/answers/answers.action';
import { AnswersState } from '@app/core/storages/answers/answers.state';
import { ProgressState } from '@app/core/storages/progress/progress.state';
import { QuestionsState } from '@app/core/storages/questions/questions.state';
import { TestsState } from '@app/core/storages/tests/tests.state';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
    const EVENING = new Date(2026, 4, 10, 23, 50).getTime();
    const MINUTE = 60_000;

    beforeEach(() => {
        vi.useFakeTimers({ now: EVENING });
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                provideStore([QuestionsState, TestsState, ProgressState, AnswersState]),
                { provide: QuestionsService, useValue: { loadQuestions: () => of([]) } },
            ],
        });
    });

    afterEach(() => vi.useRealTimers());

    it('starts a new day at midnight while the page stays on the screen', () => {
        TestBed.inject(Store).dispatch(
            new AnswersActions.Record({ categoryId: 1, questionId: 1, isCorrect: true, answeredAt: EVENING }),
        );
        const { streak } = TestBed.createComponent(HomeComponent).componentInstance;
        expect(streak()).toMatchObject({ current: 1, doneToday: true });

        vi.advanceTimersByTime(9 * MINUTE);
        expect(streak().doneToday).toBe(true);
        vi.advanceTimersByTime(2 * MINUTE);
        expect(streak()).toMatchObject({ current: 1, doneToday: false });
    });

    it('stops checking the date when the page is closed', () => {
        const fixture = TestBed.createComponent(HomeComponent);
        const running = vi.getTimerCount();
        fixture.destroy();
        expect(vi.getTimerCount()).toBeLessThan(running);
    });
});
