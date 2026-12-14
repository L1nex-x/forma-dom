import { getExerciseTierInfo } from '../data/exerciseProgressions';
import { getExerciseById, MUSCLE_GROUP_LABELS, MUSCLE_GROUP_ORDER } from '../data/exercises';
import { WORKOUT_PLANS } from '../data/workouts';
import type {
  AppState,
  CompletedWorkoutLog,
  EffortRating,
  Exercise,
  MuscleGroup,
  WorkoutId,
} from '../types/app';
import { daysBetween, getIsoWeekKey, parseDateKey, toDateKey } from './dates';
import { computeWeeklyMuscleVolume } from './weeklyAnalytics';
import { getEffectiveSetCount, getExerciseHistory, resolveWorkoutExercises } from './workoutStats';

export type ProgressionAction =
  | 'baseline'
  | 'reps-up'
  | 'sets-up'
  | 'load-up'
  | 'level-up'
  | 'hold'
  | 'soft-return'
  | 'deload';

export interface ExerciseProgressionAdvice {
  exerciseId: string;
  action: ProgressionAction;
  /** Короткий бейдж для карточки упражнения (1–3 слова) */
  badge: string;
  /** Однострочное объяснение причины (открывается по тапу) */
  reason: string;
  targetSets: number;
  targetReps: number;
  targetLoad: string;
  nextExerciseId?: string;
  nextExerciseName?: string;
  nextExerciseStartReps?: number;
  /** 0..100: насколько упражнение близко к следующей ступени/прорыву */
  readinessPct: number;
  tierLevel: number;
  tierTotal: number;
}

export interface OrganismAdaptationStatus {
  tone: 'optimal' | 'caution' | 'recovery' | 'deload';
  shortBadge: string;
  headline: string;
  avgSleep3DaysMin: number | null;
  lowSleepRecovery: boolean;
  daysSinceLastWorkout: number | null;
  autoSoftReturn: boolean;
  softReturnReason: string | null;
  continuousActiveWeeks: number;
  deloadSuggested: boolean;
  deloadReason: string | null;
  deloadActive: boolean;
}

export interface MuscleDevelopmentItem {
  group: MuscleGroup;
  label: string;
  /** 1..5 */
  level: number;
  levelLabel: string;
  /** 0..100 внутри уровня / общий индекс развития */
  progressPct: number;
  weeklySets: number;
  targetMax: number;
  workoutsTouched: number;
}

export interface UpcomingBreakthrough {
  exerciseId: string;
  exerciseName: string;
  group: MuscleGroup;
  action: 'level-up' | 'load-up' | 'sets-up' | 'reps-up';
  badge: string;
  nextLabel: string;
  readinessPct: number;
}

export interface BodyDevelopmentReport {
  adaptation: OrganismAdaptationStatus;
  overallLevel: number;
  overallProgressPct: number;
  muscles: MuscleDevelopmentItem[];
  breakthroughs: UpcomingBreakthrough[];
  totalLevelUps: number;
}

const LEVEL_LABELS = ['База', 'Уверенный', 'Развитый', 'Сильный', 'Мастер'];

/** Парсит диапазон повторений/секунд ("8–15", "40–60 сек", "10–12 / ногу") */
export function parseRepRange(repsLabel: string, fallbackReps = 10): { min: number; max: number } {
  const nums =
    repsLabel
      .match(/\d+/g)
      ?.map(Number)
      .filter((n) => Number.isFinite(n) && n > 0) ?? [];
  if (nums.length === 0) return { min: Math.max(4, fallbackReps - 2), max: fallbackReps + 2 };
  if (nums.length === 1) return { min: nums[0], max: nums[0] };
  return {
    min: Math.min(nums[0], nums[nums.length - 1]),
    max: Math.max(nums[0], nums[nums.length - 1]),
  };
}

/** Определяет, является ли вариант нагрузки явным облегчением относительно стандартного */
function isRegressionLoadLabel(label: string): boolean {
  return /(с колен|руки на диване|руки на опоре|обычные от пола|без веса|облегч|легче)/i.test(
    label,
  );
}

/** Извлекает вес в кг из строки вроде "14 кг", "Рюкзак +6 кг", "2×6 кг" */
function extractLoadKg(label: string): number | null {
  const multMatch = label.match(/(\d+(?:[.,]\d+)?)\s*[×xх]\s*(\d+(?:[.,]\d+)?)\s*кг/i);
  if (multMatch) {
    return (
      Number.parseFloat(multMatch[1].replace(',', '.')) *
      Number.parseFloat(multMatch[2].replace(',', '.'))
    );
  }
  const singleMatch = label.match(/\+?(\d+(?:[.,]\d+)?)\s*кг/i);
  if (singleMatch) {
    return Number.parseFloat(singleMatch[1].replace(',', '.'));
  }
  return null;
}

/** Возвращает следующую более тяжёлую ступень из exercise.loadOptions */
export function getNextHarderLoadOption(exercise: Exercise, currentLoad: string): string | null {
  const options = exercise.loadOptions;
  if (!options || options.length <= 1) return null;

  const curIdx = options.findIndex((o) => o.toLowerCase() === currentLoad.trim().toLowerCase());
  const curKg = extractLoadKg(currentLoad);
  const curIsRegression = isRegressionLoadLabel(currentLoad);

  const startIdx = curIdx >= 0 ? curIdx + 1 : 0;
  for (let i = startIdx; i < options.length; i += 1) {
    const candidate = options[i];
    if (candidate.toLowerCase() === currentLoad.trim().toLowerCase()) continue;
    // Пропускаем облегчённые варианты, если сейчас уже не на облегчении
    if (!curIsRegression && isRegressionLoadLabel(candidate)) continue;
    const candKg = extractLoadKg(candidate);
    if (curKg !== null && candKg !== null && candKg < curKg) continue;
    return candidate;
  }

  return null;
}

/** Короткий бейдж для перехода на новую нагрузку/темп */
function buildLoadBadge(nextLoad: string): string {
  const lower = nextLoad.toLowerCase();
  if (lower.includes('темп')) return '↑ Темп 3с';
  if (lower.includes('пауза')) return '↑ Пауза';
  if (lower.includes('рюкзак')) return '↑ Рюкзак';
  const kg = extractLoadKg(nextLoad);
  if (kg !== null) return `↑ ${nextLoad.length <= 14 ? nextLoad : '+вес'}`;
  return '↑ Нагрузка';
}

/** Средняя длительность сна за последние 3 записанных дня (в окне 4 последних дней) */
function computeRecentAvgSleepMin(state: AppState, todayKey: string): number | null {
  const today = parseDateKey(todayKey);
  const mins: number[] = [];
  for (let offset = 0; offset < 4; offset += 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const key = toDateKey(d);
    const dur = state.dailyLogs[key]?.sleep?.durationMinutes;
    if (typeof dur === 'number' && dur >= 120 && dur <= 900) {
      mins.push(dur);
      if (mins.length >= 3) break;
    }
  }
  if (mins.length === 0) return null;
  return Math.round(mins.reduce((a, b) => a + b, 0) / mins.length);
}

/** Считает количество подряд идущих активных недель (с ≥ 2 тренировками) без разгрузок */
function countContinuousTrainingWeeks(history: CompletedWorkoutLog[]): number {
  if (history.length === 0) return 0;
  const weekCounts = new Map<string, { full: number; hasDeload: boolean }>();

  for (const log of history) {
    const wk = getIsoWeekKey(parseDateKey(log.dateKey));
    const entry = weekCounts.get(wk) ?? { full: 0, hasDeload: false };
    if (log.isDeload) {
      entry.hasDeload = true;
    } else if (!log.isRampUp) {
      entry.full += 1;
    }
    weekCounts.set(wk, entry);
  }

  let weeks = 0;
  const cursor = new Date();
  for (let i = 0; i < 20; i += 1) {
    const wk = getIsoWeekKey(cursor);
    const info = weekCounts.get(wk);
    if (info?.hasDeload) break;
    if (info && info.full >= 2) {
      weeks += 1;
    } else if (i > 0) {
      break;
    }
    cursor.setDate(cursor.getDate() - 7);
  }
  return weeks;
}

/** Проверяет накопленную усталость / стагнацию по последним 3 полноценным тренировкам */
function detectFatigueOrStagnation(history: CompletedWorkoutLog[]): boolean {
  const recentFull = history.filter((l) => !l.isRampUp && !l.isDeload && !l.isPlanB).slice(0, 3);
  if (recentFull.length < 2) return false;

  let hardSessions = 0;
  for (const log of recentFull) {
    const ratings = Object.values(log.exerciseEffort ?? {});
    if (ratings.length === 0) continue;
    const hardCount = ratings.filter((r) => r === 'hard' || r === 'limit').length;
    if (hardCount / ratings.length >= 0.45) {
      hardSessions += 1;
    }
  }

  // Падение суммарных повторений в последних 2 сессиях + высокая тяжесть
  const repsOf = (log: CompletedWorkoutLog) =>
    Object.values(log.exercises).reduce(
      (sum, sets) => sum + sets.reduce((s, item) => s + (item.completed ? item.reps : 0), 0),
      0,
    );

  if (hardSessions >= 2 && recentFull.length >= 2) {
    const latestReps = repsOf(recentFull[0]);
    const prevReps = repsOf(recentFull[1]);
    if (latestReps <= prevReps) return true;
  }

  return hardSessions >= 3;
}

/**
 * Единая оценка состояния адаптации организма:
 * — сон < 6ч за последние 3 дня → осторожный режим (не форсируем рост);
 * — выход из болезни или перерыв ≥ 6 дней → мягкий возврат (-15–20%);
 * — 5+ недель подряд без пауз или 2–3 тяжёлых сессии со стагнацией → авто-предложение разгрузки (-30%).
 */
export function computeAdaptationStatus(
  state: AppState,
  todayKey: string = toDateKey(),
): OrganismAdaptationStatus {
  const avgSleep3DaysMin = computeRecentAvgSleepMin(state, todayKey);
  const lowSleepRecovery = avgSleep3DaysMin !== null && avgSleep3DaysMin < 360;

  const latestLog = state.workoutHistory[0];
  const daysSinceLastWorkout = latestLog
    ? Math.max(0, daysBetween(latestLog.dateKey, todayKey))
    : null;

  const hasSickRamp = !state.sickMode.active && state.sickMode.rampUpRemaining > 0;
  const hasGapSoftReturn =
    !state.sickMode.active &&
    !state.deloadActive &&
    daysSinceLastWorkout !== null &&
    daysSinceLastWorkout >= 6;
  const autoSoftReturn = hasSickRamp || hasGapSoftReturn;

  const softReturnReason = hasSickRamp
    ? `Вкатывание после паузы · осталось ${state.sickMode.rampUpRemaining}`
    : hasGapSoftReturn && daysSinceLastWorkout !== null
      ? `Перерыв ${daysSinceLastWorkout} дн. · мягкий вход (-20%)`
      : null;

  const continuousActiveWeeks = countContinuousTrainingWeeks(state.workoutHistory);
  const fatigued = detectFatigueOrStagnation(state.workoutHistory);
  const deloadDismissedToday = state.deloadDismissedDateKey === todayKey;

  let deloadReason: string | null = null;
  if (fatigued) {
    deloadReason = 'Высокая усталость в последних сессиях — разгрузка ускорит рост';
  } else if (continuousActiveWeeks >= 5) {
    deloadReason = `${continuousActiveWeeks} нед. подряд без спада — пора дать ЦНС восстановиться`;
  }

  const deloadActive = Boolean(state.deloadActive);
  const deloadSuggested =
    !deloadActive &&
    !state.sickMode.active &&
    !autoSoftReturn &&
    !deloadDismissedToday &&
    deloadReason !== null;

  if (deloadActive) {
    return {
      tone: 'deload',
      shortBadge: 'Разгрузка',
      headline: 'Лёгкий объём (-30%) для суперкомпенсации',
      avgSleep3DaysMin,
      lowSleepRecovery,
      daysSinceLastWorkout,
      autoSoftReturn,
      softReturnReason,
      continuousActiveWeeks,
      deloadSuggested: false,
      deloadReason,
      deloadActive: true,
    };
  }

  if (autoSoftReturn) {
    return {
      tone: 'recovery',
      shortBadge: 'Мягкий вход',
      headline: softReturnReason ?? 'Плавный возврат без перегруза',
      avgSleep3DaysMin,
      lowSleepRecovery,
      daysSinceLastWorkout,
      autoSoftReturn: true,
      softReturnReason,
      continuousActiveWeeks,
      deloadSuggested: false,
      deloadReason: null,
      deloadActive: false,
    };
  }

  if (deloadSuggested) {
    return {
      tone: 'caution',
      shortBadge: 'Пора разгрузиться',
      headline: deloadReason ?? 'Рекомендуется лёгкая сессия (-30%)',
      avgSleep3DaysMin,
      lowSleepRecovery,
      daysSinceLastWorkout,
      autoSoftReturn: false,
      softReturnReason: null,
      continuousActiveWeeks,
      deloadSuggested: true,
      deloadReason,
      deloadActive: false,
    };
  }

  if (lowSleepRecovery) {
    const hrs = ((avgSleep3DaysMin ?? 0) / 60).toFixed(1).replace('.', ',');
    return {
      tone: 'caution',
      shortBadge: `Сон ${hrs} ч`,
      headline: 'Недосып за 3 дня — держим рабочий объём без рывков',
      avgSleep3DaysMin,
      lowSleepRecovery: true,
      daysSinceLastWorkout,
      autoSoftReturn: false,
      softReturnReason: null,
      continuousActiveWeeks,
      deloadSuggested: false,
      deloadReason: null,
      deloadActive: false,
    };
  }

  return {
    tone: 'optimal',
    shortBadge: 'Готов к росту',
    headline: 'Восстановление в норме — можно плавно добавлять',
    avgSleep3DaysMin,
    lowSleepRecovery: false,
    daysSinceLastWorkout,
    autoSoftReturn: false,
    softReturnReason: null,
    continuousActiveWeeks,
    deloadSuggested: false,
    deloadReason: null,
    deloadActive: false,
  };
}

function getLastEffortForExercise(
  history: CompletedWorkoutLog[],
  exerciseId: string,
  logId: string,
): EffortRating {
  const match = history.find((l) => l.id === logId);
  return match?.exerciseEffort?.[exerciseId] ?? 'normal';
}

/**
 * 4-ступенчатый движок прогрессии под домашний инвентарь:
 * 1) Double Progression (повторения/секунды к верхней границе диапазона);
 * 2) Рабочий объём (+1 подход, если группа ниже недельного максимума);
 * 3) Вес / темп / пауза / рюкзак (следующая ступень из loadOptions со сбросом повторений к нижней границе);
 * 4) Вариация упражнения (следующий уровень в графе exerciseProgressions.ts).
 */
export function computeExerciseProgression(
  exercise: Exercise,
  state: AppState,
  options: {
    isRampUp?: boolean;
    isDeload?: boolean;
    weeklyMuscleSets?: number;
    weeklyTargetMax?: number;
    adaptation?: OrganismAdaptationStatus;
  } = {},
): ExerciseProgressionAdvice {
  const adaptation = options.adaptation ?? computeAdaptationStatus(state);
  const tierInfo = getExerciseTierInfo(exercise.id);
  const tierLevel = tierInfo?.tierLevel ?? 1;
  const tierTotal = tierInfo?.total ?? 1;
  const range = parseRepRange(exercise.repsLabel, exercise.defaultReps);

  const historyEntries = getExerciseHistory(state.workoutHistory, exercise.id, 4);
  const fullHistory = historyEntries.filter((h) => !h.isRampUp);
  const latest = fullHistory[0] ?? historyEntries[0] ?? null;

  const baseLoad = latest?.load || exercise.defaultLoad;
  const lastMinRep = latest
    ? latest.sets.reduce((m, s) => Math.min(m, s.reps), Number.POSITIVE_INFINITY)
    : exercise.defaultReps;
  const safeLastMin = Number.isFinite(lastMinRep) ? lastMinRep : exercise.defaultReps;

  // 1. Активная разгрузка (-30% объёма)
  if (options.isDeload || adaptation.deloadActive) {
    const deloadSets = Math.max(2, Math.round(exercise.sets * 0.7));
    const deloadReps = Math.max(range.min, Math.round(safeLastMin * 0.85));
    return {
      exerciseId: exercise.id,
      action: 'deload',
      badge: '↓ Разгрузка',
      reason: `Разгрузочная сессия: ${deloadSets}×${deloadReps} без отказа для восстановления`,
      targetSets: deloadSets,
      targetReps: deloadReps,
      targetLoad: baseLoad,
      readinessPct: 20,
      tierLevel,
      tierTotal,
    };
  }

  // 2. Мягкий возврат (после болезни или перерыва ≥ 6 дней)
  if (options.isRampUp || adaptation.autoSoftReturn) {
    const rampSets = getEffectiveSetCount(exercise.sets, true);
    const rampReps = Math.max(
      Math.max(4, range.min - (exercise.isTimed ? 5 : 1)),
      Math.round(safeLastMin * 0.85),
    );
    return {
      exerciseId: exercise.id,
      action: 'soft-return',
      badge: '↺ Возврат',
      reason: adaptation.softReturnReason ?? 'Плавный вход: работай с запасом 2–3 повторения',
      targetSets: rampSets,
      targetReps: rampReps,
      targetLoad: baseLoad,
      readinessPct: 25,
      tierLevel,
      tierTotal,
    };
  }

  // 3. Первое выполнение упражнения (ещё нет истории)
  if (!latest) {
    return {
      exerciseId: exercise.id,
      action: 'baseline',
      badge: 'Старт',
      reason: `Базовая точка: выполни ${exercise.sets}×${exercise.defaultReps} и оцени тяжесть`,
      targetSets: exercise.sets,
      targetReps: exercise.defaultReps,
      targetLoad: exercise.defaultLoad,
      readinessPct: 15,
      tierLevel,
      tierTotal,
    };
  }

  const lastEffort = getLastEffortForExercise(state.workoutHistory, exercise.id, latest.id);
  const doneSets = latest.sets.length;
  const lastRepsSummary = latest.sets.map((s) => s.reps).join('/');

  // Авторегуляция по сну и предельному RPE
  if (adaptation.lowSleepRecovery && (lastEffort === 'hard' || lastEffort === 'limit')) {
    return {
      exerciseId: exercise.id,
      action: 'hold',
      badge: 'Держим',
      reason: `Сон < 6 ч и прошлый раз было тяжело (${lastRepsSummary}) — закрепляем без роста`,
      targetSets: Math.max(exercise.sets, doneSets),
      targetReps: safeLastMin,
      targetLoad: baseLoad,
      readinessPct: 45,
      tierLevel,
      tierTotal,
    };
  }

  if (lastEffort === 'limit') {
    return {
      exerciseId: exercise.id,
      action: 'hold',
      badge: 'Закрепляем',
      reason: `Прошлый раз «Предел» (${lastRepsSummary}) — повтори ту же цель чище по технике`,
      targetSets: doneSets,
      targetReps: safeLastMin,
      targetLoad: baseLoad,
      readinessPct: 40,
      tierLevel,
      tierTotal,
    };
  }

  const allHitCap = latest.sets.every((s) => s.reps >= range.max);
  const allHitMin = latest.sets.every((s) => s.reps >= range.min);
  const repProgressFraction = Math.max(
    0,
    Math.min(1, (safeLastMin - range.min) / Math.max(1, range.max - range.min)),
  );

  // Если было «Тяжело», не гоним вверх, пока все сеты не стали уверенными
  if (lastEffort === 'hard' && !allHitCap) {
    return {
      exerciseId: exercise.id,
      action: 'hold',
      badge: 'Закрепляем',
      reason: `Прошлый раз «Тяжело» (${lastRepsSummary}) — удерживаем вес и набираем уверенность`,
      targetSets: Math.max(exercise.sets, doneSets),
      targetReps: safeLastMin,
      targetLoad: baseLoad,
      readinessPct: Math.round(25 + repProgressFraction * 40),
      tierLevel,
      tierTotal,
    };
  }

  // ==================== СТУПЕНЬ 1: ПОВТОРЕНИЯ (DOUBLE PROGRESSION) ====================
  if (!allHitCap) {
    const step = exercise.isTimed ? 5 : lastEffort === 'easy' ? 2 : 1;
    const nextReps =
      allHitMin || lastEffort === 'easy' ? Math.min(range.max, safeLastMin + step) : range.min;
    const delta = Math.max(1, nextReps - safeLastMin);
    const unitLabel = exercise.isTimed ? 'сек' : 'повт';

    return {
      exerciseId: exercise.id,
      action: 'reps-up',
      badge: `↑ +${delta} ${unitLabel}`,
      reason:
        lastEffort === 'easy'
          ? `Прошлый раз было легко (${lastRepsSummary}) — ускоряем шаг до ${nextReps}`
          : `Прошлый раз ${lastRepsSummary} — добавляем до ${nextReps} ${unitLabel} в подходе`,
      targetSets: Math.max(exercise.sets, doneSets),
      targetReps: nextReps,
      targetLoad: baseLoad,
      readinessPct: Math.round(30 + repProgressFraction * 50),
      tierLevel,
      tierTotal,
    };
  }

  // Потолок повторений закрыт! Выбираем Ступень 2 → 3 → 4
  const nextLoad = getNextHarderLoadOption(exercise, baseLoad);
  const nextExId = tierInfo?.nextExerciseId ?? null;
  const nextEx = nextExId ? getExerciseById(nextExId, state.customExercises) : undefined;

  // ==================== СТУПЕНЬ 2: РАБОЧИЙ ОБЪЁМ (+1 СЕТ) ====================
  // Добавляем 4-й рабочий подход для 2–3-сетовых упражнений, если недельный объём группы ниже потолка
  // и упражнение ещё не на максимальном отягощении (при максимальном отягощении сразу идём на Ступень 4)
  const maxSetsForExercise = Math.min(4, exercise.sets + 1);
  const weeklySets = options.weeklyMuscleSets ?? 0;
  const weeklyMax = options.weeklyTargetMax ?? 16;

  if (doneSets < maxSetsForExercise && weeklySets < weeklyMax && nextLoad) {
    const nextSets = doneSets + 1;
    const resetReps = Math.max(range.min, range.max - (exercise.isTimed ? 5 : 2));
    return {
      exerciseId: exercise.id,
      action: 'sets-up',
      badge: '↑ +1 сет',
      reason: `Потолок ${range.max} закрыт (${lastRepsSummary}) — добавляем ${nextSets}-й рабочий подход`,
      targetSets: nextSets,
      targetReps: resetReps,
      targetLoad: baseLoad,
      readinessPct: 86,
      tierLevel,
      tierTotal,
    };
  }

  // ==================== СТУПЕНЬ 3: ВЕС / ТЕМП / ПАУЗА / РЮКЗАК ====================
  if (nextLoad) {
    return {
      exerciseId: exercise.id,
      action: 'load-up',
      badge: buildLoadBadge(nextLoad),
      reason: `Потолок ${range.max} закрыт (${lastRepsSummary}) — переходим на «${nextLoad}» с ${range.min} повт.`,
      targetSets: exercise.sets,
      targetReps: range.min,
      targetLoad: nextLoad,
      readinessPct: 92,
      tierLevel,
      tierTotal,
    };
  }

  // Если нагрузка одна (нет loadOptions выше), добираем 4-й подход перед сменой вариации
  if (doneSets < maxSetsForExercise && weeklySets < weeklyMax && lastEffort !== 'easy') {
    const nextSets = doneSets + 1;
    const resetReps = Math.max(range.min, range.max - (exercise.isTimed ? 5 : 2));
    return {
      exerciseId: exercise.id,
      action: 'sets-up',
      badge: '↑ +1 сет',
      reason: `Потолок ${range.max} закрыт — наращиваем объём до ${nextSets} подходов перед переходом выше`,
      targetSets: nextSets,
      targetReps: resetReps,
      targetLoad: baseLoad,
      readinessPct: 90,
      tierLevel,
      tierTotal,
    };
  }

  // ==================== СТУПЕНЬ 4: НОВЫЙ УРОВЕНЬ УПРАЖНЕНИЯ ====================
  if (nextEx) {
    const prev2 = fullHistory[1];
    const prev2HitCap = Boolean(prev2?.sets.every((s) => s.reps >= range.max));
    const readyNow = lastEffort === 'easy' || prev2HitCap || doneSets >= maxSetsForExercise;
    const nextRange = parseRepRange(nextEx.repsLabel, nextEx.defaultReps);

    if (readyNow) {
      return {
        exerciseId: exercise.id,
        action: 'level-up',
        badge: '★ Новый уровень',
        reason: `Упражнение освоено на максимуме — готов к «${nextEx.name}» (${nextEx.sets}×${nextRange.min})`,
        targetSets: doneSets,
        targetReps: range.max,
        targetLoad: baseLoad,
        nextExerciseId: nextEx.id,
        nextExerciseName: nextEx.name,
        nextExerciseStartReps: nextRange.min,
        readinessPct: 100,
        tierLevel,
        tierTotal,
      };
    }

    return {
      exerciseId: exercise.id,
      action: 'hold',
      badge: '1 шаг до ↑',
      reason: `Закрой потолок ${range.max} ещё раз — и откроется «${nextEx.name}»`,
      targetSets: doneSets,
      targetReps: range.max,
      targetLoad: baseLoad,
      nextExerciseId: nextEx.id,
      nextExerciseName: nextEx.name,
      nextExerciseStartReps: nextRange.min,
      readinessPct: 94,
      tierLevel,
      tierTotal,
    };
  }

  // Верхняя вариация в цепочке уже освоена — растём дальше сверх диапазона
  const extraStep = exercise.isTimed ? 5 : 1;
  return {
    exerciseId: exercise.id,
    action: 'reps-up',
    badge: `↑ +${extraStep} ${exercise.isTimed ? 'сек' : 'повт'}`,
    reason: `Максимальная вариация в цепочке — улучшаем личный рекорд (${safeLastMin + extraStep})`,
    targetSets: doneSets,
    targetReps: safeLastMin + extraStep,
    targetLoad: baseLoad,
    readinessPct: 96,
    tierLevel,
    tierTotal,
  };
}

/**
 * Сводка «Развитие тела» для вкладки Прогресс:
 * — уровни развития по 7 мышечным группам;
 * — статус адаптации и авто-разгрузка;
 * — 1–3 ближайших прорыва среди активных упражнений программы.
 */
export function computeBodyDevelopmentReport(
  state: AppState,
  todayKey: string = toDateKey(),
  precomputedWeeklyVol?: ReturnType<typeof computeWeeklyMuscleVolume>,
): BodyDevelopmentReport {
  const adaptation = computeAdaptationStatus(state, todayKey);
  const weeklyVol =
    precomputedWeeklyVol ??
    computeWeeklyMuscleVolume(state.workoutHistory, state.customExercises, 7);
  const weeklyMap = new Map(weeklyVol.map((r) => [r.group, r]));

  const groupWorkouts = new Map<MuscleGroup, number>();
  const groupBestTierRatio = new Map<MuscleGroup, number>();
  const groupLoadSteps = new Map<MuscleGroup, number>();

  for (const log of state.workoutHistory) {
    const touchedInLog = new Set<MuscleGroup>();
    for (const [exId, sets] of Object.entries(log.exercises)) {
      const completed = sets.filter((s) => s.completed);
      if (completed.length === 0) continue;
      const ex = getExerciseById(exId, state.customExercises);
      if (!ex) continue;
      touchedInLog.add(ex.muscleGroup);

      const tier = getExerciseTierInfo(ex.id);
      if (tier && tier.total > 1) {
        const ratio = tier.tierLevel / tier.total;
        if (ratio > (groupBestTierRatio.get(ex.muscleGroup) ?? 0)) {
          groupBestTierRatio.set(ex.muscleGroup, ratio);
        }
      }

      const load = completed[0]?.load ?? '';
      const loadIdx = ex.loadOptions.findIndex((o) => o.toLowerCase() === load.toLowerCase());
      if (loadIdx > (groupLoadSteps.get(ex.muscleGroup) ?? 0)) {
        groupLoadSteps.set(ex.muscleGroup, loadIdx);
      }
    }
    for (const g of touchedInLog) {
      groupWorkouts.set(g, (groupWorkouts.get(g) ?? 0) + 1);
    }
  }

  const muscles: MuscleDevelopmentItem[] = MUSCLE_GROUP_ORDER.map((group) => {
    const vol = weeklyMap.get(group);
    const workoutsTouched = groupWorkouts.get(group) ?? 0;
    const tierRatio = groupBestTierRatio.get(group) ?? 0.2;
    const loadSteps = groupLoadSteps.get(group) ?? 0;

    // Композитный индекс развития 0..100: опыт (до 50) + ступень вариации (до 30) + отягощения/неделя (до 20)
    const expScore = Math.min(50, workoutsTouched * 4.2);
    const tierScore = workoutsTouched > 0 ? Math.min(30, tierRatio * 30) : 0;
    const loadAndVolScore = Math.min(
      20,
      loadSteps * 5 + ((vol?.sets ?? 0) >= (vol?.targetMin ?? 6) ? 8 : (vol?.sets ?? 0)),
    );
    const rawScore = Math.max(0, Math.min(100, Math.round(expScore + tierScore + loadAndVolScore)));
    const level = Math.max(1, Math.min(5, Math.floor(rawScore / 20) + 1));

    return {
      group,
      label: MUSCLE_GROUP_LABELS[group],
      level,
      levelLabel: LEVEL_LABELS[level - 1] ?? LEVEL_LABELS[0],
      progressPct: rawScore,
      weeklySets: vol?.sets ?? 0,
      targetMax: vol?.targetMax ?? 12,
      workoutsTouched,
    };
  });

  // Собираем уникальные упражнения из основных 4 программ (upper1, lower1, upper2, lower2)
  const mainPlanIds: WorkoutId[] = ['upper1', 'lower1', 'upper2', 'lower2'];
  const activeExercises = new Map<string, Exercise>();
  for (const wid of mainPlanIds) {
    if (!WORKOUT_PLANS[wid]) continue;
    for (const ex of resolveWorkoutExercises(wid, state.workoutOverrides, state.customExercises)) {
      activeExercises.set(ex.id, ex);
    }
  }

  const breakthroughs: UpcomingBreakthrough[] = [];
  for (const ex of activeExercises.values()) {
    const vol = weeklyMap.get(ex.muscleGroup);
    const advice = computeExerciseProgression(ex, state, {
      weeklyMuscleSets: vol?.sets ?? 0,
      weeklyTargetMax: vol?.targetMax ?? 14,
      adaptation,
    });

    if (
      advice.action === 'level-up' ||
      advice.action === 'load-up' ||
      advice.action === 'sets-up' ||
      (advice.action === 'hold' && advice.nextExerciseName) ||
      (advice.action === 'reps-up' && advice.readinessPct >= 65)
    ) {
      const nextLabel = advice.nextExerciseName
        ? `→ ${advice.nextExerciseName}`
        : advice.action === 'load-up'
          ? `→ ${advice.targetLoad}`
          : advice.action === 'sets-up'
            ? `→ ${advice.targetSets} подх.`
            : `→ ${advice.targetReps} ${ex.isTimed ? 'сек' : 'повт.'}`;

      breakthroughs.push({
        exerciseId: ex.id,
        exerciseName: ex.name,
        group: ex.muscleGroup,
        action:
          advice.action === 'hold' && advice.nextExerciseName
            ? 'level-up'
            : (advice.action as UpcomingBreakthrough['action']),
        badge: advice.badge,
        nextLabel,
        readinessPct: advice.readinessPct,
      });
    }
  }

  breakthroughs.sort((a, b) => b.readinessPct - a.readinessPct);

  const avgProgress = Math.round(
    muscles.reduce((sum, m) => sum + m.progressPct, 0) / Math.max(1, muscles.length),
  );
  const overallLevel = Math.max(1, Math.min(5, Math.floor(avgProgress / 20) + 1));

  return {
    adaptation,
    overallLevel,
    overallProgressPct: avgProgress,
    muscles,
    breakthroughs: breakthroughs.slice(0, 3),
    totalLevelUps: state.levelUpHistory.length,
  };
}
