import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { UserAnswer } from '@app/core/interfaces/questions.interfaces';
import { answerMark } from '@app/core/utils/test.utils';
import { filter, Observable } from 'rxjs';
import { questionLabel } from '../question-switcher/question-switcher.component';

export interface QuestionGridData {
    answers: UserAnswer[];
    current: number;
    /** false in an exam: only "answered / not yet". */
    reveal: boolean;
}

/** All questions of the run at once; a bottom sheet on phones. Emits the chosen index, if any. */
export function openQuestionGrid(dialog: MatDialog, data: QuestionGridData): Observable<number> {
    return dialog
        .open<QuestionGridDialogComponent, QuestionGridData, number | ''>(QuestionGridDialogComponent, {
            data,
            width: '620px',
            panelClass: 'sheet',
            autoFocus: '[aria-current]',
        })
        .afterClosed()
        // "Закрити" closes with an empty string (mat-dialog-close without a value), Escape with undefined.
        .pipe(filter((index) => typeof index === 'number'));
}

@Component({
    selector: 'app-question-grid-dialog',
    imports: [MatDialogModule, MatButtonModule],
    template: `
        <h2 mat-dialog-title>Усі питання</h2>
        <ul class="legend">
            @if (data.reveal) {
                <li><span class="cell correct"></span>Правильно: {{ correct }}</li>
                <li><span class="cell wrong"></span>Помилки: {{ wrong }}</li>
            } @else {
                <li><span class="cell answered"></span>Є відповідь: {{ correct + wrong }}</li>
            }
            <li><span class="cell"></span>Без відповіді: {{ data.answers.length - correct - wrong }}</li>
        </ul>
        <mat-dialog-content>
            <div class="grid">
                @for (mark of marks; track $index) {
                    <button class="cell" [class]="data.reveal ? mark : mark === 'empty' ? '' : 'answered'"
                        [attr.aria-current]="$index === data.current ? 'true' : null"
                        [aria-label]="label($index)" [mat-dialog-close]="$index">{{ $index + 1 }}</button>
                }
            </div>
        </mat-dialog-content>
        <mat-dialog-actions align="end">
            <button matButton mat-dialog-close>Закрити</button>
        </mat-dialog-actions>
    `,
    styles: `
        .legend {
            display: flex;
            flex-wrap: wrap;
            gap: 6px 20px;
            margin: 0;
            padding: 0 24px 14px;
            list-style: none;
            font-size: 14px;
            color: var(--app-ink);

            li {
                display: flex;
                align-items: center;
                gap: 8px;
            }

            .cell {
                width: 18px;
                height: 18px;
                border-radius: 5px;
            }
        }
        .grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(46px, 1fr));
            gap: 8px;
            padding: 4px 0;
        }
        .cell {
            height: 46px;
            box-sizing: border-box;
            padding: 0;
            border: 1px solid var(--app-line-strong);
            border-radius: 10px;
            background: none;
            color: var(--app-ink);
            font: 700 15px/1 'Manrope', sans-serif;
            font-variant-numeric: tabular-nums;
        }
        button.cell {
            cursor: pointer;

            &:hover {
                background: var(--app-surface-dim);
            }
        }
        .cell.correct {
            border-color: var(--app-good);
            background: var(--app-good-bg);
            color: var(--app-good);
        }
        .cell.wrong {
            border: 2px solid var(--app-bad);
            background: var(--app-bad-bg);
            color: var(--app-bad);
        }
        .cell.answered {
            border-color: transparent;
            background: var(--mat-sys-secondary-container);
            color: var(--mat-sys-on-secondary-container);
        }
        .cell[aria-current] {
            box-shadow: 0 0 0 3px var(--mat-sys-primary);
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionGridDialogComponent {
    protected readonly data = inject<QuestionGridData>(MAT_DIALOG_DATA);
    protected readonly marks = this.data.answers.map(answerMark);
    protected readonly correct = this.marks.filter((mark) => mark === 'correct').length;
    protected readonly wrong = this.marks.filter((mark) => mark === 'wrong').length;

    protected label(index: number): string {
        return questionLabel(index, this.data.answers[index], this.data.reveal);
    }
}
