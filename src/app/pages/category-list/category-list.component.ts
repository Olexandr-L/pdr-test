import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { categories } from '@app/core/maps/categories.map';
import { selectTopicStats } from '@app/core/storages/answers/answers.state';
import { ProgressState } from '@app/core/storages/progress/progress.state';
import { QuestionsActions } from '@app/core/storages/questions/questions.action';
import { QuestionsState } from '@app/core/storages/questions/questions.state';
import { isAnswered } from '@app/core/utils/test.utils';
import { countMistakesText, countQuestions } from '@app/core/utils/text.utils';
import { SearchFieldComponent } from '@app/shared/components/search-field/search-field.component';
import { Store } from '@ngxs/store';

/** For the search: case and the kind of apostrophe do not matter. */
const normalize = (text: string) => text.toLocaleLowerCase('uk-UA').replace(/[ʼ’`]/g, "'").trim();

@Component({
    selector: 'app-category-list',
    imports: [MatButtonModule, RouterLink, SearchFieldComponent],
    templateUrl: './category-list.component.html',
    styleUrl: './category-list.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryListComponent {
    private readonly store = inject(Store);

    private readonly progress = this.store.selectSignal(ProgressState.getAll);
    private readonly stats = this.store.selectSignal(selectTopicStats);
    private readonly questions = this.store.selectSignal(QuestionsState.getAll);

    public readonly query = signal('');

    /** Questions per topic; empty until they are loaded. */
    private readonly totals = computed(() => {
        const totals = new Map<number, number>();
        this.questions().forEach(({ category }) => totals.set(category, (totals.get(category) ?? 0) + 1));
        return totals;
    });

    private readonly topics = computed(() =>
        categories.map(({ id, name }) => {
            const progress = this.progress()[id];
            const { correct = 0, mistakes = 0 } = this.stats()[id] ?? {};
            const total = this.totals().get(id) ?? 0;

            return {
                id,
                name,
                total,
                totalText: countQuestions(total),
                correct,
                mistakes,
                mistakesText: countMistakesText(mistakes),
                position: progress
                    ? `${progress.answers.filter(isAnswered).length} з ${progress.questionIds.length}`
                    : null,
                updatedAt: progress?.updatedAt ?? 0,
            };
        }),
    );

    public readonly total = computed(() => this.questions().length);
    public readonly known = computed(() => this.topics().reduce((sum, { correct }) => sum + correct, 0));

    /** Unfinished topics first, the latest on top; a search looks through all of them at once. */
    public readonly groups = computed(() => {
        const query = normalize(this.query());
        const topics = this.topics();

        const groups = query
            ? [{ title: 'Знайдено', topics: topics.filter(({ name }) => normalize(name).includes(query)) }]
            : [
                  {
                      title: 'Продовжити',
                      topics: topics.filter(({ position }) => position).sort((a, b) => b.updatedAt - a.updatedAt),
                  },
                  { title: 'Усі теми', topics: topics.filter(({ position }) => !position) },
              ];

        return groups.filter(({ topics }) => topics.length);
    });

    constructor() {
        // For the question counts; the topic opened next then starts without waiting.
        this.store.dispatch(new QuestionsActions.Load());
    }
}
