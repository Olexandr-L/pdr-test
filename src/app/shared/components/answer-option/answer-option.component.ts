import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { UserAnswer } from '@app/core/interfaces/questions.interfaces';
import { isAnswered } from '@app/core/utils/test.utils';
import { IconComponent } from '../icon/icon.component';

export interface AnswerOptionView {
    /** Option number (1-based); this is what is stored as answerIndex. */
    number: number;
    text: string;
}

type OptionState = 'correct' | 'incorrect' | 'help' | 'selected' | '';

const STATE_LABELS: Record<OptionState, string> = {
    correct: 'Твоя відповідь, правильно',
    incorrect: 'Твоя відповідь',
    help: 'Правильна відповідь',
    selected: 'Твоя відповідь',
    '': '',
};

@Component({
    selector: 'app-answer-option',
    imports: [IconComponent],
    templateUrl: './answer-option.component.html',
    styleUrl: './answer-option.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnswerOptionComponent {
    public readonly option = input.required<AnswerOptionView>();
    public readonly correctNumber = input.required<number | null>();
    public readonly answer = input.required<UserAnswer | null>();
    public readonly reveal = input<boolean>(true);
    public readonly readonly = input<boolean>(false);

    public readonly choose = output<number>();

    private readonly isAnswered = computed(() => isAnswered(this.answer()));

    public readonly isDisabled = computed(() => this.readonly() || this.isAnswered());

    public readonly state = computed<OptionState>(() => {
        const answer = this.answer();
        const number = this.option().number;
        const isSelected = this.isAnswered() && answer?.answerIndex === number;

        if (!this.reveal()) {
            return isSelected ? 'selected' : '';
        }
        if (isSelected) {
            return answer?.isCorrect ? 'correct' : 'incorrect';
        }
        if ((this.isAnswered() || this.readonly()) && this.correctNumber() === number) {
            return 'help';
        }
        return '';
    });

    protected readonly stateLabel = computed(() => STATE_LABELS[this.state()]);

    /** aria-disabled instead of disabled: the keyboard focus stays where it was after answering. */
    protected onClick() {
        if (!this.isDisabled()) {
            this.choose.emit(this.option().number);
        }
    }
}
