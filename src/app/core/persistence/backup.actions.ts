import type { PersistedData } from './persisted-data';

const ACTION_SCOPE = '[Backup]';

export namespace BackupActions {
    /** Replaces the given parts of the persisted data; the parts left out stay as they are. */
    export class Restore {
        static readonly type = `${ACTION_SCOPE} Restore`;

        constructor(public data: Partial<PersistedData>) { }
    }
}
