import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TestData } from '@app/core/interfaces/questions.interfaces';
import { categories } from '@app/core/maps/categories.map';
import { selectMistakes } from '@app/core/storages/answers/answers.state';
import { answerMark, maxMistakes, summarizeTest, TEST_MODE_LABELS } from '@app/core/utils/test.utils';
import { countMistakesText } from '@app/core/utils/text.utils';
import { RoadLineComponent } from '@app/shared/components/road-line/road-line.component';
import { Store } from '@ngxs/store';

@Component({
    selector: 'app-summary',
    imports: [MatButtonModule, RouterLink, RoadLineComponent],
    templateUrl: './summary.component.html',
    styleUrl: './summary.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SummaryComponent {
    public readonly test = input.required<TestData>();

    private readonly mistakes = inject(Store).selectSignal(selectMistakes);

    public readonly summary = computed(() => summarizeTest(this.test()));
    public readonly marks = computed(() => this.test().answers.map(answerMark));
    public readonly mistakesCount = computed(() => this.mistakes().length);

    public readonly modeLabel = computed(() => TEST_MODE_LABELS[this.summary().mode]);

    public readonly categoryName = computed(() => {
        const categoryId = this.test().categoryId;
        return categories.find((category) => category.id === categoryId)?.name ?? null;
    });

    /** "3 помилки, пропущено 4. Можна не більше 2." or "Пропущено 1. Треба відповісти на всі питання." */
    public readonly details = computed(() => {
        const { mistakes, skipped, passed } = this.summary();
        const parts = [
            mistakes ? countMistakesText(mistakes) : skipped ? '' : 'Жодної помилки',
            skipped ? `пропущено ${skipped}` : '',
        ].filter(Boolean);
        const text = parts.join(', ');
        const sentence = `${text[0].toUpperCase()}${text.slice(1)}.`;

        if (passed !== false) {
            return sentence;
        }
        const allowed = maxMistakes(this.test().questions.length);
        if (mistakes <= allowed) {
            return `${sentence} Треба відповісти на всі питання.`;
        }
        return allowed ? `${sentence} Можна не більше ${allowed}.` : `${sentence} Тут помилятися не можна.`;
    });

    public readonly retry = computed(() => {
        const { categoryId } = this.test();
        switch (this.summary().mode) {
            case 'exam':
                return { label: 'Новий іспит', link: '/test' };
            case 'categoryExam':
                return { label: 'Новий іспит', link: `/test/${categoryId}` };
            case 'learning':
                return categoryId === undefined
                    ? { label: 'До тем', link: '/category-list' }
                    : { label: 'Пройти тему ще раз', link: `/category/${categoryId}` };
            case 'mistakes':
            case 'daily':
                return { label: 'На головну', link: '/' };
        }
    });
}
