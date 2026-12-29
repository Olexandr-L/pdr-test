import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { CLOUD_STATUS_LABELS, CloudSyncService } from '@app/core/cloud/cloud-sync.service';
import { Theme, ThemeService } from '@app/core/theme/theme.service';
import { IconComponent } from '../icon/icon.component';
import { OfflineImagesComponent } from '../offline-images/offline-images.component';

const THEMES: { value: Theme; label: string }[] = [
    { value: 'auto', label: 'Авто' },
    { value: 'light', label: 'Світле' },
    { value: 'dark', label: 'Темне' },
];

/** Header button with the cloud state; opens a panel with the account, sync, pictures for offline use and the theme. */
@Component({
    selector: 'app-account-menu',
    imports: [IconComponent, MatButtonModule, OfflineImagesComponent],
    host: {
        '(document:click)': 'onDocumentClick($event)',
        '(keydown.escape)': 'close()',
        '(focusout)': 'onFocusOut($event)',
    },
    template: `
        <button #trigger class="icon-button" [attr.aria-label]="'Акаунт і оформлення. Хмара: ' + label()"
            aria-controls="account-panel" [attr.aria-expanded]="open()" (click)="open.set(!open())">
            <app-icon name="cloud" />
            <span class="dot" [class]="status()"></span>
        </button>

        @if (open()) {
            <div class="panel" id="account-panel">
                @if (cloud.signedIn()) {
                    @if (cloud.user(); as user) {
                        <div class="name">{{ user.name || user.email }}</div>
                        @if (user.name && user.email) {
                            <div class="hint">{{ user.email }}</div>
                        }
                    }
                    <div class="state" [class]="status()">{{ label() }}</div>
                    @if (cloud.error(); as error) {
                        <div class="message">{{ error }}</div>
                    }
                    <div class="buttons">
                        @if (status() === 'error') {
                            <button matButton="tonal" (click)="cloud.retry()">Спробувати ще раз</button>
                        }
                        <button matButton="outlined" (click)="cloud.signOut()">Вийти</button>
                    </div>
                } @else {
                    <div class="name">Прогрес у хмарі</div>
                    <div class="hint">
                        @if (status() === 'signedOut') {
                            Увійди, щоб прогрес не зникав і був на всіх пристроях.
                        } @else {
                            {{ label() }}
                        }
                    </div>
                    @if (cloud.error(); as error) {
                        <div class="message" role="alert">{{ error }}</div>
                    }
                    <div class="buttons">
                        <!-- signIn() right in the click handler: Safari blocks popups opened later. -->
                        <button matButton="filled" [disabled]="status() !== 'signedOut' || cloud.signingIn()"
                            (click)="cloud.signIn()">Увійти через Google</button>
                    </div>
                }

                <app-offline-images />

                <fieldset>
                    <legend>Оформлення</legend>
                    <div class="themes">
                        @for (item of themes; track item.value) {
                            <label>
                                <input type="radio" name="theme" class="sr-only" [value]="item.value"
                                    [checked]="theme.theme() === item.value" (change)="theme.set(item.value)" />
                                <span>{{ item.label }}</span>
                            </label>
                        }
                    </div>
                </fieldset>
            </div>
        }
    `,
    styles: `
        :host {
            position: relative;
            display: block;
            flex-shrink: 0;
        }
        .icon-button {
            position: relative;
        }
        .dot {
            position: absolute;
            right: 7px;
            bottom: 9px;
            width: 9px;
            height: 9px;
            border: 2px solid var(--app-bg);
            border-radius: 50%;
            background: var(--state-color, var(--app-line-strong));
        }
        .synced {
            --state-color: var(--app-good);
        }
        .syncing,
        .otherAccount,
        .offline {
            --state-color: light-dark(#8a5a00, #f3c04f);
        }
        .error,
        .unavailable {
            --state-color: var(--app-bad);
        }
        .panel {
            position: absolute;
            top: calc(100% + 8px);
            right: 0;
            z-index: 20;
            width: min(300px, calc(100vw - 2 * var(--app-gutter)));
            box-sizing: border-box;
            max-height: calc(100dvh - 90px);
            overflow-y: auto;
            padding: 18px;
            border: 1px solid var(--app-line);
            border-radius: 16px;
            background: var(--app-surface);
            box-shadow: 0 16px 40px -12px rgb(38 10 22 / 0.35);
        }
        .name {
            font-weight: 800;
            overflow-wrap: anywhere;
        }
        .hint {
            font-size: 14px;
            line-height: 1.45;
            color: var(--app-ink-soft);
            overflow-wrap: anywhere;
        }
        .state {
            margin-top: 6px;
            font-size: 14px;
            font-weight: 700;
            color: var(--state-color, var(--app-ink-soft));
        }
        .message {
            margin-top: 6px;
            font-size: 14px;
            line-height: 1.45;
            color: var(--app-bad);
        }
        .buttons {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
            margin-top: 14px;
        }
        fieldset {
            margin: 18px 0 0;
            padding: 16px 0 0;
            border: 0;
            border-top: 1px solid var(--app-line);
        }
        legend {
            float: left;
            margin-bottom: 8px;
            padding: 0;
            font-weight: 800;
        }
        .themes {
            clear: both;
            display: flex;
            padding: 3px;
            border-radius: 12px;
            background: var(--app-surface-dim);

            label {
                position: relative;
                flex: 1;
                cursor: pointer;
            }

            span {
                display: grid;
                place-items: center;
                height: 40px;
                border-radius: 9px;
                font-size: 14px;
                font-weight: 700;
                color: var(--app-ink-soft);
            }

            input:checked + span {
                background: var(--app-surface);
                color: var(--app-ink);
            }

            input:focus-visible + span {
                outline: 3px solid var(--mat-sys-primary);
            }
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountMenuComponent {
    protected readonly cloud = inject(CloudSyncService);
    protected readonly theme = inject(ThemeService);
    protected readonly themes = THEMES;

    protected readonly status = this.cloud.status;
    protected readonly label = computed(() => CLOUD_STATUS_LABELS[this.status()]);

    protected readonly open = signal(false);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');

    protected close() {
        if (this.open()) {
            this.open.set(false);
            this.trigger().nativeElement.focus();
        }
    }

    protected onDocumentClick(event: MouseEvent) {
        // composedPath: the clicked button may already be gone from the panel (e.g. after "Вийти").
        if (this.open() && !event.composedPath().includes(this.host.nativeElement)) {
            this.open.set(false);
        }
    }

    /** Tabbing out of the panel closes it. A null target is a click or a removed button, not a tab. */
    protected onFocusOut(event: FocusEvent) {
        const next = event.relatedTarget as Node | null;
        if (next && !this.host.nativeElement.contains(next)) {
            this.open.set(false);
        }
    }
}
