import { TestBed } from '@angular/core/testing';
import type { ReadinessPoint } from '@app/core/utils/readiness-history.utils';
import { ReadinessChartComponent } from './readiness-chart.component';

describe('ReadinessChartComponent', () => {
    const points = [0.1, 0.5, 0.999].map((chance, index) => ({ at: new Date(2026, 4, index + 1).getTime(), chance }));

    async function render(list: ReadinessPoint[] | null) {
        const fixture = TestBed.createComponent(ReadinessChartComponent);
        fixture.componentRef.setInput('points', list);
        await fixture.whenStable();
        const page: HTMLElement = fixture.nativeElement;
        const plot = page.querySelector<HTMLElement>('.plot');
        const send = async (event: Event) => {
            plot!.dispatchEvent(event);
            await fixture.whenStable();
        };
        return { page, plot, send, value: () => page.querySelector('.value strong')?.textContent };
    }
    const pointer = (type: string, clientX: number, pointerType: string) =>
        Object.assign(new MouseEvent(type, { clientX }), { pointerType });

    it('explains why there is no chart yet', async () => {
        expect((await render(null)).page.textContent).toContain('завантажаться');
        const { page, plot } = await render(points.slice(0, 1));
        expect(plot).toBeNull();
        expect(page.textContent).toContain('хоча б за два дні');
    });

    it('shows the last day, and never promises 100%', async () => {
        const { value, page } = await render(points);
        expect(value()).toBe('99%');
        expect(page.querySelector('polyline')?.getAttribute('points')).toBe('0,90 50,50 100,1');
    });

    it('goes through the days with the arrows and stops at the ends', async () => {
        const { value, send, plot } = await render(points);
        const key = (name: string) => send(new KeyboardEvent('keydown', { key: name }));
        await key('ArrowRight');
        expect(value()).toBe('99%');
        await key('ArrowLeft');
        expect(value()).toBe('50%');
        expect(plot?.getAttribute('aria-valuetext')).toContain('50%');
        await key('Home');
        await key('ArrowLeft');
        expect(value()).toBe('10%');
    });

    it('keeps the day picked with a finger, but goes back to the last one after the mouse', async () => {
        const { value, send, plot } = await render(points);
        vi.spyOn(plot!, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 100 } as DOMRect);
        await send(pointer('pointerdown', 40, 'touch'));
        await send(pointer('pointerleave', 40, 'touch'));
        expect(value()).toBe('50%');
        await send(pointer('pointermove', 5, 'mouse'));
        expect(value()).toBe('10%');
        await send(pointer('pointerleave', 5, 'mouse'));
        expect(value()).toBe('99%');
    });
});
