import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal } from '@angular/core';
import { CLOUD_STATUS_LABELS, CloudSyncService } from '@app/core/cloud/cloud-sync.service';

/** Cloud sync in the header: "Увійти" when signed out, otherwise a menu with the account and its state. */
@Component({
    selector: 'app-cloud-status',
    host: {
        '(document:click)': 'onDocumentClick($event)',
        '(document:keydown.escape)': 'open.set(false)',
    },
    template: `
        @if (cloud.signedIn()) {
            <button class="cloud" [title]="label()" [attr.aria-label]="'Хмара: ' + label()"
                aria-haspopup="menu" [attr.aria-expanded]="open()" (click)="open.set(!open())">
                <span class="icon" aria-hidden="true">☁️</span>
                <span class="dot" [class]="status()"></span>
            </button>

            @if (open()) {
            <div class="menu" role="menu">
                @if (cloud.user(); as user) {
                    <div class="account">
                        <div class="name">{{ user.name || user.email }}</div>
                        @if (user.name && user.email) {
                            <div class="email">{{ user.email }}</div>
                        }
                        <div class="state" [class]="status()">{{ label() }}</div>
                        @if (cloud.error(); as error) {
                            <div class="error">{{ error }}</div>
                        }
                    </div>
                }
                @if (status() === 'error') {
                    <button class="item" role="menuitem" (click)="cloud.retry(); open.set(false)">Спробувати ще раз</button>
                }
                <button class="item" role="menuitem" (click)="cloud.signOut(); open.set(false)">Вийти</button>
            </div>
            }
        } @else {
            <!-- signIn() right in the click handler: Safari blocks popups opened later. -->
            <button class="cloud" [disabled]="status() !== 'signedOut' || cloud.signingIn()" [title]="label()"
                (click)="cloud.signIn()">
                <span class="icon" aria-hidden="true">☁️</span>
                <span class="dot" [class]="status()"></span>
                <span class="text">Увійти</span>
            </button>
        }
    `,
    styles: `
        :host {
            position: relative;
            display: block;
            flex-shrink: 0;
            margin-left: auto;
        }
        .cloud {
            position: relative;
            display: flex;
            align-items: center;
            gap: 6px;
            min-height: 40px;
            padding: 0 12px;
            border: 0;
            border-radius: 12px;
            background: var(--mat-sys-surface-container-lowest);
            box-shadow: var(--app-shadow);
            color: var(--mat-sys-primary);
            font: inherit;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;

            &:disabled {
                cursor: default;
                opacity: 0.6;
            }
        }
        .icon {
            font-size: 18px;
        }
        .dot {
            position: absolute;
            top: 6px;
            left: 28px;
            width: 9px;
            height: 9px;
            border-radius: 50%;
            border: 2px solid var(--mat-sys-surface-container-lowest);
            background: var(--state-color, #9e9e9e);
        }
        .synced {
            --state-color: #2e7d32;
        }
        .syncing,
        .offline,
        .loading {
            --state-color: #f9a825;
        }
        .error,
        .unavailable {
            --state-color: #d32f2f;
        }
        .menu {
            position: absolute;
            top: calc(100% + 8px);
            right: 0;
            z-index: 20;
            min-width: 220px;
            padding: 8px 0;
            border: 1px solid var(--app-border-color);
            border-radius: 16px;
            background: var(--mat-sys-surface-container-lowest);
            box-shadow: var(--app-shadow-hover);
            color: var(--mat-sys-on-surface);
        }
        .item {
            display: block;
            width: 100%;
            padding: 12px 16px;
            border: 0;
            background: none;
            color: inherit;
            font: inherit;
            text-align: left;
            cursor: pointer;

            &:hover,
            &:focus-visible {
                background: var(--mat-sys-surface-container);
            }
        }
        .account {
            display: flex;
            flex-direction: column;
            gap: 2px;
            max-width: 260px;
            padding: 8px 16px 12px;
            border-bottom: 1px solid var(--app-border-color);
        }
        .name {
            font-weight: 700;
        }
        .email {
            font-size: 13px;
            color: var(--mat-sys-on-surface-variant);
            overflow-wrap: anywhere;
        }
        .state {
            margin-top: 6px;
            font-size: 13px;
            font-weight: 600;
            color: var(--state-color, var(--mat-sys-on-surface-variant));
        }
        .error {
            font-size: 13px;
            color: #d32f2f;
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CloudStatusComponent {
    public readonly cloud = inject(CloudSyncService);
    public readonly status = this.cloud.status;
    public readonly label = computed(() => CLOUD_STATUS_LABELS[this.status()]);

    protected readonly open = signal(false);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

    protected onDocumentClick(event: MouseEvent) {
        if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
            this.open.set(false);
        }
    }
}
