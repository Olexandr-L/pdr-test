import { inject, Injectable } from '@angular/core';
import { Store } from '@ngxs/store';
import { ANSWERS_KEY, parseJson, PersistedData, PROGRESS_KEY, sanitize, TESTS_KEY } from './persisted-data';
import { PersistedDataActions } from './persisted-data.actions';
import { SafeStorageEngine } from './safe-storage.engine';

const KEYS = [TESTS_KEY, PROGRESS_KEY, ANSWERS_KEY] as const;

/**
 * Takes over what other tabs save. Every tab keeps all the data in memory and writes it as a whole,
 * so a tab with old data would erase the results of the others.
 */
@Injectable({ providedIn: 'root' })
export class TabSyncService {
    private readonly store = inject(Store);
    private readonly storage = inject(SafeStorageEngine);

    public init(): void {
        window.addEventListener('storage', () => this.refresh());
        // A frozen tab, or a page restored by "Back", gets no storage events: check before it is used again.
        window.addEventListener('pageshow', () => this.refresh());
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                this.refresh();
            }
        });
    }

    private refresh(): void {
        const data: Partial<PersistedData> = {};
        for (const key of KEYS) {
            // Removed or broken data is not taken over: this tab still has the good copy.
            const value = parseJson(this.storage.takeExternalChange(key));
            if (value !== undefined) {
                Object.assign(data, { [key]: sanitize(key, value) });
            }
        }
        if (Object.keys(data).length) {
            this.store.dispatch(new PersistedDataActions.Replace(data));
        }
    }
}
