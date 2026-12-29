import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { CloudSyncService } from '@app/core/cloud/cloud-sync.service';
import { SafeStorageEngine } from '@app/core/persistence/safe-storage.engine';

/** Asks to sign in to the cloud, and warns when progress is not being saved or synced. */
@Component({
    selector: 'app-storage-alert',
    imports: [MatButtonModule],
    template: `
        @if (writeFailed() && !cloud.signedIn()) {
            <div class="alert warning" role="alert">
                <span>⚠️ Браузер не дає зберегти прогрес на цьому пристрої. Увійдіть через Google, щоб він зберігався в хмарі.</span>
                <button matButton="filled" [disabled]="!canSignIn()" (click)="cloud.signIn()">Увійти</button>
            </div>
        } @else if (suggestSignIn()) {
            <div class="alert info" role="status">
                <span>☁️ Увійдіть через Google, щоб прогрес зберігався в хмарі й не зникав, навіть якщо браузер очистить дані сайту.</span>
                <span class="buttons">
                    <button matButton="filled" [disabled]="!canSignIn()" (click)="cloud.signIn()">Увійти</button>
                    <button matButton (click)="dismissed.set(true)">Пізніше</button>
                </span>
            </div>
        }
        @if (cloud.signedIn() && cloud.status() === 'error') {
            <div class="alert warning" role="alert">
                <span>⚠️ {{ cloud.error() || 'Не вдалося синхронізувати з хмарою.' }}</span>
                <button matButton (click)="cloud.retry()">Спробувати ще раз</button>
            </div>
        }
        @if (signInError(); as error) {
            <div class="alert warning" role="alert">
                <span>⚠️ {{ error }}</span>
            </div>
        }
    `,
    styles: `
        :host {
            display: block;
        }
        .alert {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 8px;
            margin-bottom: 16px;
            padding: 10px 16px;
            box-sizing: border-box;
            border-radius: 14px;
            font-size: 14px;
        }
        .buttons {
            display: flex;
            gap: 4px;
        }
        .warning {
            background: color-mix(in srgb, #d32f2f 12%, var(--mat-sys-surface));
            color: #b71c1c;
        }
        .info {
            background: var(--mat-sys-secondary-container);
            color: var(--mat-sys-on-secondary-container);
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StorageAlertComponent {
    public readonly cloud = inject(CloudSyncService);
    public readonly writeFailed = inject(SafeStorageEngine).writeFailed;

    /** Until the page is reloaded: after the browser wipes the data, the prompt comes back, which is the point. */
    protected readonly dismissed = signal(false);

    public readonly canSignIn = computed(() => this.cloud.status() === 'signedOut' && !this.cloud.signingIn());
    public readonly suggestSignIn = computed(() => this.cloud.status() === 'signedOut' && !this.dismissed());
    /** A failed sign-in (blocked popup, no internet...); sync errors are shown above. */
    public readonly signInError = computed(() => (this.cloud.signedIn() ? null : this.cloud.error()));
}
