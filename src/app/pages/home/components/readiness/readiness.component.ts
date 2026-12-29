import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { categories } from '@app/core/maps/categories.map';
import type { Readiness } from '@app/core/utils/readiness.utils';
import { EXAM_SIZE } from '@app/core/utils/test.utils';
import { count } from '@app/core/utils/text.utils';
import { IconComponent } from '@app/shared/components/icon/icon.component';

/** It is an estimate: never promise that the exam will certainly be passed or failed. */
const toPercent = (chance: number) => Math.min(99, Math.max(1, Math.round(chance * 100)));

function missingText(missing: number, missingIn: string[], blocksCount: number): string {
    const text = `Для оцінки дай відповідь ще на ${count(missing, 'нове питання', 'нові питання', 'нових питань')}`;
    return missingIn.length === blocksCount && missing >= EXAM_SIZE * 2
        ? `${text}: це кілька іспитів`
        : `${text} з ${missingIn.length === 1 ? 'блоку' : 'блоків'} ${missingIn.map((name) => `«${name}»`).join(', ')}`;
}

/** The chance to pass the exam now, and what lowers it. */
@Component({
    selector: 'app-readiness',
    imports: [RouterLink, IconComponent],
    templateUrl: './readiness.component.html',
    styleUrl: './readiness.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadinessComponent {
    /** Null until the questions are loaded. */
    public readonly readiness = input.required<Readiness | null>();

    protected readonly view = computed(() => {
        const readiness = this.readiness();
        if (!readiness) {
            return null;
        }
        const { chance, missing, missingIn, blocks, weakest } = readiness;
        const topic = weakest && categories.find(({ id }) => id === weakest.weakestTopic);

        return {
            percent: chance === null ? null : toPercent(chance),
            hint:
                chance === null
                    ? missingText(missing, missingIn, blocks.length)
                    : 'Приблизний шанс скласти зараз, за твоїми відповідями',
            blocks: blocks.map((block) => ({ name: block.name, percent: toPercent(block.chance) })),
            advice: topic ? { id: topic.id, name: topic.name } : null,
        };
    });
}
