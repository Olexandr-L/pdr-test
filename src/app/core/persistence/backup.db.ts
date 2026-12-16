import { DataSummary, RawPersistedData } from './persisted-data';

export type BackupReason =
    /** On start and periodically while the data changes. */
    | 'auto'
    /** Right before results or answers were removed or reduced. */
    | 'beforeChange'
    /** Right before restoring a backup or importing a file. */
    | 'beforeRestore'
    /** A stored value could not be read; this keeps the original. */
    | 'corrupt'
    | 'manual';

export interface BackupMeta {
    id: number;
    createdAt: number;
    reason: BackupReason;
    fingerprint: string;
    summary: DataSummary;
}

interface BackupData extends RawPersistedData {
    id: number;
}

const DB_NAME = 'pdr-backups';
const DB_VERSION = 1;
/** Small records, listed often. */
const META = 'meta';
/** The data itself, read only to restore. */
const DATA = 'data';
/** Safari has had bugs where opening a database never completes: never wait for it forever. */
const OPEN_TIMEOUT_MS = 4000;

function request<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

function done(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
    });
}

/** Backups in IndexedDB: separate from localStorage and its quota, so they survive what breaks it. */
export class BackupDb {
    private db: Promise<IDBDatabase> | null = null;

    public async list(): Promise<BackupMeta[]> {
        const db = await this.open();
        const metas = await request<BackupMeta[]>(db.transaction(META).objectStore(META).getAll());
        return metas.sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
    }

    public async get(id: number): Promise<RawPersistedData | null> {
        const db = await this.open();
        const data = await request<BackupData | undefined>(db.transaction(DATA).objectStore(DATA).get(id));
        return data ? { tests: data.tests, progress: data.progress } : null;
    }

    public async add(meta: Omit<BackupMeta, 'id'>, data: RawPersistedData): Promise<BackupMeta> {
        const db = await this.open();
        const tx = db.transaction([META, DATA], 'readwrite');
        const id = (await request(tx.objectStore(META).add(meta))) as number;
        tx.objectStore(DATA).put({ id, tests: data.tests, progress: data.progress } satisfies BackupData);
        await done(tx);
        return { ...meta, id };
    }

    public async delete(ids: number[]): Promise<void> {
        if (!ids.length) {
            return;
        }
        const db = await this.open();
        const tx = db.transaction([META, DATA], 'readwrite');
        ids.forEach((id) => {
            tx.objectStore(META).delete(id);
            tx.objectStore(DATA).delete(id);
        });
        await done(tx);
    }

    private open(): Promise<IDBDatabase> {
        this.db ??= new Promise<IDBDatabase>((resolve, reject) => {
            if (typeof indexedDB === 'undefined') {
                reject(new Error('IndexedDB is not available'));
                return;
            }
            const timer = setTimeout(() => reject(new Error('IndexedDB did not open in time')), OPEN_TIMEOUT_MS);
            const req = indexedDB.open(DB_NAME, DB_VERSION);

            req.onupgradeneeded = () => {
                req.result.createObjectStore(META, { keyPath: 'id', autoIncrement: true });
                req.result.createObjectStore(DATA, { keyPath: 'id' });
            };
            req.onsuccess = () => {
                clearTimeout(timer);
                const db = req.result;
                // Another tab upgraded the database, or the browser closed it: reopen next time.
                db.onversionchange = () => {
                    db.close();
                    this.db = null;
                };
                db.onclose = () => (this.db = null);
                resolve(db);
            };
            req.onerror = () => {
                clearTimeout(timer);
                reject(req.error);
            };
        }).catch((error) => {
            // Let the next call try again.
            this.db = null;
            throw error;
        });
        return this.db;
    }
}
