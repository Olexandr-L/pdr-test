import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { OfflineImagesService } from '@app/core/services/offline-images.service';

/** Downloads the pictures of all questions and signs for use without internet. The download goes on after it is closed. */
@Component({
    selector: 'app-offline-images',
    imports: [MatButtonModule],
    template: `
        @if (available) {
            <section>
                <h2>Картинки без інтернету</h2>
                @if (images.loading()) {
                    <p>Збережено {{ images.saved() ?? 0 }} з {{ images.total() }}</p>
                    <progress aria-label="Завантаження картинок" [max]="images.total() || 1" [value]="images.saved() ?? 0"></progress>
                    <button matButton="outlined" (click)="images.stop()">Зупинити</button>
                } @else if (images.saved() === null) {
                    <p>Перевіряю, що вже збережено…</p>
                } @else if (images.complete()) {
                    <p>Усі картинки збережено на цьому пристрої.</p>
                } @else {
                    @if (images.failed()) {
                        <p class="failed" role="alert">Завантажилось не все. Перевір інтернет і вільне місце на пристрої.</p>
                    }
                    <p>
                        @if (images.saved()) {
                            Збережено {{ images.saved() }} з {{ images.total() }}, лишилося приблизно {{ images.leftMb() }} МБ.
                        } @else {
                            Щоб іспит, теми й знаки в правилах працювали без інтернету, приблизно {{ images.leftMb() }} МБ.
                        }
                    </p>
                    <button matButton="tonal" (click)="images.download()">
                        {{ images.saved() ? 'Завантажити решту' : 'Завантажити всі картинки' }}
                    </button>
                }
            </section>
        }
    `,
    styles: `
        section {
            margin-top: 18px;
            padding-top: 16px;
            border-top: 1px solid var(--app-line);
        }
        h2 {
            margin: 0 0 4px;
            font: inherit;
            font-weight: 800;
        }
        p {
            margin: 0;
            font-size: 14px;
            line-height: 1.45;
            color: var(--app-ink-soft);
            font-variant-numeric: tabular-nums;
        }
        .failed {
            margin-bottom: 6px;
            color: var(--app-bad);
        }
        progress {
            display: block;
            width: 100%;
            height: 8px;
            margin-top: 10px;
            accent-color: var(--mat-sys-primary);
        }
        button {
            margin-top: 12px;
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfflineImagesComponent {
    protected readonly images = inject(OfflineImagesService);
    protected readonly available = this.images.available();

    constructor() {
        if (this.available) {
            void this.images.check();
        }
    }
}
