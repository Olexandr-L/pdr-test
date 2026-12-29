import { Injectable } from '@angular/core';

export const OWNER_KEY = 'cloud-owner';

/** Whose data is on this device: the account it was last synced with. Stays after signing out, as the data does. */
@Injectable({ providedIn: 'root' })
export class DataOwner {
    /** Used when the storage is blocked: the data then lives only until the page is closed, too. */
    private uid: string | null = null;

    public get(): string | null {
        try {
            return localStorage.getItem(OWNER_KEY) ?? this.uid;
        } catch {
            return this.uid;
        }
    }

    public set(uid: string): void {
        this.uid = uid;
        try {
            localStorage.setItem(OWNER_KEY, uid);
        } catch {
            // Kept in memory.
        }
    }
}
