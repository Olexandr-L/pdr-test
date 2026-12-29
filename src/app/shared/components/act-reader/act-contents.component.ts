import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    model,
    output,
    viewChild,
} from '@angular/core';
import { ActHit, ActSection, searchPatterns } from '@app/core/utils/act-text.utils';
import { count } from '@app/core/utils/text.utils';
import { SearchFieldComponent } from '../search-field/search-field.component';
import { SearchHitComponent } from '../search-hit/search-hit.component';

/** A common word is in hundreds of paragraphs: nobody scrolls that far. */
const MAX_HITS = 60;

/** Side panel of the act reader: the contents, or the found paragraphs while something is typed. */
@Component({
    selector: 'app-act-contents',
    imports: [SearchFieldComponent, SearchHitComponent],
    template: `
        <app-search-field label="Слово або номер пункту" [(query)]="query" (keydown.enter)="firstOpen.emit()" />
        <p class="status" role="status">{{ status() }}</p>

        <nav #list aria-label="Зміст">
            @if (searching()) {
                @for (hit of shown(); track hit.index) {
                    <button class="hit" [attr.aria-current]="hit.index === picked() ? 'true' : null" (click)="hitOpen.emit(hit.index)">
                        <app-search-hit [hit]="hit" />
                    </button>
                }
            } @else {
                @for (section of sections(); track section.index) {
                    <button class="section" [class.sub]="section.level === 2 && nested()"
                        [attr.aria-current]="section.index === current() ? 'location' : null" (click)="sectionOpen.emit(section.index)">
                        @if (section.num) {
                            <span class="num">{{ section.num }}</span>
                        }
                        <span class="title">{{ section.title }}</span>
                    </button>
                }
            }
        </nav>
    `,
    styles: `
        :host {
            display: flex;
            flex-direction: column;
            min-height: 0;
            padding-top: 16px;
            background: var(--app-surface);
        }
        app-search-field {
            margin: 0 16px;
        }
        .status {
            margin: 10px 20px;
            font-size: 14px;
            line-height: 1.4;
            color: var(--app-ink-soft);

            &:empty {
                margin: 6px;
            }
        }
        nav {
            position: relative;
            flex: 1;
            min-height: 0;
            overflow-y: auto;
            overscroll-behavior: contain;
            padding: 0 8px calc(16px + env(safe-area-inset-bottom));
        }
        button {
            display: block;
            width: 100%;
            min-height: 44px;
            padding: 10px 12px;
            border: 0;
            border-radius: 10px;
            background: none;
            color: var(--app-ink);
            font: 500 15px/1.4 'Manrope', sans-serif;
            text-align: left;
            cursor: pointer;

            &:hover {
                background: var(--app-surface-dim);
            }

            &:focus-visible {
                outline-offset: -3px;
            }

            &[aria-current] {
                background: var(--mat-sys-secondary-container);
            }
        }
        .section {
            display: flex;
            gap: 10px;

            &[aria-current] {
                font-weight: 700;
            }
        }
        .sub {
            padding-left: 24px;
        }
        .num {
            flex-shrink: 0;
            min-width: 22px;
            font-weight: 800;
            font-variant-numeric: tabular-nums;
        }
        /* Some articles have a whole paragraph for a title. */
        .title {
            display: -webkit-box;
            overflow: hidden;
            -webkit-box-orient: vertical;
            -webkit-line-clamp: 3;
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActContentsComponent {
    private readonly field = viewChild.required(SearchFieldComponent);
    private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

    public readonly sections = input.required<ActSection[]>();
    public readonly hits = input.required<ActHit[]>();
    /** Heading that is being read. */
    public readonly current = input.required<number | null>();
    /** Found paragraph opened last. */
    public readonly picked = input.required<number | null>();
    public readonly query = model.required<string>();

    public readonly sectionOpen = output<number>();
    public readonly hitOpen = output<number>();
    /** Enter in the search. Without the index: `hits` may still be from the previous letter. */
    public readonly firstOpen = output<void>();

    protected readonly searching = computed(() => searchPatterns(this.query()).length > 0);
    protected readonly shown = computed(() => this.hits().slice(0, MAX_HITS));
    /** Some acts have only articles: there is nothing to indent them under. */
    protected readonly nested = computed(() => this.sections().some(({ level }) => level === 1));

    protected readonly status = computed(() => {
        const total = this.hits().length;
        if (!this.searching()) {
            return '';
        }
        if (!total) {
            return 'Нічого не знайдено. Спробуй інше слово або менше слів.';
        }
        const found = `Знайдено ${count(total, 'місце', 'місця', 'місць')}`;
        return total > MAX_HITS ? `${found}, показано перші ${MAX_HITS}. Додай ще слово.` : `${found}.`;
    });

    constructor() {
        // The highlighted section stays in sight while the text is scrolled.
        afterRenderEffect(() => {
            this.current();
            if (!this.searching()) {
                this.revealCurrent();
            }
        });
        // New results are read from the top.
        afterRenderEffect(() => {
            this.hits();
            if (this.searching()) {
                this.list().nativeElement.scrollTop = 0;
            }
        });
    }

    public focusSearch() {
        this.field().focus();
    }

    public focusCurrent() {
        const buttons = this.host.nativeElement;
        buttons.querySelector<HTMLElement>('nav [aria-current], nav button')?.focus({ preventScroll: true });
    }

    /** Scrolls only the list (unlike scrollIntoView). */
    private revealCurrent() {
        const list = this.list().nativeElement;
        const item = list.querySelector<HTMLElement>('[aria-current]');
        if (!item) {
            return;
        }
        const top = item.offsetTop - list.scrollTop;
        if (top < 0 || top + item.offsetHeight > list.clientHeight) {
            list.scrollTop = item.offsetTop - (list.clientHeight - item.offsetHeight) / 2;
        }
    }
}
