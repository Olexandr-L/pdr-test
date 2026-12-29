import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, forkJoin, map, Observable, of, retry, shareReplay } from 'rxjs';
import { ActText } from '../interfaces/acts.interfaces';
import { ActInfo, acts } from '../maps/acts.map';

/** Loads full texts of acts, each on first use. */
@Injectable({ providedIn: 'root' })
export class ActsService {
    private readonly http = inject(HttpClient);
    private readonly cache = new Map<string, Observable<ActText>>();

    /** A failed load is not cached: shareReplay subscribes again after an error. */
    public load(act: ActInfo): Observable<ActText> {
        let text = this.cache.get(act.doc);
        if (!text) {
            text = this.http.get<ActText>(act.path).pipe(retry({ count: 1, delay: 1000 }), shareReplay(1));
            this.cache.set(act.doc, text);
        }
        return text;
    }

    /** Every act, for a search in all of them; null for those that did not load. */
    public loadAll(): Observable<{ act: ActInfo; text: ActText | null }[]> {
        return forkJoin(
            acts.map((act) =>
                this.load(act).pipe(
                    catchError(() => of(null)),
                    map((text) => ({ act, text })),
                ),
            ),
        );
    }
}
