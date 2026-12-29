import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { Store } from '@ngxs/store';
import { QuestionWithCategory } from '@app/core/interfaces/questions.interfaces';
import { ActText } from '@app/core/interfaces/acts.interfaces';
import { ResolvedRule } from '@app/core/interfaces/rules.interfaces';
import { acts } from '@app/core/maps/acts.map';
import { ActReaderService, LinkedPart } from '@app/core/services/act-reader.service';
import { ActsService } from '@app/core/services/acts.service';
import { RulesService } from '@app/core/services/rules.service';
import { mayHaveRefs, refsOf, sectionKind } from '@app/core/utils/act-refs.utils';
import { QuestionsActions } from '@app/core/storages/questions/questions.action';
import { QuestionsState } from '@app/core/storages/questions/questions.state';

/** The only act that refers to its own clauses and signs by number. */
const LINKED_ACT = acts.find(({ doc }) => doc === 'pdr')!;

/** Explanation text and rule excerpts for a question. */
@Component({
    selector: 'app-explanation',
    imports: [IconComponent, NgTemplateOutlet],
    templateUrl: './explanation.component.html',
    styleUrl: './explanation.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExplanationComponent {
    private readonly rulesService = inject(RulesService);
    private readonly acts = inject(ActsService);
    private readonly reader = inject(ActReaderService);
    private readonly allQuestions = inject(Store).selectSignal(QuestionsState.getAll);

    public readonly question = input.required<QuestionWithCategory>();

    /**
     * Saved results keep a copy of the question without explanations,
     * so the current version of the question is used when available.
     */
    private readonly current = computed(() => {
        const question = this.question();
        return (
            this.allQuestions().find((item) => item.category === question.category && item.id === question.id) ??
            question
        );
    });

    public readonly explanation = computed(() => this.current().explanation ?? '');

    private readonly resolved = computed(() => this.rulesService.resolve(this.current().rules ?? []));

    /** Full text the references lead to; without it everything is plain text. */
    private readonly act = signal<ActText | null>(null);

    /** The explanation; references to clauses, signs and markings are links. */
    protected readonly parts = computed<LinkedPart[]>(() => {
        const text = this.explanation();
        const act = this.act();
        return act
            ? this.reader.withLinks(act, refsOf(act).splitText(text, sectionKind(this.question().category)))
            : [{ text, link: null }];
    });

    public readonly rules = computed(() => {
        const act = this.act();
        return this.resolved().map((rule) => ({ ...rule, parts: this.partsOf(rule, act) }));
    });

    constructor() {
        inject(Store).dispatch(new QuestionsActions.Load());
        // With every question: the excerpts that did not load earlier are tried again.
        effect(() => {
            this.question();
            untracked(() => this.rulesService.load());
        });

        effect((onCleanup) => {
            const needed =
                mayHaveRefs(this.explanation()) || this.resolved().some(({ doc }) => doc === LINKED_ACT.doc);
            if (this.act() || !needed) {
                return;
            }
            const loading = this.acts.load(LINKED_ACT).subscribe({
                next: (act) => this.act.set(act),
                // Everything is readable without links.
                error: () => {},
            });
            onCleanup(() => loading.unsubscribe());
        });
    }

    protected actName(doc: string): string {
        return acts.find((act) => act.doc === doc)?.genitive ?? 'акта';
    }

    /** Opens the full text over the question. */
    protected read(rule: ResolvedRule) {
        this.reader.open(rule.doc, { rule: rule.key });
    }

    protected follow(event: MouseEvent, at: number) {
        // The browser opens a new tab or window itself.
        if (event.ctrlKey || event.metaKey || event.shiftKey) {
            return;
        }
        event.preventDefault();
        this.reader.open(LINKED_ACT.doc, { at });
    }

    private partsOf({ doc, key, text }: ResolvedRule, act: ActText | null): LinkedPart[] {
        const blocks = act?.doc === doc ? act.rules[key] : undefined;
        return act && blocks
            ? this.reader.withLinks(act, refsOf(act).splitExcerpt(text, blocks))
            : [{ text, link: null }];
    }
}
