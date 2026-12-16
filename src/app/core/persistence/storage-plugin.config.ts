import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { STORAGE_ENGINE, withNgxsStoragePlugin } from '@ngxs/storage-plugin';
import { ProgressState } from '../storages/progress/progress.state';
import { TestsState } from '../storages/tests/tests.state';
import { parseJson, sanitize } from './persisted-data';
import { SafeStorageEngine } from './safe-storage.engine';

/**
 * State is immutable, so an unchanged slice is the same object: its JSON is reused instead of
 * serializing the whole results history again after every action.
 */
const serialized = new WeakMap<object, string>();

function serialize(value: unknown): string {
    if (typeof value !== 'object' || value === null) {
        return JSON.stringify(value);
    }
    let json = serialized.get(value);
    if (json === undefined) {
        json = JSON.stringify(value);
        serialized.set(value, json);
    }
    return json;
}

/**
 * Persists results and topic progress.
 *
 * Reading never fails: a value that cannot be parsed or has a wrong shape becomes the default
 * (or keeps its valid records) instead of the plugin's `{}`, which broke the results list.
 * The unreadable original stays in storage until the backup service has saved it and tried
 * to recover from a backup (see BackupService.init).
 */
export function withPersistence(): EnvironmentProviders {
    return makeEnvironmentProviders([
        withNgxsStoragePlugin({
            keys: [TestsState, ProgressState],
            serialize,
            deserialize: parseJson,
            afterDeserialize: (value: unknown, key: string) => sanitize(key, value),
        }),
        { provide: STORAGE_ENGINE, useExisting: SafeStorageEngine },
    ]);
}
