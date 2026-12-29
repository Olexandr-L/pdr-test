/**
 * The only module that touches the Firebase SDK. Loaded lazily (dynamic import) so the SDK
 * stays out of the initial bundle.
 *
 * Data layout, one document per record (a single document is capped at 1 MiB):
 *   users/{uid}/tests/{testId}         a finished run, never changed
 *   users/{uid}/progress/{categoryId}  an unfinished topic run, or a tombstone
 */
import { FirebaseOptions, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
    collection,
    doc,
    Firestore,
    initializeFirestore,
    onSnapshot,
    QuerySnapshot,
    writeBatch,
} from 'firebase/firestore';
import type { TestData } from '../interfaces/questions.interfaces';
import type { CloudProgress } from './cloud-merge';

export interface CloudUser {
    uid: string;
    name: string | null;
    email: string | null;
}

export interface SnapshotInfo<T> {
    items: T[];
    /** Served from the local cache only: the server has not been reached yet. */
    fromCache: boolean;
    hasPendingWrites: boolean;
}

/** Keeps every batch well under Firestore's request size limit (a learning run can be ~100 KB). */
const BATCH_SIZE = 20;

export class CloudClient {
    private readonly app;
    private readonly auth;
    private readonly db: Firestore;

    constructor(config: FirebaseOptions) {
        this.app = initializeApp(config);
        this.auth = getAuth(this.app);
        this.auth.languageCode = 'uk';
        // Old records have optional fields (e.g. categoryId of an exam): skip them instead of failing.
        this.db = initializeFirestore(this.app, { ignoreUndefinedProperties: true });
    }

    public onUser(callback: (user: CloudUser | null) => void): () => void {
        return onAuthStateChanged(this.auth, (user: User | null) =>
            callback(user ? { uid: user.uid, name: user.displayName, email: user.email } : null),
        );
    }

    /**
     * Must be called straight from a tap/click handler, with no await before it:
     * Safari blocks popups that are not a direct result of a user action.
     * A popup and not a redirect: the redirect flow breaks in Safari on sites not hosted on the auth domain.
     */
    public signIn(): Promise<unknown> {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        return signInWithPopup(this.auth, provider);
    }

    public signOut(): Promise<void> {
        return signOut(this.auth);
    }

    public watchTests(uid: string, next: (info: SnapshotInfo<unknown>) => void, error: (e: unknown) => void) {
        return this.watch(uid, 'tests', next, error);
    }

    public watchProgress(uid: string, next: (info: SnapshotInfo<unknown>) => void, error: (e: unknown) => void) {
        return this.watch(uid, 'progress', next, error);
    }

    public async write(uid: string, tests: TestData[], progress: CloudProgress[]): Promise<void> {
        const writes = [
            ...tests.map((test) => ({ path: ['tests', String(test.id)], data: test })),
            ...progress.map((item) => ({ path: ['progress', String(item.categoryId)], data: item })),
        ];

        for (let i = 0; i < writes.length; i += BATCH_SIZE) {
            const batch = writeBatch(this.db);
            writes.slice(i, i + BATCH_SIZE).forEach(({ path, data }) =>
                batch.set(doc(this.db, 'users', uid, ...path), data as object),
            );
            await batch.commit();
        }
    }

    private watch(
        uid: string,
        name: 'tests' | 'progress',
        next: (info: SnapshotInfo<unknown>) => void,
        error: (e: unknown) => void,
    ): () => void {
        return onSnapshot(
            collection(this.db, 'users', uid, name),
            { includeMetadataChanges: true },
            (snapshot: QuerySnapshot) =>
                next({
                    items: snapshot.docs.map((item) => item.data()),
                    fromCache: snapshot.metadata.fromCache,
                    hasPendingWrites: snapshot.metadata.hasPendingWrites,
                }),
            error,
        );
    }
}
