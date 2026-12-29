import { DOCUMENT, inject, Injectable, signal } from '@angular/core';

export type Theme = 'auto' | 'light' | 'dark';

/** Also read by the inline script in index.html. */
const STORAGE_KEY = 'theme';
/** Same as --app-bg. */
const BACKGROUND = { light: '#fbf6f8', dark: '#161013' };

/** Light / dark / as in the system. Colours are light-dark(), so only `color-scheme` is switched. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
    private readonly document = inject(DOCUMENT);

    private readonly _theme = signal<Theme>(this.read());
    public readonly theme = this._theme.asReadonly();

    constructor() {
        this.apply(this._theme());
    }

    public set(theme: Theme) {
        this._theme.set(theme);
        this.apply(theme);
        try {
            if (theme === 'auto') {
                localStorage.removeItem(STORAGE_KEY);
            } else {
                localStorage.setItem(STORAGE_KEY, theme);
            }
        } catch {
            // Storage is blocked: the choice lasts until the page is closed.
        }
    }

    private read(): Theme {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved === 'light' || saved === 'dark' ? saved : 'auto';
        } catch {
            return 'auto';
        }
    }

    private apply(theme: Theme) {
        this.document.documentElement.style.colorScheme = theme === 'auto' ? '' : theme;

        // The browser bar: one meta per system theme.
        this.document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
            const system = meta.media.includes('dark') ? 'dark' : 'light';
            meta.content = BACKGROUND[theme === 'auto' ? system : theme];
        });
    }
}
