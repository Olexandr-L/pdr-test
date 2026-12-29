import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CLOUD_STATUS_LABELS, CloudSyncService } from '@app/core/cloud/cloud-sync.service';

/** Cloud sync state in the header; opens the backups page. */
@Component({
    selector: 'app-cloud-status',
    imports: [RouterLink],
    template: `
        <a class="cloud" routerLink="/backup" [title]="label()" [attr.aria-label]="'Хмара: ' + label()">
            <span class="icon" aria-hidden="true">☁️</span>
            <span class="dot" [class]="status()"></span>
            @if (status() === 'signedOut') {
                <span class="text">Увійти</span>
            }
        </a>
    `,
    styles: `
        :host {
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
            border-radius: 12px;
            background: var(--mat-sys-surface-container-lowest);
            box-shadow: var(--app-shadow);
            color: var(--mat-sys-primary);
            font-size: 14px;
            font-weight: 600;
            text-decoration: none;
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
            background: #9e9e9e;
        }
        .dot.synced {
            background: #2e7d32;
        }
        .dot.syncing,
        .dot.offline,
        .dot.loading {
            background: #f9a825;
        }
        .dot.error,
        .dot.unavailable {
            background: #d32f2f;
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CloudStatusComponent {
    public readonly status = inject(CloudSyncService).status;
    public readonly label = computed(() => CLOUD_STATUS_LABELS[this.status()]);
}
