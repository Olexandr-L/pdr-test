import { TestBed } from '@angular/core/testing';
import { provideStore, Store } from '@ngxs/store';
import type { AnswerRecord, TestData } from '../interfaces/questions.interfaces';
import { AnswersActions } from '../storages/answers/answers.action';
import { AnswersState } from '../storages/answers/answers.state';
import { ProgressState } from '../storages/progress/progress.state';
import { TestsActions } from '../storages/tests/tests.action';
import { TestsState } from '../storages/tests/tests.state';
import { CLOUD_CLIENT_LOADER, CloudApi, CloudSyncService } from './cloud-sync.service';
import type { CloudUser, SnapshotInfo } from './firebase-client';

type Next = (info: SnapshotInfo<unknown>) => void;

/** The cloud in memory; only the results and the answers are kept. */
class FakeCloud implements CloudApi {
    private readonly tests = new Map<string, Map<number, TestData>>();
    private readonly answers = new Map<string, AnswerRecord>();
    private listeners: { uid: string; name: string; next: Next; error: (e: unknown) => void }[] = [];
    private userChanged: (user: CloudUser | null) => void = () => {};

    public login(uid: string | null) {
        this.userChanged(uid === null ? null : { uid, name: null, email: null });
    }

    public ids(uid: string) {
        return [...this.of(uid).keys()];
    }

    public add(uid: string, test: TestData) {
        this.of(uid).set(test.id, test);
        this.listeners.filter((item) => item.uid === uid).forEach((item) => this.emit(item));
    }

    public answer = () => this.answers.get('1:1');

    /** As if another device wrote it. */
    public setAnswer(answer: AnswerRecord) {
        this.answers.set(`${answer.categoryId}:${answer.questionId}`, answer);
        this.listeners.filter(({ name }) => name === 'answers').forEach((item) => this.emit(item));
    }

    public breakListeners(code: string) {
        const broken = this.listeners;
        this.listeners = [];
        broken.forEach(({ error }) => error({ code }));
    }

    public onUser(callback: (user: CloudUser | null) => void) {
        this.userChanged = callback;
        return () => {};
    }
    public signIn = () => Promise.resolve();
    public signOut = async () => this.login(null);
    public watchTests = (uid: string, next: Next, error: (e: unknown) => void) => this.watch(uid, 'tests', next, error);
    public watchProgress = (uid: string, next: Next, error: (e: unknown) => void) => this.watch(uid, 'progress', next, error);
    public watchAnswers = (uid: string, next: Next, error: (e: unknown) => void) => this.watch(uid, 'answers', next, error);
    public async write(uid: string, tests: TestData[], _: unknown, answers: AnswerRecord[] = []) {
        tests.forEach((test) => this.add(uid, test));
        answers.forEach((answer) => this.setAnswer(answer));
    }

    private of(uid: string) {
        return this.tests.get(uid) ?? this.tests.set(uid, new Map()).get(uid)!;
    }

    private watch(uid: string, name: string, next: Next, error: (e: unknown) => void) {
        const listener = { uid, name, next, error };
        this.listeners.push(listener);
        void Promise.resolve().then(() => this.listeners.includes(listener) && this.emit(listener));
        return () => {
            this.listeners = this.listeners.filter((item) => item !== listener);
        };
    }

    private emit({ uid, name, next }: { uid: string; name: string; next: Next }) {
        const items = name === 'tests' ? [...this.of(uid).values()] : name === 'answers' ? [...this.answers.values()] : [];
        next({ items, fromCache: false, hasPendingWrites: false });
    }
}

const run = (id: number): TestData => ({ id, mode: 'exam', questions: [], answers: [] });

describe('CloudSyncService', () => {
    let cloud: FakeCloud;
    let service: CloudSyncService;
    let store: Store;

    const localIds = () => store.selectSnapshot(TestsState.getAllTests).map(({ id }) => id);
    const settle = (ms = 2000) => vi.advanceTimersByTimeAsync(ms);
    const login = async (uid: string | null) => {
        cloud.login(uid);
        await settle();
    };

    beforeEach(async () => {
        vi.useFakeTimers();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        localStorage.clear();
        cloud = new FakeCloud();
        TestBed.configureTestingModule({
            providers: [
                provideStore([TestsState, ProgressState, AnswersState]),
                { provide: CLOUD_CLIENT_LOADER, useValue: () => Promise.resolve(cloud) },
            ],
        });
        store = TestBed.inject(Store);
        service = TestBed.inject(CloudSyncService);
        store.dispatch(new TestsActions.Save(run(1)));
        service.init();
        await settle(0);
    });
    afterEach(() => {
        cloud.login(null);
        localStorage.clear();
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it('sends the data of the device to the first account and brings back what is in the cloud', async () => {
        cloud.add('A', run(2));
        await login('A');
        expect(cloud.ids('A').sort()).toEqual([1, 2]);
        expect(localIds()).toEqual([1, 2]);
        expect(service.status()).toBe('synced');
    });

    describe('with the data of another account on the device', () => {
        beforeEach(async () => {
            cloud.add('B', run(20));
            await login('A');
            await login(null);
            await login('B');
        });

        it('asks first and sends nothing', async () => {
            store.dispatch(new TestsActions.Save(run(2)));
            await settle();
            expect(service.status()).toBe('otherAccount');
            expect(cloud.ids('B')).toEqual([20]);
            expect(localIds()).toEqual([1, 2]);
        });

        it('adds it to the new account when told to', async () => {
            service.keepLocalData();
            await settle();
            expect(cloud.ids('B').sort()).toEqual([1, 20]);
            expect(service.status()).toBe('synced');
        });

        it('replaces it with the data of the new account when told to', async () => {
            service.discardLocalData();
            await settle();
            expect(localIds()).toEqual([20]);
            expect(cloud.ids('B')).toEqual([20]);
            expect(cloud.ids('A')).toEqual([1]);
        });

        it('does not ask the first account anything', async () => {
            await login(null);
            await login('A');
            expect(service.status()).toBe('synced');
        });

        it('goes on when the question is answered in another tab', async () => {
            localStorage.setItem('cloud-owner', 'B');
            window.dispatchEvent(new StorageEvent('storage', { key: 'cloud-owner' }));
            await settle();
            expect(service.status()).toBe('synced');
        });
    });

    it('stays in the error state after a listener breaks, then recovers by itself', async () => {
        await login('A');
        cloud.breakListeners('resource-exhausted');
        store.dispatch(new TestsActions.Save(run(2)));
        await settle();
        expect(service.status()).toBe('error');
        expect(service.error()).toContain('ліміт');

        cloud.add('A', run(3));
        await settle(30_000);
        expect(service.status()).toBe('synced');
        expect(service.error()).toBeNull();
        expect(localIds()).toEqual([1, 2, 3]);
        expect(cloud.ids('A').sort()).toEqual([1, 2, 3]);
    });

    it('takes "Я вгадала" to another device and back', async () => {
        const answer: AnswerRecord = { categoryId: 1, questionId: 1, isCorrect: true, answeredAt: 5 };
        const local = () => store.selectSnapshot(AnswersState.getAll)['1:1'];
        await login('A');
        store.dispatch(new AnswersActions.Record(answer));
        await settle();
        expect(cloud.answer()).toEqual(answer);

        store.dispatch(new AnswersActions.MarkGuess(answer, true));
        await settle();
        expect(cloud.answer()).toMatchObject({ guessed: true });

        cloud.setAnswer({ ...answer, guessed: false, guessedAt: local().guessedAt! + 1 });
        await settle();
        expect(local().guessed).toBe(false);
        expect(cloud.answer()?.guessed).toBe(false);
        expect(service.status()).toBe('synced');
    });

    it('does not restart a broken session after signing out', async () => {
        await login('A');
        cloud.breakListeners('permission-denied');
        await login(null);
        await settle(60_000);
        expect(service.status()).toBe('signedOut');
    });
});
