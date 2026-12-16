import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { BackupService } from '@app/core/persistence/backup.service';
import { SafeStorageEngine } from '@app/core/persistence/safe-storage.engine';

/** Tells the user when progress is not being saved, or was restored from a backup on start. */
@Component({
    selector: 'app-storage-alert',
    imports: [MatButtonModule, RouterLink, DatePipe],
    template: `
        @if (writeFailed()) {
            <div class="alert warning" role="alert">
                <span>⚠️ Браузер не дає зберегти прогрес на цьому пристрої. Збережіть копію у файл, щоб його не втратити.</span>
                <a matButton routerLink="/backup">Резервні копії</a>
            </div>
        }
        @if (recovered(); as backup) {
            <div class="alert info" role="status">
                <span>Збережені дані були втрачені й відновлені з резервної копії від {{ backup.createdAt | date: 'short' }}.</span>
                <button matButton (click)="dismissed.set(true)">OK</button>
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
    private readonly backup = inject(BackupService);

    public readonly writeFailed = inject(SafeStorageEngine).writeFailed;
    protected readonly dismissed = signal(false);
    public readonly recovered = computed(() => (this.dismissed() ? null : this.backup.recovered()));
}
