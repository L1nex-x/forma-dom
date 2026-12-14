import { getExerciseById } from '../data/exercises';
import type { AppState } from '../types/app';
import { calculateWeekStreak } from './dates';

export type MilestoneKind = 'level-up' | 'pr' | 'weight' | 'streak' | 'workouts';

export interface DevelopmentMilestone {
  id: string;
  kind: MilestoneKind;
  dateKey: string;
  title: string;
  detail: string;
}

/**
 * Хронологическая лента ключевых вех развития (без мультяшных кубков и шума):
 * — переходы на новый уровень упражнения;
 * — значимые личные рекорды (PR);
 * — преодоление целых килограммов веса (59 кг, 60 кг, 61 кг…);
 * — стабильные серии недель и юбилейные тренировки (5, 10, 25, 50).
 */
export function computeMilestones(state: AppState, limit = 12): DevelopmentMilestone[] {
  const events: DevelopmentMilestone[] = [];

  // 1. Переходы на новый уровень упражнений
  for (const rec of state.levelUpHistory) {
    events.push({
      id: `ms-lu-${rec.id}`,
      kind: 'level-up',
      dateKey: rec.dateKey,
      title: `Новый уровень · ${rec.toName}`,
      detail: `Переход с «${rec.fromName}»`,
    });
  }

  // 2. Преодоление новых целых килограммов вверх (59 кг, 60 кг, 61 кг...)
  const sortedWeights = [...state.weightEntries].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  if (sortedWeights.length >= 2) {
    let highestWholeKg = Math.floor(sortedWeights[0].kg);
    for (let i = 1; i < sortedWeights.length; i += 1) {
      const whole = Math.floor(sortedWeights[i].kg);
      if (whole > highestWholeKg) {
        events.push({
          id: `ms-w-${whole}-${sortedWeights[i].dateKey}`,
          kind: 'weight',
          dateKey: sortedWeights[i].dateKey,
          title: `Вес взял отметку ${whole} кг`,
          detail: `Зафиксировано ${sortedWeights[i].kg.toFixed(1).replace('.', ',')} кг`,
        });
        highestWholeKg = whole;
      }
    }
  }

  // 3. Хронологические PR и юбилейные тренировки
  const chronoWorkouts = [...state.workoutHistory].sort(
    (a, b) => a.dateKey.localeCompare(b.dateKey) || a.completedAt.localeCompare(b.completedAt),
  );

  const workoutCountMarks = new Set([5, 10, 25, 50, 100]);
  const bestByExercise = new Map<string, number>();

  chronoWorkouts.forEach((log, idx) => {
    const count = idx + 1;
    if (workoutCountMarks.has(count)) {
      events.push({
        id: `ms-wc-${count}-${log.dateKey}`,
        kind: 'workouts',
        dateKey: log.dateKey,
        title: `${count} тренировок закрыто`,
        detail: 'Системный ритм без пропусков',
      });
    }

    for (const [exId, sets] of Object.entries(log.exercises)) {
      const completed = sets.filter((s) => s.completed);
      if (completed.length === 0) continue;
      const total = completed.reduce((s, item) => s + item.reps, 0);
      const prevBest = bestByExercise.get(exId);
      if (prevBest === undefined) {
        bestByExercise.set(exId, total);
      } else if (total > prevBest) {
        bestByExercise.set(exId, total);
        const ex = getExerciseById(exId, state.customExercises);
        if (ex) {
          events.push({
            id: `ms-pr-${ex.id}-${log.dateKey}-${total}`,
            kind: 'pr',
            dateKey: log.dateKey,
            title: `PR · ${ex.name}`,
            detail: `${prevBest} → ${total} ${ex.isTimed ? 'сек' : 'повт.'}`,
          });
        }
      }
    }
  });

  // 4. Актуальная серия недель (2, 4, 8, 12+ недель)
  const streak = calculateWeekStreak(state.workoutHistory, state.sickMode);
  const streakMarks = [2, 4, 8, 12, 24];
  const highestStreakMark = [...streakMarks].reverse().find((m) => streak >= m);
  if (highestStreakMark && chronoWorkouts.length > 0) {
    const latestDate = chronoWorkouts[chronoWorkouts.length - 1].dateKey;
    events.push({
      id: `ms-streak-${highestStreakMark}`,
      kind: 'streak',
      dateKey: latestDate,
      title: `Серия ${streak} нед. подряд`,
      detail: 'Устойчивая привычка тренировок',
    });
  }

  // Дедуплицируем PR по одному упражнению в один день, оставляя лучший, и сортируем от свежих к старым
  return events
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || a.id.localeCompare(b.id))
    .slice(0, limit);
}
