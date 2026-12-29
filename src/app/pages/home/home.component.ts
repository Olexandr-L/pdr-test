import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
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
import { getReadiness } from '@app/core/utils/readiness.utils';
import { planDay, startOfDay } from '@app/core/utils/review.utils';
import { getStreak, studyDays } from '@app/core/utils/streak.utils';
import { nextAchievement, progressText } from '@app/core/utils/achievements.utils';
import { dailyWords } from '@app/core/warm-words/daily-words';
import { selectAchievements, selectAllQuestions, selectLearningData } from '@app/core/storages/learning.selectors';
import { AnswersState, selectMistakes } from '@app/core/storages/answers/answers.state';
import { ProgressState } from '@app/core/storages/progress/progress.state';
import { QuestionsActions } from '@app/core/storages/questions/questions.action';
import { QuestionsState } from '@app/core/storages/questions/questions.state';
import { TestsState } from '@app/core/storages/tests/tests.state';
import { IconComponent } from '@app/shared/components/icon/icon.component';
import { RoadLineComponent } from '@app/shared/components/road-line/road-line.component';
import { Store } from '@ngxs/store';
import { ReadinessComponent } from './components/readiness/readiness.component';
import { StreakComponent } from './components/streak/streak.component';

const DATE_CHECK_MS = 30_000;

@Component({
  selector: 'app-home',
  imports: [RouterLink, IconComponent, RoadLineComponent, ReadinessComponent, StreakComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:visibilitychange)': 'updateNow()' },
})
export class HomeComponent {
  private readonly store = inject(Store);

  private readonly mistakes = this.store.selectSignal(selectMistakes);
  private readonly tests = this.store.selectSignal(TestsState.getAllTests);
  private readonly progress = this.store.selectSignal(ProgressState.getAll);
  private readonly answers = this.store.selectSignal(AnswersState.getAll);
  private readonly questions = this.store.selectSignal(QuestionsState.getAll);

  /** The page may stay open overnight: the set for the day and the streak change with the date. */
  private readonly now = signal(Date.now());

  public readonly examSize = EXAM_SIZE;
  public readonly examMinutes = EXAM_MINUTES;
  public readonly maxMistakes = EXAM_MAX_MISTAKES;
  public readonly topicsText = count(categories.length, 'тема', 'теми', 'тем');

  public readonly mistakesCount = computed(() => this.mistakes().length);
  public readonly mistakesText = computed(() => countQuestions(this.mistakesCount()));

  /** The set for today; null until the questions are loaded. */
  public readonly daily = computed(() => {
    const questions = this.questions();
    if (!questions.length) {
      return null;
    }
    const { review, fresh, tomorrow } = planDay(questions, this.tests(), this.answers(), this.now());
    return {
      left: review.length + fresh.length,
      text: [
        review.length ? `${review.length} на повторення` : '',
        fresh.length ? count(fresh.length, 'нове', 'нові', 'нових') : '',
      ]
        .filter(Boolean)
        .join(', '),
      tomorrow: tomorrow ? `Завтра на повторення: ${countQuestions(tomorrow)}` : 'Завтра буде нова добірка',
    };
  });

  private readonly data = this.store.selectSignal(selectLearningData);
  private readonly allQuestions = this.store.selectSignal(selectAllQuestions);

  private readonly days = computed(() => studyDays(this.data()));
  public readonly streak = computed(() => getStreak(this.days(), this.now()));

  /** Null until every topic is loaded: without some of them the estimate would be wrong. */
  public readonly readiness = computed(() => {
    const questions = this.allQuestions();
    return questions && getReadiness(questions, this.data());
  });

  public readonly warmWords = computed(() => dailyWords(this.now()));

  private readonly allAchievements = this.store.selectSignal(selectAchievements);
  public readonly achievements = computed(() => {
    const all = this.allAchievements();
    const next = nextAchievement(all);
    const progress = next && progressText(next);
    return {
      earned: all.filter(({ earnedAt }) => earnedAt !== null).length,
      total: all.length,
      hint: next ? `Далі: «${next.title}»${progress ? `. ${progress}` : ''}` : 'Усе зібрано. Марінусько, ти зірка 🌟',
    };
  });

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

  constructor() {
    this.store.dispatch(new QuestionsActions.Load());

    // The page may be on the screen at midnight, or when the computer wakes up: no event tells about
    // that, and a timer set for midnight is late by the time spent asleep.
    const timer = setInterval(() => {
      if (startOfDay(Date.now()) !== startOfDay(this.now())) {
        this.updateNow();
      }
    }, DATE_CHECK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected updateNow() {
    this.now.set(Date.now());
  }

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
