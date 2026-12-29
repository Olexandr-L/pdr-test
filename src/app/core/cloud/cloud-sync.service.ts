import { computed, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { Store } from '@ngxs/store';
import { combineLatest, Subscription } from 'rxjs';
import type { TestData } from '../interfaces/questions.interfaces';
import { AnswerMap, PersistedData, sanitizeAnswerLog, sanitizeProgress, sanitizeTests } from '../persistence/persisted-data';
import { PersistedDataActions } from '../persistence/persisted-data.actions';
import { AnswersState } from '../storages/answers/answers.state';
import { ProgressState } from '../storages/progress/progress.state';
import { TestsState } from '../storages/tests/tests.state';
import { CloudActions } from './cloud.actions';
import { CloudProgress, isTombstone, mergeCloudIntoLocal, pendingPushes } from './cloud-merge';
import { DataOwner, OWNER_KEY } from './data-owner';
import type { CloudClient, CloudUser, SnapshotInfo } from './firebase-client';
import { firebaseConfig } from './firebase.config';

/** What the sync needs from the client; tests put their own in its place. */
export type CloudApi = Pick<
    CloudClient,
    'onUser' | 'signIn' | 'signOut' | 'watchTests' | 'watchProgress' | 'watchAnswers' | 'write'
>;

export const CLOUD_CLIENT_LOADER = new InjectionToken<() => Promise<CloudApi>>('CLOUD_CLIENT_LOADER', {
    providedIn: 'root',
    factory: () => () => import('./firebase-client').then(({ CloudClient }) => new CloudClient(firebaseConfig)),
});

export type CloudStatus =
    /** The SDK is loading. */
    | 'loading'
    /** The SDK could not be loaded. */
    | 'unavailable'
    | 'signedOut'
    /** The data on the device is from another account: waiting for the user to say what to do with it. */
    | 'otherAccount'
    | 'syncing'
    | 'synced'
    /** Signed in, but the server cannot be reached: changes are sent once it can. */
    | 'offline'
    | 'error';

export const CLOUD_STATUS_LABELS: Record<CloudStatus, string> = {
    loading: 'Підключення…',
    unavailable: 'Хмара недоступна',
    signedOut: 'Не підключено',
    otherAccount: 'Обери, що робити з прогресом на пристрої',
    syncing: 'Синхронізація…',
    synced: 'Синхронізовано',
    offline: 'Немає інтернету: збережеться пізніше',
    error: 'Помилка синхронізації',
};

/** Answers come one after another: send them in one go instead of one write per click. */
const PUSH_DELAY_MS = 1500;
const RETRY_DELAY_MS = 30_000;
const MAX_RETRY_DELAY_MS = 10 * 60_000;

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

const isEmpty = ({ tests, progress, answers }: PersistedData) =>
    !tests.length && !Object.keys(progress).length && !Object.keys(answers).length;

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
 *
 * Data synced with one account is not sent to another one until the user agrees (see DataOwner).
 */
@Injectable({ providedIn: 'root' })
export class CloudSyncService {
    private readonly store = inject(Store);
    private readonly owner = inject(DataOwner);
    private readonly loadClient = inject(CLOUD_CLIENT_LOADER);
    private client: CloudApi | null = null;
    private stopSession: (() => void) | null = null;
    /** Grows while the cloud keeps refusing. */
    private restartDelay = RETRY_DELAY_MS;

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
        this.loadClient()
            .then((client) => {
                this.client = client;
                client.onUser((user) => this.onUser(user));
            })
            .catch((error) => {
                console.error('Could not load Firebase', error);
                this._status.set('unavailable');
            });

        // The question about another account's data was answered in another tab.
        window.addEventListener('storage', ({ key }) => {
            if (key === OWNER_KEY && this._status() === 'otherAccount') {
                this.onUser(this._user());
            }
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

    /** Answers to 'otherAccount': add the data on the device to the signed-in account... */
    public keepLocalData(): void {
        this.takeOver();
    }

    /** ...or remove it from the device; the data of the signed-in account comes from the cloud. */
    public discardLocalData(): void {
        if (this._status() === 'otherAccount') {
            this.store.dispatch(new PersistedDataActions.Replace({ tests: [], progress: {}, answers: {} }));
            this.takeOver();
        }
    }

    private takeOver() {
        const user = this._user();
        if (user && this._status() === 'otherAccount') {
            this.owner.set(user.uid);
            this.onUser(user);
        }
    }

    private localData(): PersistedData {
        return {
            tests: this.store.selectSnapshot(TestsState.getAllTests),
            progress: this.store.selectSnapshot(ProgressState.getAll),
            answers: this.store.selectSnapshot(AnswersState.getAll),
        };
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

        const owner = this.owner.get();
        if (owner !== null && owner !== user.uid && !isEmpty(this.localData())) {
            this._status.set('otherAccount');
            return;
        }
        this.owner.set(user.uid);
        this._status.set('syncing');
        this.restartDelay = RETRY_DELAY_MS;
        this.stopSession = this.startSession(this.client!, user.uid);
    }

    private startSession(client: CloudApi, uid: string): () => void {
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
        /** A listener was closed by an error: the copy of the cloud is out of date until the session is restarted. */
        let broken = false;
        let restartTimer: ReturnType<typeof setTimeout> | null = null;
        let stopped = false;

        const local = () => this.localData();
        /** Another tab may have given the data on the device to another account. */
        const isOwner = () => this.owner.get() === uid;
        const ready = () => fromServer.tests && fromServer.progress && fromServer.answers;
        const snapshots = () => [latest.tests, latest.progress, latest.answers];

        const updateStatus = () => {
            if (stopped) {
                return;
            }
            if (failed || broken) {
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
            if (stopped || broken || !ready() || !isOwner()) {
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
                if (!stopped && !broken) {
                    this._error.set(null);
                }
            } catch (error) {
                console.error('Cloud write failed', error);
                if (stopped) {
                    return;
                }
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
            if (stopped || broken || !ready() || !isOwner()) {
                updateStatus();
                return;
            }
            this.restartDelay = RETRY_DELAY_MS;
            if (!failed) {
                this._error.set(null);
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
            if (stopped || broken) {
                return;
            }
            // The listener is closed after an error: only a new session hears about changes again.
            // It starts by itself after a while, or right away with "Спробувати ще раз".
            console.error('Cloud sync failed', error);
            broken = true;
            this._error.set(syncErrorMessage(error));
            updateStatus();
            restartTimer = setTimeout(() => {
                this.stopSession?.();
                this.stopSession = this.startSession(client, uid);
            }, this.restartDelay);
            this.restartDelay = Math.min(this.restartDelay * 2, MAX_RETRY_DELAY_MS);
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
            if (restartTimer) {
                clearTimeout(restartTimer);
            }
        };
    }
}
