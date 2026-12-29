import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    output,
    signal,
    viewChildren,
} from '@angular/core';
import { UserAnswer } from '@app/core/interfaces/questions.interfaces';
import { answerMark, AnswerMark } from '@app/core/utils/test.utils';

/** How far (px) the mouse must move before a press turns into a drag instead of a click. */
const DRAG_THRESHOLD = 5;

const STATE_LABELS: Record<AnswerMark, string> = { correct: 'правильно', wrong: 'помилка', empty: 'без відповіді' };

/** What a screen reader says for a question number; in an exam (`reveal` is false) without the outcome. */
export function questionLabel(index: number, answer: UserAnswer | undefined, reveal: boolean): string {
    const mark = answerMark(answer);
    return `Питання ${index + 1}, ${!reveal && mark !== 'empty' ? 'є відповідь' : STATE_LABELS[mark]}`;
}

@Component({
    selector: 'app-question-switcher',
    templateUrl: './question-switcher.component.html',
    styleUrl: './question-switcher.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class.dragging]': 'dragging()',
        '(pointerdown)': 'onPointerDown($event)',
        '(pointermove)': 'onPointerMove($event)',
        '(pointerup)': 'onPointerUp($event)',
        '(pointercancel)': 'onPointerUp($event)',
        '(wheel)': 'onWheel($event)',
    },
})
export class QuestionSwitcherComponent {
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly items = viewChildren('item', { read: ElementRef });

    public readonly answers = input.required<UserAnswer[]>();
    public readonly currentQuestionIndex = input.required<number>();
    /** false in an exam: show only "answered / not yet", without the green/red fill. */
    public readonly reveal = input<boolean>(true);

    /** Show only these questions (indexes in `answers`); null shows all. */
    public readonly only = input<number[] | null>(null);

    public readonly setQuestionIndex = output<number>();

    protected readonly visible = computed(() => this.only() ?? this.answers().map((_, index) => index));

    protected readonly dragging = signal(false);

    /** The first scroll is instant (no animation on page open), the following ones are smooth. */
    private initialScrollDone = false;
    /** Mouse drag state; touch screens use native swipe scrolling. */
    private dragStart: { pointerId: number; x: number; scrollLeft: number } | null = null;
    /** Set after a drag so the click that follows mouseup does not switch the question. */
    private suppressClick = false;

    constructor() {
        // Keep the current question centered in the row.
        afterRenderEffect(() => {
            const item: HTMLElement | undefined = this.items()[this.visible().indexOf(this.currentQuestionIndex())]?.nativeElement;
            if (item) {
                this.scrollToCenter(item);
            }
        });

        // Swallow the click right after a drag, before it reaches the button.
        this.host.nativeElement.addEventListener(
            'click',
            (event) => {
                if (this.suppressClick) {
                    event.stopPropagation();
                    event.preventDefault();
                    this.suppressClick = false;
                }
            },
            { capture: true },
        );
    }

    protected state(index: number): string {
        const mark = answerMark(this.answers()[index]);
        return !this.reveal() && mark !== 'empty' ? 'answered' : mark;
    }

    protected label(index: number): string {
        return questionLabel(index, this.answers()[index], this.reveal());
    }

    protected onPointerDown(event: PointerEvent) {
        if (event.pointerType !== 'mouse' || event.button !== 0) {
            return;
        }
        this.suppressClick = false;
        this.dragStart = { pointerId: event.pointerId, x: event.clientX, scrollLeft: this.host.nativeElement.scrollLeft };
    }

    protected onPointerMove(event: PointerEvent) {
        if (!this.dragStart || event.pointerId !== this.dragStart.pointerId) {
            return;
        }
        // The button was released outside the row before the drag started.
        if (!(event.buttons & 1)) {
            this.dragStart = null;
            return;
        }
        const container = this.host.nativeElement;
        const dx = event.clientX - this.dragStart.x;

        if (!this.dragging()) {
            if (Math.abs(dx) < DRAG_THRESHOLD) {
                return;
            }
            this.dragging.set(true);
            container.setPointerCapture(event.pointerId);
        }
        container.scrollLeft = this.dragStart.scrollLeft - dx;
    }

    protected onPointerUp(event: PointerEvent) {
        if (!this.dragStart || event.pointerId !== this.dragStart.pointerId) {
            return;
        }
        if (this.dragging()) {
            this.suppressClick = true;
            this.dragging.set(false);
        }
        this.dragStart = null;
    }

    /** A vertical mouse wheel scrolls the row horizontally; at the row's edges the page scrolls as usual. */
    protected onWheel(event: WheelEvent) {
        const container = this.host.nativeElement;
        if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || container.scrollWidth <= container.clientWidth) {
            return;
        }
        const maxScroll = container.scrollWidth - container.clientWidth;
        const atStart = container.scrollLeft <= 0 && event.deltaY < 0;
        const atEnd = container.scrollLeft >= maxScroll - 1 && event.deltaY > 0;
        if (atStart || atEnd) {
            return;
        }
        event.preventDefault();
        container.scrollLeft += event.deltaY;
    }

    /** Scrolls only the row horizontally (unlike scrollIntoView, the page itself never moves). */
    private scrollToCenter(item: HTMLElement) {
        const container = this.host.nativeElement;
        if (container.scrollWidth <= container.clientWidth) {
            return;
        }

        const containerRect = container.getBoundingClientRect();
        const itemRect = item.getBoundingClientRect();
        const left =
            container.scrollLeft + (itemRect.left - containerRect.left) - (container.clientWidth - itemRect.width) / 2;

        container.scrollTo({ left, behavior: this.initialScrollDone ? 'smooth' : 'instant' });
        this.initialScrollDone = true;
    }
}
