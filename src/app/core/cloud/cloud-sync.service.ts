import { computed, inject, Injectable, signal } from '@angular/core';
import { Store } from '@ngxs/store';
import { combineLatest, Subscription } from 'rxjs';
import type { TestData } from '../interfaces/questions.interfaces';
import { AnswerMap, PersistedData, sanitizeAnswerLog, sanitizeProgress, sanitizeTests } from '../persistence/persisted-data';
import { AnswersState } from '../storages/answers/answers.state';
import { ProgressState } from '../storages/progress/progress.state';
import { TestsState } from '../storages/tests/tests.state';
import { CloudActions } from './cloud.actions';
import { CloudProgress, isTombstone, mergeCloudIntoLocal, pendingPushes } from './cloud-merge';
import type { CloudClient, CloudUser, SnapshotInfo } from './firebase-client';
import { firebaseConfig } from './firebase.config';

export type CloudStatus =
    /** The SDK is loading. */
    | 'loading'
    /** The SDK could not be loaded. */
    | 'unavailable'
    | 'signedOut'
    | 'syncing'
    | 'synced'
    /** Signed in, but the server cannot be reached: changes are sent once it can. */
    | 'offline'
    | 'error';

export const CLOUD_STATUS_LABELS: Record<CloudStatus, string> = {
    loading: 'Підключення…',
    unavailable: 'Хмара недоступна',
    signedOut: 'Не підключено',
    syncing: 'Синхронізація…',
    synced: 'Синхронізовано',
    offline: 'Немає інтернету: збережеться пізніше',
    error: 'Помилка синхронізації',
};

/** Answers come one after another: send them in one go instead of one write per click. */
const PUSH_DELAY_MS = 1500;
const RETRY_DELAY_MS = 30_000;

const errorCode = (error: unknown): string => (error as { code?: string } | null)?.code ?? '';

function authErrorMessage(error: unknown): string | null {
    switch (errorCode(error)) {
        case 'auth/popup-closed-by-user':
        case 'auth/cancelled-popup-request':
        case 'auth/user-cancelled':
            return null;
        case 'auth/popup-blocked':
            return 'Браузер заблокував вікно входу. Дозволь спливаючі вікна для сайту й спробуй ще раз.';
        case 'auth/unauthorized-domain':
            return 'Цей сайт не додано до дозволених доменів у Firebase (Authentication → Settings → Authorized domains).';
        case 'auth/operation-not-allowed':
            return 'Вхід через Google не увімкнено у Firebase (Authentication → Sign-in method).';
        case 'auth/network-request-failed':
            return 'Немає з’єднання з інтернетом.';
        default:
            return 'Не вдалося увійти. Спробуй ще раз.';
    }
}

function syncErrorMessage(error: unknown): string {
    switch (errorCode(error)) {
        case 'permission-denied':
            return 'Немає доступу до хмарних даних: перевірте правила Firestore.';
        case 'resource-exhausted':
            return 'Перевищено безкоштовний ліміт хмари на сьогодні. Синхронізація продовжиться пізніше.';
        default:
            return 'Помилка синхронізації. Дані збережено на пристрої, спробуємо ще раз.';
    }
}

function parseCloudProgress(items: unknown[]): Record<number, CloudProgress> {
    const result: Record<number, CloudProgress> = {};
    for (const item of items) {
        const value = item as Partial<CloudProgress> | null;
        if (
            value &&
            (value as { deleted?: unknown }).deleted === true &&
            typeof value.categoryId === 'number' &&
            typeof value.updatedAt === 'number'
        ) {
            result[value.categoryId] = { categoryId: value.categoryId, deleted: true, updatedAt: value.updatedAt };
            continue;
        }
        Object.assign(result, sanitizeProgress({ [String(value?.categoryId)]: value }));
    }
    return result;
}

const topicsOf = (data: PersistedData) => new Set(Object.keys(data.progress).map(Number));

let legacyBackupsDropped = false;

/**
 * Earlier versions kept restore points in IndexedDB ("pdr-backups"). The cloud replaces them:
 * the database is deleted, but only once the data has reached the cloud.
 */
function dropLegacyBackups() {
    if (legacyBackupsDropped) {
        return;
    }
    legacyBackupsDropped = true;
    try {
        indexedDB?.deleteDatabase('pdr-backups');
    } catch {
        // Nothing to clean up, or IndexedDB is not available.
    }
}

/**
 * Keeps results, topic progress and the answer log in Firestore, under the signed-in Google account.
 *
 * The local store stays the source of truth for the app; the cloud is merged into it
 * (results are only added, topic runs: the newer wins) and gets whatever it is missing.
 * So after the browser wipes the site data, signing in again brings everything back,
 * and the same account sees the same progress on every device.
 */
@Injectable({ providedIn: 'root' })
export class CloudSyncService {
    private readonly store = inject(Store);
    private client: CloudClient | null = null;
    private stopSession: (() => void) | null = null;

    private readonly _status = signal<CloudStatus>('loading');
    public readonly status = this._status.asReadonly();

    private readonly _user = signal<CloudUser | null>(null);
    public readonly user = this._user.asReadonly();

    private readonly _error = signal<string | null>(null);
    public readonly error = this._error.asReadonly();

    private readonly _signingIn = signal(false);
    public readonly signingIn = this._signingIn.asReadonly();

    public readonly signedIn = computed(() => this._user() !== null);

    /** Loads the SDK in the background; never blocks the start of the app. */
    public init(): void {
        import('./firebase-client')
            .then(({ CloudClient }) => {
                this.client = new CloudClient(firebaseConfig);
                this.client.onUser((user) => this.onUser(user));
            })
            .catch((error) => {
                console.error('Could not load Firebase', error);
                this._status.set('unavailable');
            });
    }

    /** Call straight from a click handler (see CloudClient.signIn). */
    public signIn(): void {
        if (!this.client || this._signingIn()) {
            return;
        }
        this._error.set(null);
        this._signingIn.set(true);
        this.client
            .signIn()
            .catch((error) => {
                console.error('Sign-in failed', error);
                this._error.set(authErrorMessage(error));
            })
            .finally(() => this._signingIn.set(false));
    }

    /** The data stays on this device. */
    public signOut(): void {
        this.client?.signOut().catch((error) => console.error('Sign-out failed', error));
    }

    public retry(): void {
        this.onUser(this._user());
    }

    private onUser(user: CloudUser | null) {
        this.stopSession?.();
        this.stopSession = null;
        this._user.set(user);
        this._error.set(null);

        if (!user) {
            this._status.set('signedOut');
            return;
        }
        this._status.set('syncing');
        this.stopSession = this.startSession(this.client!, user.uid);
    }

    private startSession(client: CloudClient, uid: string): () => void {
        const cloudTests = new Map<number, TestData>();
        let cloudProgress: Record<number, CloudProgress> = {};
        let cloudAnswers: AnswerMap = {};
        const latest: Partial<Record<'tests' | 'progress' | 'answers', SnapshotInfo<unknown>>> = {};
        /** A snapshot from the server (not only the cache) arrived; before that "empty" means "unknown". */
        const fromServer = { tests: false, progress: false, answers: false };
        /** Local topics at the last check, to notice a run that was finished or removed. */
        let knownTopics: Set<number> | null = null;
        const removedTopics = new Set<number>();
        let pushTimer: ReturnType<typeof setTimeout> | null = null;
        let pushing = false;
        let pushAgain = false;
        let failed = false;
        let stopped = false;

        const local = (): PersistedData => ({
            tests: this.store.selectSnapshot(TestsState.getAllTests),
            progress: this.store.selectSnapshot(ProgressState.getAll),
            answers: this.store.selectSnapshot(AnswersState.getAll),
        });
        const ready = () => fromServer.tests && fromServer.progress && fromServer.answers;
        const snapshots = () => [latest.tests, latest.progress, latest.answers];

        const updateStatus = () => {
            if (stopped) {
                return;
            }
            if (failed) {
                this._status.set('error');
            } else if (!ready()) {
                // Started without internet: Firestore gives up waiting and reports its empty cache.
                this._status.set(snapshots().some((info) => info?.fromCache) ? 'offline' : 'syncing');
            } else if (snapshots().some((info) => info?.fromCache)) {
                this._status.set('offline');
            } else if (pushing || snapshots().some((info) => info?.hasPendingWrites)) {
                this._status.set('syncing');
            } else {
                this._status.set('synced');
                dropLegacyBackups();
            }
        };

        const schedulePush = (delay: number) => {
            if (stopped || (pushTimer && delay > 0)) {
                return;
            }
            if (pushTimer) {
                clearTimeout(pushTimer);
            }
            pushTimer = setTimeout(() => {
                pushTimer = null;
                void push();
            }, delay);
        };

        const push = async () => {
            if (stopped || !ready()) {
                return;
            }
            if (pushing) {
                pushAgain = true;
                return;
            }
            const pushes = pendingPushes(
                local(),
                new Set(cloudTests.keys()),
                cloudProgress,
                removedTopics,
                cloudAnswers,
            );
            if (!pushes.tests.length && !pushes.progress.length && !pushes.answers.length) {
                return;
            }

            pushing = true;
            updateStatus();
            try {
                // Offline, this waits until the server is reached; the snapshots already show the writes.
                await client.write(uid, pushes.tests, pushes.progress, pushes.answers);
                pushes.progress.filter(isTombstone).forEach(({ categoryId }) => removedTopics.delete(categoryId));
                failed = false;
                this._error.set(null);
            } catch (error) {
                console.error('Cloud write failed', error);
                failed = true;
                this._error.set(syncErrorMessage(error));
                schedulePush(RETRY_DELAY_MS);
            } finally {
                pushing = false;
                updateStatus();
                if (pushAgain) {
                    pushAgain = false;
                    schedulePush(0);
                }
            }
        };

        const onCloud = () => {
            if (stopped || !ready()) {
                updateStatus();
                return;
            }
            const merged = mergeCloudIntoLocal(local(), cloudTests.values(), cloudProgress, cloudAnswers);
            if (merged) {
                this.store.dispatch(new CloudActions.Merge(merged));
            }
            knownTopics ??= topicsOf(local());
            schedulePush(0);
            updateStatus();
        };

        const onError = (error: unknown) => {
            // The listener is closed after an error; "Спробувати ще раз" starts a new session.
            console.error('Cloud sync failed', error);
            failed = true;
            this._error.set(syncErrorMessage(error));
            updateStatus();
        };

        const stopTests = client.watchTests(
            uid,
            (info) => {
                cloudTests.clear();
                sanitizeTests(info.items).forEach((test) => cloudTests.set(test.id, test));
                latest.tests = info;
                fromServer.tests ||= !info.fromCache;
                onCloud();
            },
            onError,
        );
        const stopProgress = client.watchProgress(
            uid,
            (info) => {
                cloudProgress = parseCloudProgress(info.items);
                latest.progress = info;
                fromServer.progress ||= !info.fromCache;
                onCloud();
            },
            onError,
        );

        const stopAnswers = client.watchAnswers(
            uid,
            (info) => {
                cloudAnswers = sanitizeAnswerLog(info.items);
                latest.answers = info;
                fromServer.answers ||= !info.fromCache;
                onCloud();
            },
            onError,
        );

        const localChanges: Subscription = combineLatest([
            this.store.select(TestsState.getAllTests),
            this.store.select(ProgressState.getAll),
            this.store.select(AnswersState.getAll),
        ]).subscribe(() => {
            if (!knownTopics) {
                return;
            }
            const current = topicsOf(local());
            knownTopics.forEach((id) => {
                if (!current.has(id)) {
                    removedTopics.add(id);
                }
            });
            knownTopics = current;
            schedulePush(PUSH_DELAY_MS);
        });

        // Send pending changes before the page goes to the background (it may be killed there).
        const onHidden = () => {
            if (document.visibilityState === 'hidden' && pushTimer) {
                schedulePush(0);
            }
        };
        document.addEventListener('visibilitychange', onHidden);

        return () => {
            stopped = true;
            stopTests();
            stopProgress();
            stopAnswers();
            localChanges.unsubscribe();
            document.removeEventListener('visibilitychange', onHidden);
            if (pushTimer) {
                clearTimeout(pushTimer);
            }
        };
    }
}
