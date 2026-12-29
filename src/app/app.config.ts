import { ApplicationConfig, inject, LOCALE_ID, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { provideStore } from '@ngxs/store';
import { provideHttpClient } from '@angular/common/http';
import { QuestionsState } from './core/storages/questions/questions.state';
import { TestsState } from './core/storages/tests/tests.state';
import { ProgressState } from './core/storages/progress/progress.state';
import { AnswersState } from './core/storages/answers/answers.state';
import { withPersistence } from './core/persistence/storage-plugin.config';
import { CloudSyncService } from './core/cloud/cloud-sync.service';

export const appConfig: ApplicationConfig = {
    providers: [
        provideBrowserGlobalErrorListeners(),
        provideRouter(routes),
        provideStore(
            [QuestionsState, TestsState, ProgressState, AnswersState],
            withPersistence(),
        ),
        provideAppInitializer(() => inject(CloudSyncService).init()),
        provideHttpClient(),
        {
            provide: LOCALE_ID,
            useValue: 'uk-UA',
        },
    ],
};
