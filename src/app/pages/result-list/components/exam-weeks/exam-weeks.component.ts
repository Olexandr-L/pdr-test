import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ExamWeek } from '@app/core/utils/readiness-history.utils';

/** Full exams by week: how many were taken, and how many of them passed. */
@Component({
    selector: 'app-exam-weeks',
    imports: [DatePipe],
    template: `
        <h2>Іспити по тижнях</h2>
        <p class="legend">
            <span class="key passed"></span>Складено
            <span class="key"></span>Не складено
        </p>
        <ul>
            @for (week of bars(); track week.from) {
                <li [title]="week.title">
                    <span class="sr-only">{{ week.from | date: 'd MMMM' }} – {{ week.to | date: 'd MMMM' }}: {{ week.title }}</span>
                    <span class="column" aria-hidden="true">
                        @if (week.total) {
                            <span class="number">{{ week.passed }}/{{ week.total }}</span>
                            @if (week.total > week.passed) {
                                <span class="part" [style.flex-basis.%]="week.failedHeight"></span>
                            }
                            @if (week.passed) {
                                <span class="part passed" [style.flex-basis.%]="week.passedHeight"></span>
                            }
                        }
                    </span>
                    <span class="date" aria-hidden="true">{{ week.from | date: 'dd.MM' }}</span>
                </li>
            }
        </ul>
    `,
    styleUrl: './exam-weeks.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExamWeeksComponent {
    /** Oldest first. */
    public readonly weeks = input.required<ExamWeek[]>();

    protected readonly bars = computed(() => {
        const weeks = this.weeks();
        const most = Math.max(1, ...weeks.map(({ total }) => total));
        /** The rest of the height is for the number above the highest column. */
        const height = (count: number) => (count / most) * 82;
        return weeks.map((week) => ({
            ...week,
            passedHeight: height(week.passed),
            failedHeight: height(week.total - week.passed),
            title: week.total ? `складено ${week.passed} з ${week.total}` : 'без іспитів',
        }));
    });
}
