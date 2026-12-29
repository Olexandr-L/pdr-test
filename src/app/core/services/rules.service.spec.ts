import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ruleDocuments } from '../maps/rules.map';
import { RulesService } from './rules.service';

describe('RulesService', () => {
    let service: RulesService;
    let http: HttpTestingController;

    const document = (path: string) => {
        const doc = path.match(/(\w+)\.json$/)![1];
        return { doc, short: doc, title: doc, url: '', edition: null, entries: { '1': { label: 'п. 1', text: 'Текст', anchor: '' } } };
    };
    /** Answers the open requests; false makes one fail. */
    const respond = (succeeds: (path: string) => boolean) => {
        const requests = http.match(() => true);
        requests.forEach((request) =>
            succeeds(request.request.url)
                ? request.flush(document(request.request.url))
                : request.flush('', { status: 503, statusText: 'Unavailable' }),
        );
        return requests.map(({ request }) => request.url);
    };

    beforeEach(() => {
        vi.useFakeTimers();
        TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
        service = TestBed.inject(RulesService);
        http = TestBed.inject(HttpTestingController);
    });
    afterEach(() => vi.useRealTimers());

    it('loads the dictionaries once', () => {
        service.load();
        service.load();
        expect(respond(() => true)).toEqual(ruleDocuments);
        service.load();
        http.verify();
        expect(service.resolve(['pdr:1', 'pdr:unknown', 'nothing:1']).map(({ title }) => title)).toEqual(['pdr, п. 1']);
    });

    it('tries the failed ones again with the next call and keeps the rest', () => {
        const isPdr = (path: string) => path.includes('pdr');
        service.load();
        respond((path) => !isPdr(path));
        vi.advanceTimersByTime(1000);
        expect(respond(() => false)).toHaveLength(1);
        expect(service.resolve(['pdr:1', 'zdr:1']).map(({ doc }) => doc)).toEqual(['zdr']);

        service.load();
        expect(respond(() => true).every(isPdr)).toBe(true);
        expect(service.resolve(['pdr:1', 'zdr:1']).map(({ doc }) => doc)).toEqual(['pdr', 'zdr']);
    });
});
