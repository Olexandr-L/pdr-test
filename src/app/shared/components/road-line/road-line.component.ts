import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AnswerMark } from '@app/core/utils/test.utils';

/**
 * A run drawn as a broken road line: one dash per question. Wrong answers are also taller and
 * skipped ones hollow, so the line does not rely on colour alone.
 */
@Component({
    selector: 'app-road-line',
    host: { 'aria-hidden': 'true' },
    template: `
        @for (mark of marks(); track $index) {
            <span [class]="mark"></span>
        }
    `,
    styles: `
        :host {
            display: flex;
            align-items: center;
            gap: 4px;
            height: 12px;
        }
        span {
            flex: 1;
            min-width: 1px;
            height: 5px;
            box-sizing: border-box;
            border-radius: 1px;
        }
        .correct {
            background: var(--line-correct, var(--app-good));
        }
        .wrong {
            height: 12px;
            background: var(--line-wrong, var(--app-bad));
        }
        .empty {
            border: 1px solid var(--line-empty, var(--app-line-strong));
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoadLineComponent {
    public readonly marks = input.required<AnswerMark[]>();
}
