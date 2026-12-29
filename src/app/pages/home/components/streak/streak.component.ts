import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Streak } from '@app/core/utils/streak.utils';
import { count } from '@app/core/utils/text.utils';
import { IconComponent } from '@app/shared/components/icon/icon.component';

/** Days in a row with at least one answer, and the last seven days. */
@Component({
    selector: 'app-streak',
    imports: [DatePipe, IconComponent],
    template: `
        <app-icon name="flame" [class.on]="streak().doneToday" />
        <div class="text">
            <h2>{{ title() }}</h2>
            <p>{{ hint() }}</p>
        </div>
        <ul aria-label="Останні сім днів">
            @for (day of streak().week; track day.at) {
                <li [class.done]="day.done" [class.today]="day.today">
                    <span class="day" aria-hidden="true">{{ day.at | date: 'EEEEEE' }}</span>
                    <span class="mark">
                        @if (day.done) {
                            <app-icon name="check" />
                        }
                    </span>
                    <span class="sr-only">{{ day.at | date: 'EEEE' }}: {{ day.done ? 'є відповіді' : 'без відповідей' }}</span>
                </li>
            }
        </ul>
    `,
    styleUrl: './streak.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StreakComponent {
    public readonly streak = input.required<Streak>();

    protected readonly title = computed(() => {
        const { current } = this.streak();
        return current ? `${count(current, 'день', 'дні', 'днів')} поспіль` : 'Серія днів';
    });

    protected readonly hint = computed(() => {
        const { current, best, doneToday } = this.streak();
        if (!doneToday) {
            return current
                ? 'Дай сьогодні хоча б одну відповідь, щоб не перервати серію'
                : 'Щоб почати, дай сьогодні хоча б одну відповідь';
        }
        return best > current ? `Сьогодні зараховано. Рекорд: ${count(best, 'день', 'дні', 'днів')}` : 'Сьогодні зараховано 🌞';
    });
}
