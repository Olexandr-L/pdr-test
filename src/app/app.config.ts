import { ApplicationConfig, inject, isDevMode, LOCALE_ID, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import {
    provideRouter,
    Router,
    TitleStrategy,
    withInMemoryScrolling,
    withRouterConfig,
    withViewTransitions,
} from '@angular/router';

import { routes } from './app.routes';
import { provideStore } from '@ngxs/store';
import { provideHttpClient } from '@angular/common/http';
import { provideServiceWorker } from '@angular/service-worker';
import { QuestionsState } from './core/storages/questions/questions.state';
import { TestsState } from './core/storages/tests/tests.state';
import { ProgressState } from './core/storages/progress/progress.state';
import { AnswersState } from './core/storages/answers/answers.state';
import { withPersistence } from './core/persistence/storage-plugin.config';
import { TabSyncService } from './core/persistence/tab-sync.service';
import { PageTitleStrategy } from './core/page-title.strategy';
import { CloudSyncService } from './core/cloud/cloud-sync.service';

const pathOf = (url: string) => url.split(/[?#]/)[0];

export const appConfig: ApplicationConfig = {
    providers: [
        provideBrowserGlobalErrorListeners(),
        provideRouter(
            routes,
            withViewTransitions({
                skipInitialTransition: true,
                // Only the query changes when an act opens over the page: the dialog has its own animation.
                onViewTransitionCreated: ({ transition }) => {
                    const router = inject(Router);
                    const target = router.currentNavigation()?.finalUrl;
                    if (target && pathOf(router.serializeUrl(target)) === pathOf(router.url)) {
                        transition.skipTransition();
                    }
                },
            }),
            withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
            // Keeps the browser history right when leaving an exam with "Back" is cancelled.
            withRouterConfig({ canceledNavigationResolution: 'computed' }),
        ),
        { provide: TitleStrategy, useExisting: PageTitleStrategy },
        provideStore(
            [QuestionsState, TestsState, ProgressState, AnswersState],
            withPersistence(),
        ),
        // Before the cloud: data saved in another tab must be in place when an account question is answered there.
        provideAppInitializer(() => inject(TabSyncService).init()),
        provideAppInitializer(() => inject(CloudSyncService).init()),
        provideHttpClient(),
        // The app and the texts are saved on the device, pictures as they are viewed: see ngsw-config.json.
        provideServiceWorker('ngsw-worker.js', { enabled: !isDevMode() }),
        {
            provide: LOCALE_ID,
            useValue: 'uk-UA',
        },
    ],
};
