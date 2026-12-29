import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { UserAnswer } from '@app/core/interfaces/questions.interfaces';
import { answerKey } from '@app/core/persistence/persisted-data';
import { AnswersActions } from '@app/core/storages/answers/answers.action';
import { AnswersState, selectReviews } from '@app/core/storages/answers/answers.state';
import { Store } from '@ngxs/store';
import { IconComponent } from '../icon/icon.component';

/**
 * "Я вгадала": a lucky answer comes back for repetition like a mistake. Shown only for a correct
 * answer that is still the latest one to its question.
 */
@Component({
    selector: 'app-guess-button',
    imports: [IconComponent, MatButtonModule],
    template: `
        @if (record()) {
            <button matButton="outlined" [attr.aria-pressed]="guessed()" (click)="toggle()">
                @if (guessed()) {
                    <app-icon name="check" />
                }
                Я вгадала
            </button>
            <p role="status">{{ hint() }}</p>
        }
    `,
    styles: `
        :host {
            display: contents;
        }
        app-icon {
            --icon-size: 18px;
            margin-right: 6px;
            vertical-align: middle;
        }
        [aria-pressed='true'] {
            --mat-button-outlined-label-text-color: var(--app-good);
            --mat-button-outlined-outline-color: var(--app-good);
        }
        p {
            flex-basis: 100%;
            margin: 0 0 8px;
            font-size: 14px;
            line-height: 1.4;

            &:empty {
                display: none;
            }
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuessButtonComponent {
    private readonly store = inject(Store);
    private readonly answers = this.store.selectSignal(AnswersState.getAll);
    private readonly reviews = this.store.selectSignal(selectReviews);

    public readonly answer = input.required<UserAnswer>();

    private readonly key = computed(() => answerKey(this.answer().categoryId, this.answer().questionId));

    protected readonly record = computed(() => {
        const { isCorrect, answeredAt } = this.answer();
        const record = this.answers()[this.key()];
        return isCorrect && record?.answeredAt === answeredAt ? record : null;
    });

    protected readonly guessed = computed(() => this.record()?.guessed === true);

    protected readonly hint = computed(() => {
        const dueAt = this.guessed() ? this.reviews().get(this.key())?.dueAt : undefined;
        if (dueAt === undefined) {
            return '';
        }
        return dueAt > Date.now()
            ? 'Чесно! Питання повернеться на повторення завтра 💛'
            : 'Чесно! Питання вже чекає на повторення 💛';
    });

    protected toggle() {
        this.store.dispatch(new AnswersActions.MarkGuess(this.answer(), !this.guessed()));
    }
}
