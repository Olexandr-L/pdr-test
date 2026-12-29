import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { CloudSyncService } from '@app/core/cloud/cloud-sync.service';
import { IconComponent } from '../icon/icon.component';
import { SafeStorageEngine } from '@app/core/persistence/safe-storage.engine';

/** Asks to sign in to the cloud, and warns when progress is not being saved or synced. */
@Component({
    selector: 'app-storage-alert',
    imports: [MatButtonModule, IconComponent],
    template: `
        @if (writeFailed() && !cloud.signedIn()) {
            <div class="alert warning" role="alert">
                <app-icon name="alert" />
                <p>Браузер не дає зберегти прогрес на цьому пристрої. Увійди через Google, щоб він зберігався в хмарі.</p>
                <button matButton="filled" [disabled]="!canSignIn()" (click)="cloud.signIn()">Увійти</button>
            </div>
        } @else if (suggest() && suggestSignIn()) {
            <div class="alert info">
                <app-icon name="cloud" />
                <p>Увійди через Google, щоб не втратити прогрес.</p>
                <span class="buttons">
                    <button matButton="tonal" [disabled]="!canSignIn()" (click)="cloud.signIn()">Увійти</button>
                    <button class="icon-button" aria-label="Пізніше" (click)="dismissed.set(true)"><app-icon name="cross" /></button>
                </span>
            </div>
        }
        @if (!quiet()) {
            @if (cloud.status() === 'otherAccount') {
                <div class="alert info choice" role="alert">
                    <app-icon name="alert" />
                    <p>
                        На пристрої є прогрес з іншого акаунта. Додати його до {{ cloud.user()?.email || 'цього акаунта' }}?
                        Якщо прибрати, зникне те, що ще не збереглося в хмарі того акаунта.
                    </p>
                    <span class="buttons">
                        <button matButton="tonal" (click)="cloud.keepLocalData()">Додати</button>
                        <button matButton="outlined" (click)="cloud.discardLocalData()">Прибрати з пристрою</button>
                        <button matButton (click)="cloud.signOut()">Вийти</button>
                    </span>
                </div>
            }
            @if (cloud.signedIn() && cloud.status() === 'error') {
                <div class="alert warning" role="alert">
                    <app-icon name="alert" />
                    <p>{{ cloud.error() || 'Не вдалося синхронізувати з хмарою.' }}</p>
                    <button matButton="outlined" (click)="cloud.retry()">Спробувати ще раз</button>
                </div>
            }
            @if (signInError(); as error) {
                <div class="alert warning" role="alert">
                    <app-icon name="alert" />
                    <p>{{ error }}</p>
                </div>
            }
        }
    `,
    styles: `
        :host {
            display: block;
        }
        .alert {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 10px 14px;
            margin-bottom: 24px;
            padding: 12px 16px;
            border-radius: 16px;
            font-size: 15px;
            line-height: 1.45;
        }
        p {
            flex: 1 1 220px;
            margin: 0;
        }
        .info p {
            flex-basis: 120px;
        }
        .info.choice {
            padding: 12px 16px;

            p {
                flex-basis: 280px;
            }
        }
        .buttons {
            display: flex;
            flex-wrap: wrap;
            gap: 4px;
        }
        .warning {
            background: var(--app-bad-bg);

            > app-icon {
                color: var(--app-bad);
            }
        }
        .info {
            padding: 8px 6px 8px 16px;
            border: 1px solid var(--app-line);

            > app-icon {
                color: var(--mat-sys-primary);
            }
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StorageAlertComponent {
    public readonly cloud = inject(CloudSyncService);
    public readonly writeFailed = inject(SafeStorageEngine).writeFailed;

    /** Whether this page may ask to sign in (the home page): elsewhere it would push the content down. */
    public readonly suggest = input(false);
    /** During a test only a failure to save on the device is shown; the cloud can wait. */
    public readonly quiet = input(false);

    /** Until the page is reloaded: after the browser wipes the data, the prompt comes back, which is the point. */
    protected readonly dismissed = signal(false);

    public readonly canSignIn = computed(() => this.cloud.status() === 'signedOut' && !this.cloud.signingIn());
    public readonly suggestSignIn = computed(() => this.cloud.status() === 'signedOut' && !this.dismissed());
    /** A failed sign-in (blocked popup, no internet...); sync errors are shown above. */
    public readonly signInError = computed(() => (this.cloud.signedIn() ? null : this.cloud.error()));
}
