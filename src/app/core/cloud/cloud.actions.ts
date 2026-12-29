import type { PersistedData } from '../persistence/persisted-data';

const ACTION_SCOPE = '[Cloud]';

export namespace CloudActions {
    /** Puts the result of merging the cloud into the local data; the parts left out stay as they are. */
    export class Merge {
        static readonly type = `${ACTION_SCOPE} Merge`;

        constructor(public data: Partial<PersistedData>) { }
    }
}
