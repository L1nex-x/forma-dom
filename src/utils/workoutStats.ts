import type {
  ActiveWorkoutSession,
  CompletedWorkoutLog,
  Exercise,
  SetLog,
  WorkoutPlan,
  WorkoutPrItem,
  WorkoutSummaryData,
} from '../types/app';

export interface ExerciseHistoryEntry {
  id: string;
  dateKey: string;
  sets: SetLog[];
  totalReps: number;
  maxRep: number;
  load: string;
  isRampUp: boolean;
}

/** Целевое число подходов с учётом режима мягкого вкатывания (50–60% объёма) */
export function getEffectiveSetCount(baseSets: number, isRampUp: boolean): number {
  if (!isRampUp) return baseSets;
  if (baseSets <= 2) return 1;
  return 2;
}

/** Верхняя граница повторений/секунд из строки вроде "8–15", "10–12 / ногу", "40–60 сек" */
export function parseUpperRepBound(repsLabel: string): number {
  const nums = repsLabel.match(/\d+/g);
  if (!nums || nums.length === 0) return 12;
  return Number(nums[nums.length - 1]);
}

/** Последние N записей по конкретному упражнению (от новых к старым) */
export function getExerciseHistory(
  history: CompletedWorkoutLog[],
  exerciseId: string,
  limit = 5,
): ExerciseHistoryEntry[] {
  const result: ExerciseHistoryEntry[] = [];
  for (const log of history) {
    const sets = log.exercises[exerciseId];
    if (!sets) continue;
    const completed = sets.filter((s) => s.completed);
    if (completed.length === 0) continue;

    let totalReps = 0;
    let maxRep = 0;
    for (const s of completed) {
      totalReps += s.reps;
      if (s.reps > maxRep) maxRep = s.reps;
    }

    result.push({
      id: log.id,
      dateKey: log.dateKey,
      sets: completed,
      totalReps,
      maxRep,
      load: completed[0]?.load ?? '',
      isRampUp: Boolean(log.isRampUp),
    });

    if (result.length >= limit) break;
  }
  return result;
}

/** Лучший суммарный объём (повторения или секунды) по упражнению за всю историю */
export function getExerciseBestTotal(history: CompletedWorkoutLog[], exerciseId: string): number {
  let best = 0;
  for (const log of history) {
    const sets = log.exercises[exerciseId];
    if (!sets) continue;
    let sum = 0;
    for (const s of sets) {
      if (s.completed) sum += s.reps;
    }
    if (sum > best) best = sum;
  }
  return best;
}

/**
 * Мягкая автоподсказка прогрессии:
 * если в 2 последних полноценных (не вкатывание) тренировках подряд
 * все рабочие подходы закрыты на верхнюю границу повторений и выше.
 */
export function shouldSuggestProgression(
  history: CompletedWorkoutLog[],
  exercise: Exercise,
): boolean {
  const upper = parseUpperRepBound(exercise.repsLabel);
  let consecutive = 0;

  for (const log of history) {
    if (log.isRampUp) continue;
    const sets = log.exercises[exercise.id];
    if (!sets) continue;
    const completed = sets.filter((s) => s.completed);
    if (completed.length === 0) continue;

    const minNeededSets = Math.max(1, exercise.sets - 1);
    const hitCap = completed.length >= minNeededSets && completed.every((s) => s.reps >= upper);

    if (hitCap) {
      consecutive += 1;
      if (consecutive >= 2) return true;
    } else {
      return false;
    }
  }

  return false;
}

/** Формирует данные для короткого экрана итогов после завершения тренировки */
export function buildWorkoutSummary(
  session: ActiveWorkoutSession,
  plan: WorkoutPlan,
  previousHistory: CompletedWorkoutLog[],
): WorkoutSummaryData {
  const startedMs = Date.parse(session.startedAt);
  const elapsedMin = Number.isFinite(startedMs)
    ? Math.max(1, Math.round((Date.now() - startedMs) / 60000))
    : 1;

  let totalSetsDone = 0;
  let totalReps = 0;
  let totalPlankSeconds = 0;
  const newPrs: WorkoutPrItem[] = [];

  for (const ex of plan.exercises) {
    const sets = session.sets[ex.id] ?? [];
    const completed = sets.filter((s) => s.completed);
    if (completed.length === 0) continue;

    totalSetsDone += completed.length;
    const sum = completed.reduce((acc, s) => acc + s.reps, 0);

    if (ex.isTimed) {
      totalPlankSeconds += sum;
    } else {
      totalReps += sum;
    }

    const prevBest = getExerciseBestTotal(previousHistory, ex.id);
    if (prevBest > 0 && sum > prevBest) {
      newPrs.push({
        exerciseId: ex.id,
        exerciseName: ex.name,
        isTimed: Boolean(ex.isTimed),
        previousBest: prevBest,
        newBest: sum,
      });
    }
  }

  return {
    workoutTitle: plan.title,
    durationMinutes: elapsedMin,
    totalSetsDone,
    totalReps,
    totalPlankSeconds,
    isRampUp: Boolean(session.isRampUp),
    isPlanB: session.workoutId === 'planB',
    newPrs,
  };
}
