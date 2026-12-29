import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

/** The question's illustration, as large as the screen allows. A click anywhere closes it. */
@Component({
    selector: 'app-image-dialog',
    imports: [MatDialogModule],
    template: `
        <button mat-dialog-close aria-label="Закрити ілюстрацію">
            <img [src]="src" alt="Ілюстрація до питання" />
        </button>
    `,
    styles: `
        button {
            display: block;
            width: 100%;
            padding: 0;
            border: 0;
            background: #fff;
            cursor: zoom-out;
        }
        img {
            display: block;
            width: 100%;
            max-height: 88dvh;
            object-fit: contain;
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImageDialogComponent {
    protected readonly src = inject<string>(MAT_DIALOG_DATA);
}
