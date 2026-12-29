import { computed, inject, Injectable, signal } from '@angular/core';
import { Store } from '@ngxs/store';
import { firstValueFrom } from 'rxjs';
import { QuestionsActions } from '../storages/questions/questions.action';
import { QuestionsState } from '../storages/questions/questions.state';
import { ActsService } from './acts.service';
import { questionImage } from '../utils/image.utils';

/** Size of all the pictures in src/assets, to say roughly how much is left to download. */
const TOTAL_MB = 39;

const PARALLEL = 6;
/** One broken picture is skipped; this many failures in a row mean there is no internet (or no space). */
const MAX_FAILURES_IN_A_ROW = 6;

/**
 * Saves the pictures of all questions and of the signs in the rules on the device. The service worker keeps
 * every picture that was requested through it (the "images" group in ngsw-config.json), so requesting them
 * is enough. They are not a part of its own installation: it stops at the first file that fails.
 */
@Injectable({ providedIn: 'root' })
export class OfflineImagesService {
    private readonly store = inject(Store);
    private readonly acts = inject(ActsService);

    private readonly urls = signal<string[]>([]);
    /** null until it is known. */
    private readonly _saved = signal<number | null>(null);
    public readonly saved = this._saved.asReadonly();
    public readonly total = computed(() => this.urls().length);
    public readonly complete = computed(() => this.total() > 0 && this._saved() === this.total());
    public readonly leftMb = computed(() => {
        const total = this.total();
        return total ? Math.max(1, Math.round((TOTAL_MB * (total - (this._saved() ?? 0))) / total)) : TOTAL_MB;
    });

    private readonly _loading = signal(false);
    public readonly loading = this._loading.asReadonly();

    /** The last download ended before everything was saved. */
    private readonly _failed = signal(false);
    public readonly failed = this._failed.asReadonly();

    private stopped = false;

    /** Without the service worker (ng serve, some private modes) there is nowhere to save to. */
    public available(): boolean {
        return 'serviceWorker' in navigator && navigator.serviceWorker.controller !== null && 'caches' in window;
    }

    /** Counts the saved pictures. */
    public async check(): Promise<void> {
        if (this._loading()) {
            return;
        }
        try {
            await this.missing();
        } catch (error) {
            console.error('Could not count the saved pictures', error);
            this._saved.update((saved) => saved ?? 0);
        }
    }

    /** Goes on from where it stopped: the saved pictures are not requested again. */
    public async download(): Promise<void> {
        if (this._loading()) {
            return;
        }
        this._loading.set(true);
        this._failed.set(false);
        this.stopped = false;

        try {
            // Asks the browser not to clear the saved files when it runs low on space.
            void navigator.storage?.persist?.().catch(() => false);

            const queue = await this.missing();
            let failures = 0;

            const work = async () => {
                while (queue.length && !this.stopped && failures < MAX_FAILURES_IN_A_ROW) {
                    if (await this.request(queue.shift()!)) {
                        failures = 0;
                        this._saved.update((saved) => (saved ?? 0) + 1);
                    } else {
                        failures++;
                    }
                }
            };
            await Promise.all(Array.from({ length: PARALLEL }, work));

            // Counted again: a picture may have been shown but not saved, e.g. when there is no space left.
            const left = await this.missing();
            this._failed.set(!this.stopped && (left.length > 0 || !this.total()));
        } catch (error) {
            console.error('Could not save the pictures', error);
            this._failed.set(true);
        } finally {
            this._loading.set(false);
        }
    }

    public stop(): void {
        this.stopped = true;
    }

    private async request(url: string): Promise<boolean> {
        try {
            const response = await fetch(url);
            await response.arrayBuffer();
            return response.ok;
        } catch {
            return false;
        }
    }

    /** Addresses of the pictures that are not saved yet; updates the numbers. */
    private async missing(): Promise<string[]> {
        await firstValueFrom(this.store.dispatch(new QuestionsActions.Load()), { defaultValue: undefined });
        const texts = await firstValueFrom(this.acts.loadAll());
        const images = [
            ...this.store.selectSnapshot(QuestionsState.getAll).flatMap((question) => questionImage(question) ?? []),
            ...texts.flatMap(({ text }) => text?.blocks ?? []).flatMap(({ images }) => images?.map(({ src }) => src) ?? []),
        ];
        // Some signs are shown with the picture of a question.
        const urls = [...new Set(images.map((url) => new URL(url, document.baseURI).href))];

        const cached = new Set<string>();
        for (const name of await caches.keys()) {
            const requests = await (await caches.open(name)).keys();
            requests.forEach(({ url }) => cached.add(url));
        }

        const left = urls.filter((url) => !cached.has(url));
        this.urls.set(urls);
        this._saved.set(urls.length - left.length);
        return left;
    }
}
