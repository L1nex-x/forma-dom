import { getExerciseById, MUSCLE_GROUP_ORDER } from '../data/exercises';
import { calculateDailyNutritionTotals } from '../data/nutrition';
import type {
  AppState,
  CompletedWorkoutLog,
  Exercise,
  FreeFoodEntry,
  MuscleGroup,
  SavedFoodTemplate,
} from '../types/app';
import { toDateKey } from './dates';
import { hasMainSleepInterval } from './sleep';

export interface MuscleVolumeRow {
  group: MuscleGroup;
  sets: number;
  targetMin: number;
  targetMax: number;
  status: 'low' | 'optimal' | 'high';
}

export interface WeeklyRecapStats {
  workoutsCount: number;
  totalSets: number;
  totalReps: number;
  avgKcal: number;
  avgProtein: number;
  trackedNutritionDays: number;
  waterGoalDays: number;
  creatineDays: number;
  avgSleepMinutes: number | null;
  trackedSleepDays: number;
  weightDeltaKg: number | null;
}

export interface ExercisePrSummary {
  exerciseId: string;
  exerciseName: string;
  group: MuscleGroup;
  bestTotal: number;
  bestSingleSet: number;
  isTimed: boolean;
  dateKey: string;
  load: string;
}

export interface FrequentFoodItem {
  key: string;
  name: string;
  grams: number;
  isLiquid: boolean;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  hydrationMl?: number;
  count: number;
  lastDateKey: string;
}

/** Рекомендованные недельные ориентиры рабочих подходов для домашней программы */
const WEEKLY_SET_TARGETS: Record<MuscleGroup, { min: number; max: number }> = {
  chest: { min: 8, max: 14 },
  back: { min: 10, max: 16 },
  shoulders: { min: 6, max: 12 },
  biceps: { min: 6, max: 10 },
  triceps: { min: 6, max: 10 },
  legs: { min: 10, max: 18 },
  core: { min: 6, max: 12 },
};

function getLastNDaysKeys(days: number, anchorDate: Date = new Date()): string[] {
  const keys: string[] = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate() - i);
    keys.push(toDateKey(d));
  }
  return keys;
}

/**
 * Карта недельного объёма по 7 мышечным группам (Hevy / Fitbod):
 * считает реально выполненные рабочие подходы за последние 7 дней.
 */
export function computeWeeklyMuscleVolume(
  history: CompletedWorkoutLog[],
  customExercises: Exercise[],
  days = 7,
): MuscleVolumeRow[] {
  const windowKeys = new Set(getLastNDaysKeys(days));
  const counts: Record<MuscleGroup, number> = {
    chest: 0,
    back: 0,
    shoulders: 0,
    biceps: 0,
    triceps: 0,
    legs: 0,
    core: 0,
  };

  for (const log of history) {
    if (!windowKeys.has(log.dateKey)) continue;
    for (const [exId, sets] of Object.entries(log.exercises)) {
      const done = sets.filter((s) => s.completed).length;
      if (done === 0) continue;
      const ex = getExerciseById(exId, customExercises);
      if (!ex) continue;
      counts[ex.muscleGroup] += done;
    }
  }

  return MUSCLE_GROUP_ORDER.map((group) => {
    const target = WEEKLY_SET_TARGETS[group];
    const sets = counts[group];
    const status: MuscleVolumeRow['status'] =
      sets >= target.max ? 'high' : sets >= target.min ? 'optimal' : 'low';
    return {
      group,
      sets,
      targetMin: target.min,
      targetMax: target.max,
      status,
    };
  });
}

/** Компактная недельная сводка за последние 7 дней (Weekly Recap) */
export function computeWeeklyRecap(state: AppState): WeeklyRecapStats {
  const last7Keys = getLastNDaysKeys(7);
  const keySet = new Set(last7Keys);

  let workoutsCount = 0;
  let totalSets = 0;
  let totalReps = 0;

  for (const log of state.workoutHistory) {
    if (!keySet.has(log.dateKey)) continue;
    workoutsCount += 1;
    totalSets += log.totalSetsDone;
    for (const [exId, sets] of Object.entries(log.exercises)) {
      const ex = getExerciseById(exId, state.customExercises);
      if (ex?.isTimed) continue;
      for (const s of sets) {
        if (s.completed) totalReps += s.reps;
      }
    }
  }

  let kcalSum = 0;
  let proteinSum = 0;
  let trackedNutritionDays = 0;
  let waterGoalDays = 0;
  let creatineDays = 0;
  let sleepMinutesSum = 0;
  let trackedSleepDays = 0;
  const waterGoalMl = Math.round(state.profile.waterLiters * 1000 * 0.85);

  for (const dateKey of last7Keys) {
    const dayLog = state.dailyLogs[dateKey];
    if (!dayLog) continue;
    if (dayLog.creatineDone || dayLog.supplementsDone?.creatine) creatineDays += 1;
    if (dayLog.waterMl >= waterGoalMl) waterGoalDays += 1;
    if (dayLog.sleep && hasMainSleepInterval(dayLog.sleep) && dayLog.sleep.durationMinutes > 0) {
      sleepMinutesSum += dayLog.sleep.durationMinutes;
      trackedSleepDays += 1;
    }

    const totals = calculateDailyNutritionTotals(
      dayLog.selectedMealPlanId,
      dayLog.mealsDone,
      dayLog.freeFoodEntries,
    );
    if (totals.kcal > 0) {
      kcalSum += totals.kcal;
      proteinSum += totals.protein;
      trackedNutritionDays += 1;
    }
  }

  const sortedWeights = [...state.weightEntries].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  let weightDeltaKg: number | null = null;
  if (sortedWeights.length >= 2) {
    const latest = sortedWeights[sortedWeights.length - 1];
    const cutoffKey = last7Keys[last7Keys.length - 1];
    const baseline =
      [...sortedWeights].reverse().find((w) => w.dateKey <= cutoffKey && w.id !== latest.id) ??
      sortedWeights[sortedWeights.length - 2];
    if (baseline) {
      weightDeltaKg = Math.round((latest.kg - baseline.kg) * 10) / 10;
    }
  }

  return {
    workoutsCount,
    totalSets,
    totalReps,
    avgKcal: trackedNutritionDays > 0 ? Math.round(kcalSum / trackedNutritionDays) : 0,
    avgProtein: trackedNutritionDays > 0 ? Math.round(proteinSum / trackedNutritionDays) : 0,
    trackedNutritionDays,
    waterGoalDays,
    creatineDays,
    avgSleepMinutes: trackedSleepDays > 0 ? Math.round(sleepMinutesSum / trackedSleepDays) : null,
    trackedSleepDays,
    weightDeltaKg,
  };
}

/** Топ личных рекордов (PR) по всем выполненным упражнениям */
export function computeTopExercisePrs(
  history: CompletedWorkoutLog[],
  customExercises: Exercise[],
  limit = 6,
): ExercisePrSummary[] {
  const bestByEx = new Map<string, ExercisePrSummary>();

  for (const log of history) {
    for (const [exId, sets] of Object.entries(log.exercises)) {
      const completed = sets.filter((s) => s.completed);
      if (completed.length === 0) continue;
      const ex = getExerciseById(exId, customExercises);
      if (!ex) continue;

      const total = completed.reduce((acc, s) => acc + s.reps, 0);
      const maxSet = completed.reduce((m, s) => Math.max(m, s.reps), 0);
      const prev = bestByEx.get(ex.id);
      if (!prev || total > prev.bestTotal) {
        bestByEx.set(ex.id, {
          exerciseId: ex.id,
          exerciseName: ex.name,
          group: ex.muscleGroup,
          bestTotal: total,
          bestSingleSet: maxSet,
          isTimed: Boolean(ex.isTimed),
          dateKey: log.dateKey,
          load: completed[0]?.load ?? ex.defaultLoad,
        });
      }
    }
  }

  return Array.from(bestByEx.values())
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.bestTotal - a.bestTotal)
    .slice(0, limit);
}

/** Возвращает вчерашние блюда и частые блюда за последние 30 дней для 1-тап повтора (MacroFactor / Yazio) */
export function getRecentAndFrequentFoods(
  state: AppState,
  todayKey: string,
): {
  yesterdayDateKey: string;
  yesterdayEntries: FreeFoodEntry[];
  frequentItems: FrequentFoodItem[];
  favoriteItems: SavedFoodTemplate[];
} {
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayDateKey = toDateKey(yesterday);
  const yesterdayEntries = state.dailyLogs[yesterdayDateKey]?.freeFoodEntries ?? [];

  const freqMap = new Map<string, FrequentFoodItem>();
  const sortedDates = Object.keys(state.dailyLogs)
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 30);

  for (const dateKey of sortedDates) {
    const entries = state.dailyLogs[dateKey]?.freeFoodEntries ?? [];
    for (const entry of entries) {
      const normName = entry.name.trim().toLowerCase();
      if (!normName) continue;
      const existing = freqMap.get(normName);
      if (!existing) {
        freqMap.set(normName, {
          key: normName,
          name: entry.name.trim(),
          grams: entry.grams,
          isLiquid: Boolean(entry.isLiquid),
          kcal: entry.kcal,
          protein: entry.protein,
          fat: entry.fat,
          carbs: entry.carbs,
          hydrationMl: entry.hydrationMl,
          count: 1,
          lastDateKey: dateKey,
        });
      } else {
        existing.count += 1;
        if (dateKey > existing.lastDateKey && dateKey !== todayKey) {
          existing.lastDateKey = dateKey;
        }
      }
    }
  }

  const frequentItems = Array.from(freqMap.values())
    .sort((a, b) => b.count - a.count || b.lastDateKey.localeCompare(a.lastDateKey))
    .slice(0, 10);

  return {
    yesterdayDateKey,
    yesterdayEntries,
    frequentItems,
    favoriteItems: state.favoriteFoods,
  };
}
