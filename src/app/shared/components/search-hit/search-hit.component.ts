import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ActHit } from '@app/core/utils/act-text.utils';

/** A found paragraph: where it is and the words around the match. Goes inside a button. */
@Component({
    selector: 'app-search-hit',
    template: `
        @if (hit().place; as place) {
            <span class="place">{{ place }}</span>
        }
        <span class="snippet">
            @for (part of hit().parts; track $index) {
                @if (part.match) {<mark>{{ part.text }}</mark>} @else {<span>{{ part.text }}</span>}
            }
        </span>
    `,
    styles: `
        :host {
            display: grid;
            gap: 2px;
            min-width: 0;
        }
        .place {
            overflow: hidden;
            font-size: 13px;
            line-height: 1.4;
            color: var(--app-ink-soft);
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .snippet {
            font-size: 15px;
            line-height: 1.45;
            color: var(--app-ink);
            overflow-wrap: anywhere;
        }
        mark {
            border-radius: 3px;
            background: var(--app-match);
            color: inherit;
            font-weight: 700;
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    preserveWhitespaces: false,
})
export class SearchHitComponent {
    public readonly hit = input.required<ActHit>();
}
