import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActText } from '@app/core/interfaces/acts.interfaces';
import { ActInfo, acts } from '@app/core/maps/acts.map';
import { ActReaderService, ActTarget } from '@app/core/services/act-reader.service';
import { ActsService } from '@app/core/services/acts.service';
import { searchAct, searchPatterns, sectionsOf } from '@app/core/utils/act-text.utils';
import { count } from '@app/core/utils/text.utils';
import { IconComponent } from '@app/shared/components/icon/icon.component';
import { SearchFieldComponent } from '@app/shared/components/search-field/search-field.component';
import { SearchHitComponent } from '@app/shared/components/search-hit/search-hit.component';

/** Results per act; the rest are one tap away, in the act itself. */
const HITS_PER_ACT = 4;

/** All acts the questions refer to: a search in all of them, and shortcuts into the traffic rules. */
@Component({
    selector: 'app-act-list',
    imports: [IconComponent, MatButtonModule, SearchFieldComponent, SearchHitComponent],
    templateUrl: './act-list.component.html',
    styleUrl: './act-list.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActListComponent {
    private readonly reader = inject(ActReaderService);
    private readonly actsService = inject(ActsService);
    private readonly destroyRef = inject(DestroyRef);

    protected readonly acts = acts;
    protected readonly placeholders = Array.from({ length: 10 }, (_, index) => index);

    private readonly pdr = signal<ActText | null>(null);
    /** Without the text there are no shortcuts, but the list of acts still works. */
    protected readonly failed = signal(false);

    private readonly contents = computed(() => {
        const text = this.pdr();
        return text ? sectionsOf(text) : [];
    });
    protected readonly sections = computed(() => this.contents().filter(({ level }) => level === 1));

    /** Groups of signs and markings, each with its first picture. */
    protected readonly signs = computed(() => {
        const blocks = this.pdr()?.blocks ?? [];
        return this.contents().flatMap(({ index, level, title }) => {
            const image = blocks.slice(index + 1).find(({ images }) => images)?.images?.[0].src;
            return level === 2 && image ? [{ index, image, title: title.replace(/ \(.*\)$/, '') }] : [];
        });
    });

    protected readonly query = signal('');
    protected readonly searching = computed(() => searchPatterns(this.query()).length > 0);

    private readonly texts = signal<{ act: ActInfo; text: ActText | null }[] | null>(null);
    private loading = false;

    protected readonly results = computed(() =>
        (this.texts() ?? []).flatMap(({ act, text }) => {
            const hits = text ? searchAct(text, this.query()) : [];
            return hits.length ? [{ act, total: hits.length, hits: hits.slice(0, HITS_PER_ACT) }] : [];
        }),
    );

    protected readonly status = computed(() => {
        const texts = this.texts();
        if (!texts) {
            return 'Завантажую тексти…';
        }
        const missing = texts.some(({ text }) => !text) ? ' Частина текстів не завантажилась, перевір інтернет.' : '';
        const total = this.results().reduce((sum, group) => sum + group.total, 0);
        return total
            ? `Знайдено ${count(total, 'місце', 'місця', 'місць')}.${missing}`
            : `Нічого не знайдено. Спробуй інше слово або менше слів.${missing}`;
    });

    constructor() {
        this.actsService
            .load(acts.find(({ doc }) => doc === 'pdr')!)
            .pipe(takeUntilDestroyed())
            .subscribe({ next: (text) => this.pdr.set(text), error: () => this.failed.set(true) });
    }

    /** The other acts are needed only for the search. */
    protected loadAll() {
        if (this.loading || this.texts()?.every(({ text }) => text)) {
            return;
        }
        this.loading = true;
        this.actsService
            .loadAll()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((texts) => {
                this.texts.set(texts);
                this.loading = false;
            });
    }

    protected open(doc: string, target?: ActTarget) {
        this.reader.open(doc, target);
    }
}
