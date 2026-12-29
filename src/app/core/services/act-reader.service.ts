import { Location } from '@angular/common';
import { inject, Injectable, Injector } from '@angular/core';
import type { MatDialogRef } from '@angular/material/dialog';
import { NavigationEnd, Router, UrlTree } from '@angular/router';
import { filter } from 'rxjs';
import type { ActText } from '../interfaces/acts.interfaces';
import { acts } from '../maps/acts.map';
import type { RefPart } from '../utils/act-refs.utils';
import type { ActReaderComponent, ActReaderData } from '@app/shared/components/act-reader/act-reader.component';

/** Loaded on first use: this service starts with the app. */
const loadReader = () =>
    Promise.all([import('@angular/material/dialog'), import('@app/shared/components/act-reader/act-reader.component')]);

/** Where to open an act; from the start by default. */
export interface ActTarget {
    /** Entry key from the rule dictionary: the text opens at this rule. */
    rule?: string;
    /** Block index: a section or a found paragraph. */
    at?: number;
    /** Search to continue inside the act. */
    q?: string;
}

/** A piece of an act's text; with a link when it refers to another place of the act. */
export interface LinkedPart {
    text: string;
    link: { target: number; href: string; title: string } | null;
}

/** Length of a link's tooltip. */
const MAX_HINT = 140;

const PARAMS = ['act', 'rule', 'at', 'q'] as const;
type ActParams = Partial<Record<(typeof PARAMS)[number], string>>;

/**
 * Opens an act over the current page, so a test stays exactly where it was.
 * What is open is kept in the URL ("?act=pdr&rule=2.3 б"): "Back" on a phone closes the text
 * instead of leaving the test, and a reload keeps it open.
 */
@Injectable({ providedIn: 'root' })
export class ActReaderService {
    private readonly router = inject(Router);
    private readonly location = inject(Location);
    private readonly injector = inject(Injector);

    private dialogRef: MatDialogRef<ActReaderComponent> | null = null;
    /** The act and the place in it that should be on screen; guards against changes while the reader is loading. */
    private current: string | null = null;
    /** The reader was opened from a page of this app, so the previous history entry is that page. */
    private openedHere = false;
    /** A second tap while closing must not go one more step back, out of the test. */
    private closing = false;

    public init() {
        this.router.events
            .pipe(filter((event) => event instanceof NavigationEnd))
            .subscribe(() => void this.sync());
    }

    public open(doc: string, { rule, at, q }: ActTarget = {}) {
        this.openedHere = true;
        this.navigate({ act: doc, ...(rule && { rule }), ...(at !== undefined && { at: `${at}` }), ...(q && { q }) });
    }

    /** Adds tooltips and addresses to references: a link can be opened in a new tab, over the same page. */
    public withLinks({ doc, blocks }: ActText, parts: RefPart[]): LinkedPart[] {
        return parts.map(({ text, target }) => {
            if (target === null) {
                return { text, link: null };
            }
            const hint = blocks[target].text;
            const title = hint.length > MAX_HINT ? `${hint.slice(0, hint.lastIndexOf(' ', MAX_HINT))}…` : hint;
            const url = this.router.serializeUrl(this.urlWith({ act: doc, at: `${target}` }));
            return { text, link: { target, title, href: this.location.prepareExternalUrl(url) } };
        });
    }

    public close() {
        if (this.closing || !this.current) {
            return;
        }
        this.closing = true;
        if (this.openedHere) {
            this.location.back();
        } else {
            this.navigate({}, true);
        }
    }

    private navigate(params: ActParams, replaceUrl = false) {
        // The page under the text must not jump to the top.
        void this.router.navigateByUrl(this.urlWith(params), { replaceUrl, scroll: 'manual' });
    }

    private urlWith(params: ActParams): UrlTree {
        const url = this.router.parseUrl(this.router.url);
        const others = Object.entries(url.queryParams).filter(([key]) => !PARAMS.some((param) => param === key));
        url.queryParams = { ...Object.fromEntries(others), ...params };
        return url;
    }

    private async sync() {
        const { act: doc, rule, at, q }: ActParams = this.router.parseUrl(this.router.url).queryParams;
        const act = acts.find((item) => item.doc === doc);
        const next = act ? JSON.stringify([act.doc, rule, at, q]) : null;

        if (next === this.current) {
            return;
        }
        this.current = next;
        this.closing = false;
        this.dialogRef?.close();
        this.dialogRef = null;

        if (!act) {
            this.openedHere = false;
            return;
        }

        let modules: Awaited<ReturnType<typeof loadReader>>;
        try {
            modules = await loadReader();
        } catch {
            // Offline: leave the page as it was.
            if (this.current === next) {
                this.close();
            }
            return;
        }
        if (this.current !== next) {
            return;
        }

        const [{ MatDialog }, reader] = modules;
        const focused = document.activeElement;
        const ref = this.injector.get(MatDialog).open<ActReaderComponent, ActReaderData>(reader.ActReaderComponent, {
            data: {
                act,
                // Everywhere else an act is opened from the explanation of a question.
                fromQuestion: !/^\/acts(?:[?#]|$)/.test(this.router.url),
                rule: rule ?? null,
                at: at === undefined ? null : Number(at),
                query: q ?? '',
            },
            panelClass: 'reader-pane',
            width: '1120px',
            maxWidth: '96vw',
            height: '92dvh',
            maxHeight: '92dvh',
            autoFocus: '.content',
            // Done below: the dialog would also scroll the page to the focused element.
            restoreFocus: false,
            ariaLabel: act.title,
            // Closed only through the URL, see close().
            disableClose: true,
            closeOnNavigation: false,
        });
        this.dialogRef = ref;
        ref.afterClosed().subscribe(() => {
            if (focused instanceof HTMLElement) {
                focused.focus({ preventScroll: true });
            }
        });
        ref.backdropClick().subscribe(() => this.close());
        ref.keydownEvents().subscribe((event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                this.close();
            }
        });
    }
}
