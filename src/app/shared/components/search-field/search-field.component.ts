import { ChangeDetectionStrategy, Component, ElementRef, input, model, viewChild } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

/** A search box; the text is applied as it is typed. */
@Component({
    selector: 'app-search-field',
    imports: [IconComponent],
    template: `
        <app-icon name="search" />
        <input #input type="search" autocomplete="off" enterkeyhint="search" [attr.aria-label]="label()"
            [placeholder]="label()" [value]="query()" (input)="query.set(input.value)" />
    `,
    styles: `
        :host {
            position: relative;
            display: block;
        }
        app-icon {
            position: absolute;
            top: 13px;
            left: 14px;
            color: var(--app-ink-soft);
            pointer-events: none;
        }
        input {
            width: 100%;
            height: 48px;
            box-sizing: border-box;
            padding: 0 14px 0 46px;
            border: 1px solid var(--app-line-strong);
            border-radius: 12px;
            background: var(--app-surface);
            color: inherit;
            /* 16px: iOS zooms the page into smaller fields. */
            font: 500 16px/1 'Manrope', sans-serif;
            text-overflow: ellipsis;

            &::placeholder {
                color: var(--app-ink-soft);
                opacity: 1;
            }
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchFieldComponent {
    private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('input');

    public readonly label = input.required<string>();
    public readonly query = model('');

    public focus() {
        this.field().nativeElement.focus();
    }
}
