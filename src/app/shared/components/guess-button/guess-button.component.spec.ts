import { TestBed } from '@angular/core/testing';
import type { UserAnswer } from '@app/core/interfaces/questions.interfaces';
import { AnswersActions } from '@app/core/storages/answers/answers.action';
import { AnswersState } from '@app/core/storages/answers/answers.state';
import { TestsState } from '@app/core/storages/tests/tests.state';
import { provideStore, Store } from '@ngxs/store';
import { GuessButtonComponent } from './guess-button.component';

describe('GuessButtonComponent', () => {
    const answer = (answeredAt: number | undefined, isCorrect = true): UserAnswer => ({
        categoryId: 1,
        questionId: 1,
        answerIndex: 1,
        isCorrect,
        answeredAt,
    });
    const DAY = 86_400_000;

    beforeEach(() => TestBed.configureTestingModule({ providers: [provideStore([TestsState, AnswersState])] }));

    /** The log has `logged`, the button is for `shown`. */
    async function render(logged: UserAnswer | null, shown = logged!) {
        if (logged) {
            const { categoryId, questionId, isCorrect, answeredAt } = logged;
            TestBed.inject(Store).dispatch(
                new AnswersActions.Record({ categoryId, questionId, isCorrect, answeredAt: answeredAt! }),
            );
        }
        const fixture = TestBed.createComponent(GuessButtonComponent);
        fixture.componentRef.setInput('answer', shown);
        await fixture.whenStable();
        const page: HTMLElement = fixture.nativeElement;
        return {
            button: () => page.querySelector('button'),
            hint: () => page.querySelector('p')?.textContent,
            click: async () => {
                page.querySelector('button')!.click();
                await fixture.whenStable();
            },
        };
    }

    it('marks the answer and takes the mark back', async () => {
        const { button, hint, click } = await render(answer(Date.now()));
        expect(button()?.getAttribute('aria-pressed')).toBe('false');
        await click();
        expect(button()?.getAttribute('aria-pressed')).toBe('true');
        expect(hint()).toContain('завтра');
        await click();
        expect(button()?.getAttribute('aria-pressed')).toBe('false');
        expect(hint()).toBe('');
    });

    it('does not promise tomorrow for an old result', async () => {
        const { hint, click } = await render(answer(Date.now() - 3 * DAY));
        await click();
        expect(hint()).toContain('вже чекає');
    });

    it('is only for a correct answer that is still the latest', async () => {
        expect((await render(answer(5, false))).button()).toBeNull();
        expect((await render(answer(9), answer(5))).button()).toBeNull();
    });

    it('is not shown for old results without the time of the answer', async () => {
        expect((await render(null, answer(undefined))).button()).toBeNull();
    });
});
