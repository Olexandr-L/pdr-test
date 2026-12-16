import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, map, retry } from 'rxjs/operators';
import { QuestionCategory, QuestionWithCategory } from '../interfaces/questions.interfaces';
import { categories } from '../maps/categories.map';

export type CategoryInfo = (typeof categories)[number];

@Injectable({
    providedIn: 'root',
})
export class QuestionsService {
    private readonly http = inject(HttpClient);

    /**
     * Loads the given topics (all by default). A topic that still fails after retries is left out:
     * it is loaded again with the next QuestionsActions.Load.
     */
    public loadQuestions(list: readonly CategoryInfo[] = categories): Observable<QuestionWithCategory[]> {
        if (!list.length) {
            return of([]);
        }
        return forkJoin(
            list.map(({ path }) =>
                this.http.get<QuestionCategory>(path).pipe(
                    retry({ count: 2, delay: 1000 }),
                    catchError(() => of(null)),
                )
            )
        ).pipe(
            map((loaded) =>
                loaded.flatMap((category) =>
                    category && Array.isArray(category.questions)
                        ? category.questions.map((question) => ({ ...question, category: category.id }))
                        : []
                )
            ),
        );
    }
}
