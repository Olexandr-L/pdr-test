import { inject, Injectable, signal } from '@angular/core';
import { Store } from '@ngxs/store';
import { ProgressState } from '../storages/progress/progress.state';
import { TestsState } from '../storages/tests/tests.state';
import { BackupActions } from './backup.actions';
import { BackupDb, BackupMeta, BackupReason } from './backup.db';
import {
    DataSummary,
    fingerprint,
    isCorrupt,
    isEmptySummary,
    parsePersisted,
    PersistedData,
    PersistedKey,
    PERSISTED_KEYS,
    PROGRESS_KEY,
    RawPersistedData,
    sanitizeProgress,
    sanitizeTests,
    summarize,
    TESTS_KEY,
} from './persisted-data';
import { SafeStorageEngine, StorageWrite } from './safe-storage.engine';

/** The app must start even if IndexedDB is slow or hangs. */
const INIT_TIMEOUT_MS = 3000;
/** Periodic backups while answering: at most one per this interval... */
const AUTO_INTERVAL_MS = 2 * 60_000;
/** ...and not sooner than this after the first change. */
const AUTO_DELAY_MS = 15_000;
/** Retention: the latest automatic backups, the latest manual ones, and the newest one of each recent day. */
const KEEP_RECENT = 12;
const KEEP_MANUAL = 10;
const KEEP_DAYS = 7;

const FILE_APP_ID = 'pdr-test';

export interface BackupFile {
    app: typeof FILE_APP_ID;
    version: 1;
    exportedAt: number;
    tests: unknown;
    progress: unknown;
}

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Restore points for results and topic progress, kept in IndexedDB (separate from localStorage).
 *
 * - A backup on start, then periodically while the data changes, and when the page is hidden.
 * - A backup right before any change that removes results or answers.
 * - On start, if the stored data is missing or unreadable while a backup exists,
 *   the data is restored from the latest backup automatically.
 * - Manual backups, restore of any backup, export to and import from a file.
 */
@Injectable({ providedIn: 'root' })
export class BackupService {
    private readonly engine = inject(SafeStorageEngine);
    private readonly store = inject(Store);
    private readonly db = new BackupDb();

    private readonly _available = signal(true);
    /** false when IndexedDB does not work: only export to a file is left. */
    public readonly available = this._available.asReadonly();

    private readonly _recovered = signal<BackupMeta | null>(null);
    /** Set when the data was restored automatically on start. */
    public readonly recovered = this._recovered.asReadonly();

    private readonly _version = signal(0);
    /** Changes whenever the list of backups changes. */
    public readonly version = this._version.asReadonly();

    /** IndexedDB operations run one at a time, so pruning never races with adding. */
    private queue: Promise<unknown> = Promise.resolve();
    private autoTimer: ReturnType<typeof setTimeout> | null = null;
    private lastAutoAt = 0;

    /** App initializer: runs after the store has read localStorage and before the first page opens. */
    public init(): Promise<void> {
        this.watch();
        const startup = this.startup().catch((error) => {
            console.error('Backups are not available', error);
            this._available.set(false);
        });
        return Promise.race([startup, delay(INIT_TIMEOUT_MS)]);
    }

    public list(): Promise<BackupMeta[]> {
        return this.enqueue(() => this.db.list());
    }

    public createManual(): Promise<BackupMeta | null> {
        return this.save('manual', this.readRaw());
    }

    public async restore(id: number): Promise<DataSummary> {
        const raw = await this.enqueue(() => this.db.get(id));
        const data = raw ? parsePersisted(raw) : {};
        if (!data.tests && !data.progress) {
            throw new Error('The backup has no readable data');
        }
        await this.apply(data);
        return summarize(data);
    }

    public currentSummary(): DataSummary {
        return summarize(this.currentData());
    }

    public exportToFile(): void {
        const { tests, progress } = this.currentData();
        const file: BackupFile = { app: FILE_APP_ID, version: 1, exportedAt: Date.now(), tests, progress };
        const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `pdr-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }

    /** Throws if the file is not a backup of this app. */
    public async importFromFile(file: File): Promise<DataSummary> {
        let parsed: Partial<BackupFile>;
        try {
            parsed = JSON.parse(await file.text());
        } catch {
            throw new Error('Not a JSON file');
        }
        if (parsed?.app !== FILE_APP_ID) {
            throw new Error('Not a backup of this app');
        }
        const data: PersistedData = { tests: sanitizeTests(parsed.tests), progress: sanitizeProgress(parsed.progress) };
        await this.apply(data);
        return summarize(data);
    }

    /** Keeps the current state as a backup first, so a restore can always be undone. */
    private async apply(data: Partial<PersistedData>) {
        try {
            await this.save('beforeRestore', this.readRaw());
        } catch (error) {
            // The user confirmed the restore; a broken IndexedDB must not block it.
            console.error('Could not back up the current data before restoring', error);
        }
        this.store.dispatch(new BackupActions.Restore(data));
    }

    private async startup() {
        // Asks the browser not to evict the data under storage pressure. Best effort: may be refused.
        navigator.storage?.persist?.().catch(() => false);

        // Read synchronously, before any page can write over it.
        const raw = this.readRaw();
        const corrupt = PERSISTED_KEYS.filter((key) => isCorrupt(raw[key]));
        const missing = PERSISTED_KEYS.filter((key) => raw[key] === null);

        if (corrupt.length) {
            // Keep the unreadable original: it is overwritten with the next save.
            await this.save('corrupt', raw);
        }
        if (corrupt.length || missing.length) {
            await this.recover([...corrupt, ...missing], raw);
        }
        await this.save('auto', this.readRaw());
        this.lastAutoAt = Date.now();
    }

    /** Restores lost keys from the latest backup that has data. */
    private async recover(keys: PersistedKey[], before: RawPersistedData) {
        const metas = await this.list();
        const latest = metas.find((meta) => meta.reason !== 'corrupt' && !isEmptySummary(meta.summary));
        const raw = latest && (await this.enqueue(() => this.db.get(latest.id)));
        if (!latest || !raw) {
            return;
        }

        const parsed = parsePersisted(raw);
        const data: Partial<PersistedData> = {};
        keys.forEach((key) => {
            if (key === TESTS_KEY && parsed.tests) {
                data.tests = parsed.tests;
            }
            if (key === PROGRESS_KEY && parsed.progress) {
                data.progress = parsed.progress;
            }
        });
        if (isEmptySummary(summarize(data))) {
            return;
        }

        // If startup was slow, the user may already have new data in these keys: never overwrite it.
        const hasNewData = keys.some((key) => {
            const current = this.engine.current(key);
            return current !== before[key] && !isEmptySummary(summarize(parsePersisted({ [key]: current })));
        });
        if (hasNewData) {
            return;
        }

        this.store.dispatch(new BackupActions.Restore(data));
        this._recovered.set(latest);
    }

    private watch() {
        this.engine.writes.subscribe((write) => this.onWrite(write));

        // On phones the page may be killed in the background: back up when it is hidden.
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') {
                this.flushAuto();
            }
        });
        window.addEventListener('pagehide', () => this.flushAuto());
    }

    private onWrite({ key, previous, value }: StorageWrite) {
        if (this.losesData(key, previous, value)) {
            const raw = this.readRaw();
            raw[key as PersistedKey] = previous;
            this.saveQuietly('beforeChange', raw);
        }
        this.scheduleAuto();
    }

    /** Results removed, or fewer answers in unfinished topics (a topic finished, a restore, a bug...). */
    private losesData(key: string, previous: string | null, value: string): boolean {
        if (previous === null || !(PERSISTED_KEYS as readonly string[]).includes(key)) {
            return false;
        }
        const before = summarize(parsePersisted({ [key]: previous }));
        const after = summarize(parsePersisted({ [key]: value }));
        return after.tests < before.tests || after.answered < before.answered;
    }

    private scheduleAuto() {
        if (this.autoTimer) {
            return;
        }
        const wait = Math.max(AUTO_DELAY_MS, this.lastAutoAt + AUTO_INTERVAL_MS - Date.now());
        this.autoTimer = setTimeout(() => this.flushAuto(), wait);
    }

    private flushAuto() {
        if (!this.autoTimer) {
            return;
        }
        clearTimeout(this.autoTimer);
        this.autoTimer = null;
        this.lastAutoAt = Date.now();
        this.saveQuietly('auto', this.readRaw());
    }

    private saveQuietly(reason: BackupReason, raw: RawPersistedData) {
        this.save(reason, raw).catch((error) => {
            console.error('Backup failed', error);
            this._available.set(false);
        });
    }

    private save(reason: BackupReason, raw: RawPersistedData): Promise<BackupMeta | null> {
        return this.enqueue(async () => {
            if (raw.tests === null && raw.progress === null) {
                return null;
            }
            const summary = summarize(parsePersisted(raw));
            if (reason !== 'corrupt' && isEmptySummary(summary)) {
                return null;
            }
            const print = fingerprint(raw);
            const [latest] = await this.db.list();
            if (reason !== 'manual' && latest?.fingerprint === print) {
                return latest;
            }

            const meta = await this.db.add({ createdAt: Date.now(), reason, fingerprint: print, summary }, raw);
            await this.prune();
            this._available.set(true);
            this._version.update((version) => version + 1);
            return meta;
        });
    }

    private async prune() {
        const metas = await this.db.list();
        const keep = new Set<number>();

        metas.filter((meta) => meta.reason !== 'manual').slice(0, KEEP_RECENT).forEach((meta) => keep.add(meta.id));
        metas.filter((meta) => meta.reason === 'manual').slice(0, KEEP_MANUAL).forEach((meta) => keep.add(meta.id));

        const days = new Set<string>();
        for (const meta of metas) {
            const day = new Date(meta.createdAt).toDateString();
            if (days.has(day) || isEmptySummary(meta.summary)) {
                continue;
            }
            if (days.size >= KEEP_DAYS) {
                break;
            }
            days.add(day);
            keep.add(meta.id);
        }

        await this.db.delete(metas.filter((meta) => !keep.has(meta.id)).map((meta) => meta.id));
    }

    private enqueue<T>(task: () => Promise<T>): Promise<T> {
        const result = this.queue.then(task);
        this.queue = result.catch(() => undefined);
        return result;
    }

    private readRaw(): RawPersistedData {
        return { tests: this.engine.current(TESTS_KEY), progress: this.engine.current(PROGRESS_KEY) };
    }

    private currentData(): PersistedData {
        return {
            tests: this.store.selectSnapshot(TestsState.getAllTests),
            progress: this.store.selectSnapshot(ProgressState.getAll),
        };
    }
}
