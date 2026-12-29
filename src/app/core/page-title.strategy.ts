import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

const APP_TITLE = 'ПДР для Марінуськи';

/** "Теми | ПДР для Марінуськи" in the browser tab and history. */
@Injectable({ providedIn: 'root' })
export class PageTitleStrategy extends TitleStrategy {
    private readonly title = inject(Title);

    override updateTitle(snapshot: RouterStateSnapshot) {
        const page = this.buildTitle(snapshot);
        this.title.setTitle(page ? `${page} | ${APP_TITLE}` : APP_TITLE);
    }
}
