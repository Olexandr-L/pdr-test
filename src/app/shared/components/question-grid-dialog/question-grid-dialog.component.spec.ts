import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import type { UserAnswer } from '@app/core/interfaces/questions.interfaces';
import { openQuestionGrid } from './question-grid-dialog.component';

describe('openQuestionGrid', () => {
    /** Opens the grid, clicks the button with this text and returns what the page is told. */
    async function choose(text: string) {
        const chosen: unknown[] = [];
        let closed = false;
        openQuestionGrid(TestBed.inject(MatDialog), { answers: Array(3).fill({} as UserAnswer), current: 1, reveal: true }).subscribe({
            next: (index) => chosen.push(index),
            complete: () => (closed = true),
        });
        const button = await vi.waitFor(() => {
            const found = [...document.querySelectorAll<HTMLElement>('app-question-grid-dialog button')].find(
                ({ textContent }) => textContent?.trim() === text,
            );
            expect(found).toBeDefined();
            return found!;
        });
        button.click();
        await vi.waitFor(() => expect(closed).toBe(true));
        return chosen;
    }

    it.each([['1', 0], ['3', 2]])('emits the index of question %s', async (text, index) => {
        expect(await choose(text)).toEqual([index]);
    });

    it('emits nothing when it is just closed', async () => {
        expect(await choose('Закрити')).toEqual([]);
    });
});
