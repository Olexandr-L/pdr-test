import { TestBed } from '@angular/core/testing';
import { provideStore, Store } from '@ngxs/store';
import type { TestData } from '../interfaces/questions.interfaces';
import { AnswersState } from '../storages/answers/answers.state';
import { ProgressState } from '../storages/progress/progress.state';
import { TestsActions } from '../storages/tests/tests.action';
import { TestsState } from '../storages/tests/tests.state';
import { withPersistence } from './storage-plugin.config';
import { TabSyncService } from './tab-sync.service';

const run = (id: number): TestData => ({ id, mode: 'exam', questions: [], answers: [] });
const savedIds = () => (JSON.parse(localStorage.getItem('tests')!) as TestData[]).map(({ id }) => id);

describe('TabSyncService', () => {
    let store: Store;
    const ids = () => store.selectSnapshot(TestsState.getAllTests).map(({ id }) => id);
    /** What the browser does when another tab writes. */
    const writeFromOtherTab = (value: string) => {
        localStorage.setItem('tests', value);
        window.dispatchEvent(new StorageEvent('storage', { key: 'tests' }));
    };

    beforeEach(() => {
        localStorage.clear();
        TestBed.configureTestingModule({ providers: [provideStore([TestsState, ProgressState, AnswersState]), withPersistence()] });
        store = TestBed.inject(Store);
        TestBed.inject(TabSyncService).init();
        store.dispatch(new TestsActions.Save(run(1)));
    });
    afterEach(() => localStorage.clear());

    it('keeps the results of both tabs', () => {
        writeFromOtherTab(JSON.stringify([run(1), run(2)]));
        expect(ids()).toEqual([1, 2]);

        store.dispatch(new TestsActions.Save(run(3)));
        expect(savedIds()).toEqual([1, 2, 3]);
    });

    it('catches up when the tab is shown again', () => {
        localStorage.setItem('tests', JSON.stringify([run(1), run(2)]));
        document.dispatchEvent(new Event('visibilitychange'));
        expect(ids()).toEqual([1, 2]);
    });

    it('does not take over broken or removed data', () => {
        writeFromOtherTab('{broken');
        expect(ids()).toEqual([1]);
        localStorage.clear();
        window.dispatchEvent(new StorageEvent('storage', { key: null }));
        expect(ids()).toEqual([1]);

        store.dispatch(new TestsActions.Save(run(2)));
        expect(savedIds()).toEqual([1, 2]);
    });
});
