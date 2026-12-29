import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { forkJoin, of } from 'rxjs';
import { catchError, map, retry } from 'rxjs/operators';
import { ResolvedRule, RuleDocument, RuleEntry } from '../interfaces/rules.interfaces';
import { ruleDocuments } from '../maps/rules.map';

/** Loads rule dictionaries on first use and resolves question references to excerpts. */
@Injectable({
    providedIn: 'root',
})
export class RulesService {
    private readonly http = inject(HttpClient);

    private readonly documents = signal<Map<string, RuleDocument> | null>(null);
    private readonly loadedPaths = new Set<string>();
    private loading = false;

    /** Loads only what is not loaded yet, so a dictionary that failed earlier is retried with the next call. */
    public load() {
        const missing = ruleDocuments.filter((path) => !this.loadedPaths.has(path));
        if (this.loading || !missing.length) {
            return;
        }
        this.loading = true;

        forkJoin(
            missing.map((path) =>
                this.http.get<RuleDocument>(path).pipe(
                    retry({ count: 1, delay: 1000 }),
                    map((document) => ({ path, document })),
                    catchError(() => of(null)),
                ),
            ),
        ).subscribe((results) => {
            this.loading = false;
            const loaded = results.filter((result) => result !== null);
            if (!loaded.length) {
                return;
            }
            loaded.forEach(({ path }) => this.loadedPaths.add(path));
            this.documents.update(
                (documents) => new Map([...(documents ?? []), ...loaded.map(({ document }) => [document.doc, document] as const)]),
            );
        });
    }

    /** Undefined for an unknown key or until the dictionaries are loaded. Reactive. */
    public find(doc: string, key: string): RuleEntry | undefined {
        return this.documents()?.get(doc)?.entries[key];
    }

    /** Unknown references are skipped. Reactive: re-evaluates once the dictionaries are loaded. */
    public resolve(refs: string[]): ResolvedRule[] {
        const documents = this.documents();
        if (!documents) {
            return [];
        }

        return refs.flatMap((ref) => {
            const separator = ref.indexOf(':');
            const document = documents.get(ref.slice(0, separator));
            const entry = document?.entries[ref.slice(separator + 1)];

            if (!document || !entry) {
                return [];
            }

            return [{
                ref,
                doc: document.doc,
                key: ref.slice(separator + 1),
                title: `${document.short}, ${entry.label}`,
                text: entry.text,
            }];
        });
    }
}
