import {
    afterNextRender,
    afterRenderEffect,
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    signal,
    viewChild,
} from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { ActText } from '@app/core/interfaces/acts.interfaces';
import { ActInfo } from '@app/core/maps/acts.map';
import { ActReaderService } from '@app/core/services/act-reader.service';
import { ActsService } from '@app/core/services/acts.service';
import { RulesService } from '@app/core/services/rules.service';
import { refsOf } from '@app/core/utils/act-refs.utils';
import { anyWord, searchAct, searchPatterns, sectionsOf, splitLine } from '@app/core/utils/act-text.utils';
import { map } from 'rxjs';
import { IconComponent } from '../icon/icon.component';
import { ActContentsComponent } from './act-contents.component';

export interface ActReaderData {
    act: ActInfo;
    /** Opened over a question: offers the way back to it. */
    fromQuestion: boolean;
    /** Entry key from the rule dictionary; null when the act was not opened at a rule. */
    rule: string | null;
    /** Block to open at. */
    at: number | null;
    query: string;
}

/** Name of the CSS highlight, see styles.scss. */
const HIGHLIGHT = 'act-search';

/** Full text of an act with its contents and search; opened from an explanation, it scrolls to the rule and marks it. */
@Component({
    selector: 'app-act-reader',
    imports: [DatePipe, MatButtonModule, IconComponent, ActContentsComponent],
    templateUrl: './act-reader.component.html',
    styleUrl: './act-reader.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { '(keydown.escape)': 'onEscape($event)' },
})
export class ActReaderComponent {
    private readonly acts = inject(ActsService);
    private readonly rules = inject(RulesService);
    private readonly reader = inject(ActReaderService);
    private readonly injector = inject(Injector);
    private readonly changeDetector = inject(ChangeDetectorRef);
    private readonly data = inject<ActReaderData>(MAT_DIALOG_DATA);
    private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
    private readonly panel = viewChild(ActContentsComponent);

    protected readonly act = this.data.act;
    protected readonly fromQuestion = this.data.fromQuestion;

    protected readonly text = signal<ActText | null>(null);
    protected readonly failed = signal(false);

    /** There is room for the contents next to the text; otherwise they open over it. */
    protected readonly wide = toSignal(
        inject(BreakpointObserver)
            .observe('(min-width: 900px)')
            .pipe(map(({ matches }) => matches)),
        { requireSync: true },
    );
    private readonly panelOpen = signal(false);
    protected readonly covered = computed(() => this.panelOpen() && !this.wide());

    private readonly refs = computed(() => {
        const text = this.text();
        return text && refsOf(text);
    });

    protected readonly lines = computed(() =>
        (this.text()?.blocks ?? []).map((block, index) => {
            const { kind, lead, text } = block.level ? { kind: '', lead: '', text: block.text } : splitLine(block.text);
            return {
                kind,
                lead,
                parts: block.level ? [] : this.partsOf(index, block.text.length - text.length),
                text: block.text,
                level: block.level,
                images: block.images,
            };
        }),
    );

    /** Places left through references, to go back to; the last one is offered. */
    private readonly trail = signal<{ block: number; scrollTop: number; picked: number | null; link: HTMLElement }[]>([]);
    protected readonly backLabel = computed(() => {
        const last = this.trail().at(-1);
        return last ? `Назад до ${this.refs()?.name(last.block) ?? 'попереднього місця'}` : '';
    });

    protected readonly sections = computed(() => {
        const text = this.text();
        return text ? sectionsOf(text) : [];
    });
    /** Heading above the first visible line. */
    protected readonly current = signal<number | null>(null);
    protected readonly currentTitle = computed(() => {
        const section = this.sections().find(({ index }) => index === this.current());
        return section ? [section.num, section.title].filter(Boolean).join('. ') : '';
    });

    protected readonly query = signal(this.data.query);
    protected readonly hits = computed(() => {
        const text = this.text();
        return text ? searchAct(text, this.query()) : [];
    });
    /** Paragraph opened from the search. */
    protected readonly picked = signal<number | null>(null);

    /** The excerpt knows its paragraph on the Rada site. */
    private readonly rule = computed(() =>
        this.data.rule === null ? null : this.rules.find(this.act.doc, this.data.rule),
    );

    /** [first, last] block to mark: the found paragraph or the rule. */
    private readonly marked = computed<[number, number] | null>(() => {
        const picked = this.picked();
        if (picked !== null) {
            return [picked, picked];
        }
        return this.data.rule === null ? null : (this.text()?.rules[this.data.rule] ?? null);
    });

    protected readonly officialUrl = computed(() => {
        const rule = this.rule();
        return rule ? `${this.act.url}#${rule.anchor}` : this.act.url;
    });

    constructor() {
        this.rules.load();
        this.load();

        // The place the act was opened at.
        effect(() => {
            const text = this.text();
            const { rule, at } = this.data;
            if (!text) {
                return;
            }
            const start = rule === null ? at : text.rules[rule]?.[0];
            const block = start == null ? undefined : text.blocks[start];
            if (start != null && block) {
                if (rule === null && !block.level) {
                    this.picked.set(start);
                }
                this.scrollTo(start);
            }
        });

        this.trackSection();
        this.highlightMatches();
    }

    protected isMarked(index: number): boolean {
        const marked = this.marked();
        return marked !== null && index >= marked[0] && index <= marked[1];
    }

    protected load() {
        this.failed.set(false);
        this.acts.load(this.act).subscribe({
            next: (text) => this.text.set(text),
            error: () => this.failed.set(true),
        });
    }

    protected openPanel(search: boolean) {
        this.panelOpen.set(true);
        // Rendered and focused in the same tap: a hidden field takes no focus, and iOS shows the keyboard only then.
        this.changeDetector.detectChanges();
        if (search) {
            this.panel()?.focusSearch();
        } else {
            this.panel()?.focusCurrent();
        }
    }

    protected follow(event: MouseEvent, from: number, to: number) {
        // The browser opens a new tab or window itself.
        if (event.ctrlKey || event.metaKey || event.shiftKey) {
            return;
        }
        event.preventDefault();
        this.trail.update((trail) => [
            ...trail,
            {
                block: from,
                scrollTop: this.content().nativeElement.scrollTop,
                picked: this.picked(),
                link: event.currentTarget as HTMLElement,
            },
        ]);
        this.picked.set(to);
        this.scrollTo(to);
        this.focusText();
    }

    /** Exactly to where the reference was followed. */
    protected returnBack() {
        const last = this.trail().at(-1);
        if (!last) {
            return;
        }
        this.trail.update((trail) => trail.slice(0, -1));
        this.picked.set(last.picked);
        this.content().nativeElement.scrollTo({ top: last.scrollTop, behavior: 'instant' });
        last.link.focus({ preventScroll: true });
    }

    protected goToSection(index: number) {
        this.goTo(index);
    }

    protected goToHit(index: number) {
        this.picked.set(index);
        this.goTo(index);
    }

    protected goToFirstHit() {
        const [first] = this.hits();
        if (first) {
            this.goToHit(first.index);
        }
    }

    /** The arrow first closes the contents, then the act. */
    protected back() {
        if (this.covered()) {
            this.closePanel();
        } else {
            this.reader.close();
        }
    }

    protected close() {
        this.reader.close();
    }

    /** Escape goes one step back at a time; the last one, closing the act, is up to ActReaderService. */
    protected onEscape(event: Event) {
        const inSearch = event.target instanceof HTMLInputElement && this.query();
        if (!inSearch && !this.covered()) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (inSearch) {
            this.query.set('');
        } else {
            this.closePanel();
        }
    }

    protected closePanel() {
        this.panelOpen.set(false);
        this.focusText();
    }

    /** Text of a block, with addresses and tooltips for its references. */
    private partsOf(index: number, from: number) {
        return this.reader.withLinks(this.text()!, this.refs()!.split(index, from));
    }

    private goTo(index: number) {
        // A new place chosen on purpose: the way back is no longer of use.
        this.trail.set([]);
        this.scrollTo(index);
        // Next to the text the panel stays in use: the focus stays in the list.
        if (this.covered()) {
            this.closePanel();
        }
    }

    /** After the render: a covered text is inert and does not take the focus. */
    private focusText() {
        afterNextRender(() => this.content().nativeElement.focus({ preventScroll: true }), { injector: this.injector });
    }

    private scrollTo(index: number) {
        afterNextRender(
            () => {
                const content = this.content().nativeElement;
                const block = this.block(index);
                if (!block) {
                    return;
                }
                // offsetTop: the dialog is still being scaled by its opening animation, which distorts client rects.
                const target = block.offsetTop;

                // "г) на мостах" makes sense only with "Обгін заборонено:" above it, so the clause is shown too if both fit.
                const intro = this.lines()[index].kind === 'item' ? this.block(this.introOf(index)) : null;
                const room = content.clientHeight * 0.45;
                const start = intro && target - intro.offsetTop < room ? intro.offsetTop : target;

                content.scrollTo({ top: start - (this.lines()[index].level ? 12 : 24), behavior: 'instant' });
            },
            { injector: this.injector },
        );
    }

    /** The paragraph that introduces a list item. */
    private introOf(index: number): number {
        const lines = this.lines();
        let intro = index;
        while (intro > 0 && lines[intro].kind === 'item') {
            intro--;
        }
        return lines[intro].level ? index : intro;
    }

    private block(index: number): HTMLElement | null {
        return this.content().nativeElement.querySelector<HTMLElement>(`[data-index="${index}"]`);
    }

    /** Listens outside the template: the text is long, and scrolling must not check it on every frame. */
    private trackSection() {
        let headings: HTMLElement[] = [];
        let frame = 0;

        const update = () => {
            frame = 0;
            const content = this.content().nativeElement;
            const bottom = content.scrollTop + content.clientHeight;
            const line = bottom >= content.scrollHeight - 2 ? bottom : content.scrollTop + 64;
            const heading = headings.filter((item) => item.offsetTop <= line).at(-1);
            this.current.set(heading ? Number(heading.dataset['index']) : null);
        };
        const onScroll = () => (frame ||= requestAnimationFrame(update));

        afterNextRender(() => this.content().nativeElement.addEventListener('scroll', onScroll, { passive: true }));
        afterRenderEffect(() => {
            if (this.lines().length) {
                headings = [...this.content().nativeElement.querySelectorAll<HTMLElement>('h3, h4')];
                onScroll();
            }
        });
        inject(DestroyRef).onDestroy(() => cancelAnimationFrame(frame));
    }

    /** Colours the found words with the CSS Highlight API, without touching the text; older browsers go without. */
    private highlightMatches() {
        if (!('highlights' in CSS)) {
            return;
        }
        afterRenderEffect(() => {
            const patterns = searchPatterns(this.query());
            const ranges: Range[] = [];

            for (const { index } of this.hits()) {
                const block = this.block(index);
                if (!block) {
                    continue;
                }
                const nodes = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
                while (nodes.nextNode()) {
                    const node = nodes.currentNode as Text;
                    for (const match of node.data.matchAll(anyWord(patterns))) {
                        const range = document.createRange();
                        range.setStart(node, match.index);
                        range.setEnd(node, match.index + match[0].length);
                        ranges.push(range);
                    }
                }
            }
            CSS.highlights.set(HIGHLIGHT, new Highlight(...ranges));
        });
        inject(DestroyRef).onDestroy(() => CSS.highlights.delete(HIGHLIGHT));
    }
}
