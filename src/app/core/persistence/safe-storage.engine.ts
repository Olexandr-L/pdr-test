import { Injectable, signal } from '@angular/core';
import { StorageEngine } from '@ngxs/storage-plugin';
import { Subject } from 'rxjs';

export interface StorageWrite {
    key: string;
    /** The value before this write; null if there was none. */
    previous: string | null;
    value: string;
}

/** localStorage, or null when the browser refuses access to it (blocked site data, some private modes). */
function openLocalStorage(): Storage | null {
    try {
        const storage = window.localStorage;
        storage.getItem('');
        return storage;
    } catch {
        return null;
    }
}

/**
 * Storage engine for the NGXS storage plugin, on top of localStorage.
 *
 * - Never throws. Safari may refuse storage access or run out of quota; the plugin then
 *   loses the write silently. Here the app keeps working from memory, and the failure is
 *   reported (`writeFailed`) so the user can be warned and backups keep the data.
 * - Skips writes of unchanged values: the plugin writes every persisted key after every
 *   action, including the whole results history on each click.
 * - Reports every change (`writes`), for backups.
 */
@Injectable({ providedIn: 'root' })
export class SafeStorageEngine implements StorageEngine {
    private readonly storage = openLocalStorage();

    /** The latest known value of each key, whether or not it reached localStorage. */
    private readonly values = new Map<string, string | null>();
    private readonly failedKeys = new Set<string>();

    private readonly _writeFailed = signal(this.storage === null);
    /** true while the latest data is kept only in memory. */
    public readonly writeFailed = this._writeFailed.asReadonly();

    public readonly writes = new Subject<StorageWrite>();

    public getItem(key: string): string | null {
        if (this.storage) {
            try {
                const value = this.storage.getItem(key);
                this.values.set(key, value);
                return value;
            } catch {
                // Fall back to memory below.
            }
        }
        return this.values.get(key) ?? null;
    }

    public setItem(key: string, value: string): void {
        const previous = this.current(key);

        if (previous === value && !this.failedKeys.has(key)) {
            return;
        }

        this.values.set(key, value);

        if (this.write(key, value)) {
            this.failedKeys.delete(key);
        } else {
            // Retried with the next action: the check above lets the same value through again.
            this.failedKeys.add(key);
        }
        this._writeFailed.set(this.storage === null || this.failedKeys.size > 0);

        if (previous !== value) {
            this.writes.next({ key, previous, value });
        }
    }

    /** The latest value of a key without touching localStorage again if it was already read. */
    public current(key: string): string | null {
        return this.values.has(key) ? this.values.get(key)! : this.getItem(key);
    }

    private write(key: string, value: string): boolean {
        if (!this.storage) {
            return false;
        }
        try {
            this.storage.setItem(key, value);
            return true;
        } catch (error) {
            // Once per failure streak: the write is retried after every action.
            if (!this.failedKeys.has(key)) {
                console.error(`Could not save "${key}" to localStorage`, error);
            }
            return false;
        }
    }
}
