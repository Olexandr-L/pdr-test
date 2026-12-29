import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CLOUD_STATUS_LABELS, CloudSyncService } from '@app/core/cloud/cloud-sync.service';
import { BackupMeta, BackupReason } from '@app/core/persistence/backup.db';
import { BackupService } from '@app/core/persistence/backup.service';
import { DataSummary, isEmptySummary, summarize } from '@app/core/persistence/persisted-data';
import { SafeStorageEngine } from '@app/core/persistence/safe-storage.engine';
import { ProgressState } from '@app/core/storages/progress/progress.state';
import { TestsState } from '@app/core/storages/tests/tests.state';
import { ConfirmDialogComponent, ConfirmDialogData } from '@app/shared/components/confirm-dialog/confirm-dialog.component';
import { Store } from '@ngxs/store';
import { firstValueFrom } from 'rxjs';

const REASON_LABELS: Record<BackupReason, string> = {
    auto: 'Автоматична',
    beforeChange: 'Перед зміною даних',
    beforeRestore: 'Перед відновленням',
    corrupt: 'Пошкоджені дані',
    manual: 'Створена вручну',
};

export function describeSummary(summary: DataSummary): string {
    if (isEmptySummary(summary)) {
        return 'Без даних';
    }
    return [
        `Іспитів: ${summary.exams}`,
        `усього спроб: ${summary.tests}`,
        `тем у процесі: ${summary.topics} (відповідей: ${summary.answered})`,
    ].join(' · ');
}

@Component({
    selector: 'app-backup',
    imports: [MatButtonModule, DatePipe],
    templateUrl: './backup.component.html',
    styleUrl: './backup.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackupComponent {
    private readonly backup = inject(BackupService);
    private readonly store = inject(Store);
    private readonly dialog = inject(MatDialog);
    private readonly snackBar = inject(MatSnackBar);

    public readonly cloud = inject(CloudSyncService);
    public readonly cloudStatus = this.cloud.status;
    public readonly cloudUser = this.cloud.user;
    public readonly cloudLabels = CLOUD_STATUS_LABELS;

    public readonly available = this.backup.available;
    public readonly writeFailed = inject(SafeStorageEngine).writeFailed;

    private readonly tests = this.store.selectSignal(TestsState.getAllTests);
    private readonly progress = this.store.selectSignal(ProgressState.getAll);
    public readonly current = computed(() => summarize({ tests: this.tests(), progress: this.progress() }));

    public readonly backups = signal<BackupMeta[]>([]);
    public readonly busy = signal(false);

    public readonly reasonLabels = REASON_LABELS;
    public readonly describe = describeSummary;
    public readonly isEmpty = isEmptySummary;

    constructor() {
        effect(() => {
            this.backup.version();
            this.refresh();
        });
    }

    public async create() {
        await this.run(async () => {
            const meta = await this.backup.createManual();
            this.notify(meta ? 'Резервну копію створено.' : 'Поки немає даних для збереження.');
        });
    }

    public async restore(meta: BackupMeta) {
        const date = new Intl.DateTimeFormat('uk-UA', { dateStyle: 'short', timeStyle: 'short' }).format(meta.createdAt);
        const confirmed = await this.confirm({
            title: `Відновити копію від ${date}?`,
            message:
                `${describeSummary(meta.summary)}. Поточні результати й прогрес буде замінено. ` +
                'Поточний стан теж збережеться як резервна копія, тож це можна буде скасувати.',
            confirmText: 'Відновити',
        });
        if (!confirmed) {
            return;
        }
        await this.run(async () => {
            await this.backup.restore(meta.id);
            this.notify('Дані відновлено.');
        });
    }

    public exportToFile() {
        this.backup.exportToFile();
    }

    public async onFileSelected(event: Event) {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        // Lets the same file be picked again.
        input.value = '';
        if (!file) {
            return;
        }

        const confirmed = await this.confirm({
            title: 'Відновити з файлу?',
            message:
                'Поточні результати й прогрес буде замінено даними з файлу. ' +
                'Поточний стан теж збережеться як резервна копія.',
            confirmText: 'Відновити',
        });
        if (!confirmed) {
            return;
        }

        await this.run(async () => {
            try {
                const summary = await this.backup.importFromFile(file);
                this.notify(`Дані відновлено з файлу. ${describeSummary(summary)}.`);
            } catch {
                this.notify('Цей файл не є резервною копією тестів ПДР.');
            }
        });
    }

    private async refresh() {
        try {
            this.backups.set(await this.backup.list());
        } catch {
            this.backups.set([]);
        }
    }

    private async run(task: () => Promise<void>) {
        this.busy.set(true);
        try {
            await task();
        } catch (error) {
            console.error(error);
            this.notify('Не вдалося виконати дію. Спробуйте ще раз або збережіть копію у файл.');
        } finally {
            this.busy.set(false);
            this.refresh();
        }
    }

    private confirm(data: ConfirmDialogData): Promise<boolean> {
        return firstValueFrom(this.dialog.open(ConfirmDialogComponent, { data }).afterClosed()).then(Boolean);
    }

    private notify(message: string) {
        this.snackBar.open(message, 'OK', { duration: 6000 });
    }
}
