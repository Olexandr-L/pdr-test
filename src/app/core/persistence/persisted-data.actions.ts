import type { PersistedData } from './persisted-data';

const ACTION_SCOPE = '[Persisted data]';

export namespace PersistedDataActions {
    /** Puts other data in place of the current; the parts left out stay as they are. */
    export class Replace {
        static readonly type = `${ACTION_SCOPE} Replace`;

        constructor(public data: Partial<PersistedData>) { }
    }
}
