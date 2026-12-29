import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    input,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import {
    QuestionOptionsKeys,
    QuestionWithCategory,
    UserAnswer,
} from '@app/core/interfaces/questions.interfaces';
import { questionImage } from '@app/core/utils/image.utils';
import { isAnswered } from '@app/core/utils/test.utils';
import { AnswerOptionComponent, AnswerOptionView } from '../answer-option/answer-option.component';
import { ExplanationComponent } from '../explanation/explanation.component';
import { GuessButtonComponent } from '../guess-button/guess-button.component';
import { IconComponent } from '../icon/icon.component';
import { ImageDialogComponent } from '../image-dialog/image-dialog.component';

const OPTION_KEYS: QuestionOptionsKeys[] = ['1', '2', '3', '4', '5'];

@Component({
    selector: 'app-question-card',
    imports: [AnswerOptionComponent, ExplanationComponent, GuessButtonComponent, IconComponent, MatButtonModule],
    templateUrl: './question-card.component.html',
    styleUrl: './question-card.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionCardComponent {
    private readonly dialog = inject(MatDialog);
    private readonly injector = inject(Injector);
    private readonly verdict = viewChild<ElementRef<HTMLElement>>('verdict');

    public readonly question = input.required<QuestionWithCategory | null>();
    public readonly answer = input.required<UserAnswer | null>();
    /** false in an exam: the selected option is only highlighted, without "correct/incorrect". */
    public readonly reveal = input<boolean>(true);
    /** Result review: answering is disabled, the correct answer is shown even for skipped questions. */
    public readonly readonly = input<boolean>(false);
    /** Show the explanation block once the question is answered (always in read-only mode). */
    public readonly explain = input<boolean>(false);

    public readonly setAnswer = output<number>();

    private readonly isAnswered = computed(() => isAnswered(this.answer()));

    public readonly showExplanation = computed(() => this.explain() && (this.isAnswered() || this.readonly()));

    public readonly status = computed(() => {
        if (!this.isAnswered()) {
            return 'Питання пропущено';
        }
        return this.answer()?.isCorrect ? 'Правильно' : 'Неправильно';
    });

    public readonly imageSrc = computed(() => {
        const question = this.question();
        return question && questionImage(question);
    });

    /** The picture that could not be loaded, usually without internet. */
    protected readonly failedImage = signal<string | null>(null);

    /** Read out by a screen reader right after answering. */
    protected readonly announcement = computed(() => {
        if (!this.showExplanation() || this.readonly()) {
            return '';
        }
        const correct = this.options().find((option) => option.number === this.question()?.answer);
        return this.answer()?.isCorrect || !correct
            ? this.status()
            : `${this.status()}. Правильна відповідь: ${correct.number}. ${correct.text}`;
    });

    public readonly options = computed<AnswerOptionView[]>(() => {
        const question = this.question();
        if (!question) {
            return [];
        }

        return OPTION_KEYS.flatMap((key) => {
            const text = question[key];
            return text ? [{ number: Number(key), text }] : [];
        });
    });

    /** Brings the start of the explanation on screen if it is below the fold; the answers stay visible. */
    public revealExplanation() {
        afterNextRender(
            () => this.verdict()?.nativeElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
            { injector: this.injector },
        );
    }

    protected openImage(src: string) {
        this.dialog.open(ImageDialogComponent, {
            data: src,
            width: '1100px',
            maxWidth: '96vw',
            panelClass: 'image-pane',
            ariaLabel: 'Ілюстрація до питання',
        });
    }
}
