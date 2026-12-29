/**
 * The only module that touches the Firebase SDK. Loaded lazily (dynamic import) so the SDK
 * stays out of the initial bundle.
 *
 * Data layout, one document per record (a single document is capped at 1 MiB):
 *   users/{uid}/tests/{testId}         a finished run, never changed
 *   users/{uid}/progress/{categoryId}  an unfinished topic run, or a tombstone
 *   users/{uid}/answers/{cat}_{q}      the latest answer to a question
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
import type { AnswerRecord, TestData } from '../interfaces/questions.interfaces';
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

/** Firestore allows 500 writes and 10 MiB per batch; a learning run alone can be ~100 KB. */
const BATCH_MAX_WRITES = 400;
const BATCH_MAX_CHARS = 2_000_000;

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

    public watchAnswers(uid: string, next: (info: SnapshotInfo<unknown>) => void, error: (e: unknown) => void) {
        return this.watch(uid, 'answers', next, error);
    }

    public async write(uid: string, tests: TestData[], progress: CloudProgress[], answers: AnswerRecord[] = []): Promise<void> {
        const writes = [
            ...tests.map((test) => ({ path: ['tests', String(test.id)], data: test })),
            ...progress.map((item) => ({ path: ['progress', String(item.categoryId)], data: item })),
            ...answers.map((item) => ({ path: ['answers', `${item.categoryId}_${item.questionId}`], data: item })),
        ];

        let batch = writeBatch(this.db);
        let count = 0;
        let chars = 0;

        for (const { path, data } of writes) {
            const size = JSON.stringify(data).length;
            if (count > 0 && (count >= BATCH_MAX_WRITES || chars + size > BATCH_MAX_CHARS)) {
                await batch.commit();
                batch = writeBatch(this.db);
                count = 0;
                chars = 0;
            }
            batch.set(doc(this.db, 'users', uid, ...path), data as object);
            count++;
            chars += size;
        }
        if (count > 0) {
            await batch.commit();
        }
    }

    private watch(
        uid: string,
        name: 'tests' | 'progress' | 'answers',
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
