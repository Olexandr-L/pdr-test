import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import type { ReadinessPoint } from '@app/core/utils/readiness-history.utils';
import { toPercent } from '@app/core/utils/readiness.utils';

/** How the chance to pass the exam changed over the days. */
@Component({
    selector: 'app-readiness-chart',
    imports: [DatePipe],
    templateUrl: './readiness-chart.component.html',
    styleUrl: './readiness-chart.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadinessChartComponent {
    /** Oldest first; null until the questions are loaded. */
    public readonly points = input.required<ReadinessPoint[] | null>();

    /** `x` and `y` are percents of the plot, from the top left corner. */
    protected readonly marks = computed(() => {
        const points = this.points() ?? [];
        const first = points[0]?.at ?? 0;
        const span = (points.at(-1)?.at ?? 0) - first;
        return points.map(({ at, chance }) => {
            const percent = toPercent(chance);
            return { at, percent, x: span ? ((at - first) / span) * 100 : 0, y: 100 - percent };
        });
    });

    protected readonly line = computed(() => this.marks().map(({ x, y }) => `${x},${y}`).join(' '));
    protected readonly newestFirst = computed(() => [...this.marks()].reverse());

    /** The day under the pointer; the last one until another is chosen. */
    protected readonly index = linkedSignal(() => this.marks().length - 1);
    protected readonly selected = computed(() => this.marks()[this.index()]);

    protected readonly hint = computed(() => {
        if (!this.points()) {
            return 'Графік зʼявиться, коли завантажаться всі питання';
        }
        return this.marks().length < 2
            ? 'Графік зʼявиться, коли буде оцінка хоча б за два дні. Скільки відповідей ще треба, видно на головній.'
            : 'Приблизний шанс скласти, на кінець дня';
    });

    protected onPointer(event: PointerEvent) {
        const { left, width } = (event.currentTarget as HTMLElement).getBoundingClientRect();
        const x = ((event.clientX - left) / width) * 100;
        const marks = this.marks();
        this.index.set(
            marks.reduce((best, mark, i) => (Math.abs(mark.x - x) < Math.abs(marks[best].x - x) ? i : best), 0),
        );
    }

    /** A lifted finger "leaves" too, but the day it picked must stay to be read. */
    protected onLeave({ pointerType }: PointerEvent) {
        if (pointerType === 'mouse') {
            this.index.set(this.marks().length - 1);
        }
    }

    protected onKey(event: KeyboardEvent) {
        const last = this.marks().length - 1;
        const steps: Record<string, number> = {
            ArrowLeft: this.index() - 1,
            ArrowDown: this.index() - 1,
            ArrowRight: this.index() + 1,
            ArrowUp: this.index() + 1,
            Home: 0,
            End: last,
        };
        if (event.key in steps) {
            event.preventDefault();
            this.index.set(Math.min(last, Math.max(0, steps[event.key])));
        }
    }
}
