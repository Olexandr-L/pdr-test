import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AnswerMark,
  answerMark,
  EXAM_MAX_MISTAKES,
  EXAM_MINUTES,
  EXAM_SIZE,
  getTestMode,
  isAnswered,
  summarizeTest,
} from '@app/core/utils/test.utils';
import { count, countQuestions } from '@app/core/utils/text.utils';
import { categories } from '@app/core/maps/categories.map';
import { selectMistakes } from '@app/core/storages/answers/answers.state';
import { ProgressState } from '@app/core/storages/progress/progress.state';
import { TestsState } from '@app/core/storages/tests/tests.state';
import { IconComponent } from '@app/shared/components/icon/icon.component';
import { RoadLineComponent } from '@app/shared/components/road-line/road-line.component';
import { Store } from '@ngxs/store';

@Component({
  selector: 'app-home',
  imports: [RouterLink, IconComponent, RoadLineComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  private readonly store = inject(Store);

  private readonly mistakes = this.store.selectSignal(selectMistakes);
  private readonly tests = this.store.selectSignal(TestsState.getAllTests);
  private readonly progress = this.store.selectSignal(ProgressState.getAll);

  public readonly examSize = EXAM_SIZE;
  public readonly examMinutes = EXAM_MINUTES;
  public readonly maxMistakes = EXAM_MAX_MISTAKES;
  public readonly topicsText = count(categories.length, 'тема', 'теми', 'тем');

  public readonly mistakesCount = computed(() => this.mistakes().length);
  public readonly mistakesText = computed(() => countQuestions(this.mistakesCount()));

  /** The latest full exam (not a topic one). */
  private readonly lastExamTest = computed(
    () =>
      this.tests()
        .filter((test) => getTestMode(test) === 'exam')
        .reduce<ReturnType<typeof this.tests>[number] | null>(
          (last, test) => (!last || test.id > last.id ? test : last),
          null,
        ),
  );

  public readonly lastExam = computed(() => {
    const test = this.lastExamTest();
    return test && { ...summarizeTest(test), total: test.questions.length };
  });

  /** One dash per question of the last exam; hollow dashes until there is one. */
  public readonly examMarks = computed<AnswerMark[]>(
    () => this.lastExamTest()?.answers.map(answerMark) ?? Array.from({ length: EXAM_SIZE }, () => 'empty' as const),
  );

  /** The unfinished topic that was opened last. */
  public readonly current = computed(() => {
    const [latest] = Object.values(this.progress()).sort((a, b) => b.updatedAt - a.updatedAt);
    const topic = latest && categories.find(({ id }) => id === latest.categoryId);

    return topic
      ? {
          id: topic.id,
          name: topic.name,
          answered: latest.answers.filter(isAnswered).length,
          total: latest.questionIds.length,
        }
      : null;
  });

  public readonly lead = computed(() => {
    const last = this.lastExam();
    if (last?.passed) {
      return 'Останній іспит складено. Закріпимо ще одним?';
    }
    if (this.mistakesCount()) {
      return 'Повтори питання з помилками, а тоді на іспит.';
    }
    return 'Почни з будь-якої теми або одразу спробуй іспит.';
  });
}
