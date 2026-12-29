import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { selectAchievements } from '@app/core/storages/learning.selectors';
import { progressText } from '@app/core/utils/achievements.utils';
import { ACHIEVEMENT_WORDS } from '@app/core/warm-words/achievement-words';
import { IconComponent } from '@app/shared/components/icon/icon.component';
import { Store } from '@ngxs/store';

@Component({
    selector: 'app-achievement-list',
    imports: [DatePipe, IconComponent, RouterLink],
    templateUrl: './achievement-list.component.html',
    styleUrl: './achievement-list.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AchievementListComponent {
    private readonly achievements = inject(Store).selectSignal(selectAchievements);

    protected readonly words = ACHIEVEMENT_WORDS;
    protected readonly total = computed(() => this.achievements().length);

    /** The latest first. */
    protected readonly earned = computed(() =>
        this.achievements()
            .filter(({ earnedAt }) => earnedAt !== null)
            .sort((a, b) => b.earnedAt! - a.earnedAt!),
    );

    protected readonly ahead = computed(() =>
        this.achievements()
            .filter(({ earnedAt }) => earnedAt === null)
            .map((item) => ({ ...item, progress: progressText(item), percent: (item.value / item.goal) * 100 })),
    );
}
