import { getExerciseTierInfo } from '../data/exerciseProgressions';
import { getExerciseById, MUSCLE_GROUP_LABELS, MUSCLE_GROUP_ORDER } from '../data/exercises';
import { WORKOUT_PLANS } from '../data/workouts';
import type {
  AppState,
  CompletedWorkoutLog,
  EffortRating,
  Exercise,
  MuscleGroup,
  PlannedExerciseTarget,
  SessionEffortRating,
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
  | 'reps-down'
  | 'sets-down'
  | 'load-down'
  | 'level-down'
  | 'soft-return'
  | 'deload';

export interface ExerciseProgressionAdvice {
  exerciseId: string;
  action: ProgressionAction;
  /** Короткий бейдж для карточки упражнения (1–3 слова) */
  badge: string;
  /** Чёткое сравнение «было → стало» прямо на карточке (например: ↓ 3×10 · было 3×12 (тяжело)) */
  deltaSummary: string | null;
  /** Однострочное объяснение причины (открывается по тапу) */
  reason: string;
  targetSets: number;
  targetReps: number;
  targetLoad: string;
  targetRestSeconds: number;
  /** Предложение шага вверх по графу упражнений */
  nextExerciseId?: string;
  nextExerciseName?: string;
  nextExerciseStartReps?: number;
  /** Предложение временного упрощения при 2× «Предел» подряд */
  prevExerciseId?: string;
  prevExerciseName?: string;
  prevExerciseStartReps?: number;
  /** 0..100: насколько упражнение близко к следующей ступени/прорыву */
  readinessPct: number;
  tierLevel: number;
  tierTotal: number;
}

export interface WorkoutSessionDirective {
  mode: 'baseline' | 'ease-up' | 'push-up' | 'soft-return' | 'deload';
  prevSessionFeel: SessionEffortRating | null;
  /** Короткий текст для верхней плашки адаптации на экране «Тренировка» */
  bannerTitle: string | null;
  bannerDetail: string | null;
  /** Сдвиг рекомендованного отдыха для всей сессии (+15/+30 при тяжести, −15 при лёгкости) */
  restDeltaSec: number;
}

export interface NextSessionPreviewItem {
  exerciseId: string;
  exerciseName: string;
  direction: 'up' | 'down' | 'hold';
  badge: string;
  changeText: string;
}

export interface NextSessionPreview {
  headline: string;
  tone: 'up' | 'down' | 'neutral';
  items: NextSessionPreviewItem[];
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

/** Является ли упражнение тяжёлым базовым или одноногим (шаг прогрессии +1 вместо +2) */
function isHeavyCompoundOrUnilateral(exercise: Exercise): boolean {
  return /(болгар|на одной ноге|выпад|присед|армейск|жим стоя|отжимания домиком|лучник|archer|румынск)/i.test(
    exercise.name,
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
    if (!curIsRegression && isRegressionLoadLabel(candidate)) continue;
    const candKg = extractLoadKg(candidate);
    if (curKg !== null && candKg !== null && candKg < curKg) continue;
    return candidate;
  }

  return null;
}

/** Возвращает шаг назад по отягощению/темпу из exercise.loadOptions (для авто-понижения при «Предел») */
export function getPreviousEasierLoadOption(
  exercise: Exercise,
  currentLoad: string,
): string | null {
  const options = exercise.loadOptions;
  if (!options || options.length <= 1) return null;

  const curIdx = options.findIndex((o) => o.toLowerCase() === currentLoad.trim().toLowerCase());
  const curKg = extractLoadKg(currentLoad);
  if (curIdx > 0) {
    for (let i = curIdx - 1; i >= 0; i -= 1) {
      const candidate = options[i];
      if (candidate.toLowerCase() === currentLoad.trim().toLowerCase()) continue;
      const candKg = extractLoadKg(candidate);
      if (curKg !== null && candKg !== null && candKg > curKg) continue;
      return candidate;
    }
  }
  // Если стоял нестандартный темп/рюкзак, которого нет в списке — возвращаем defaultLoad
  if (currentLoad.trim().toLowerCase() !== exercise.defaultLoad.trim().toLowerCase()) {
    return exercise.defaultLoad;
  }
  return null;
}

/** Короткий бейдж для перехода на новую нагрузку/темп */
function buildLoadBadge(nextLoad: string, dir: 'up' | 'down' = 'up'): string {
  const arrow = dir === 'up' ? '↑' : '↓';
  const lower = nextLoad.toLowerCase();
  if (dir === 'down') {
    if (lower.includes('свой вес')) return '↓ Без доп. веса';
    return nextLoad.length <= 14 ? `↓ ${nextLoad}` : '↓ −вес';
  }
  if (lower.includes('темп')) return `${arrow} Темп 3с`;
  if (lower.includes('пауза')) return `${arrow} Пауза`;
  if (lower.includes('рюкзак')) return `${arrow} Рюкзак`;
  const kg = extractLoadKg(nextLoad);
  if (kg !== null) return `${arrow} ${nextLoad.length <= 14 ? nextLoad : '+вес'}`;
  return `${arrow} Нагрузка`;
}

function clampRestSeconds(base: number, delta: number): number {
  return Math.max(45, Math.min(240, Math.round((base + delta) / 15) * 15));
}

/** Автоматически выводит общее ощущение завершённой тренировки по оценкам упражнений */
export function inferSessionEffortFromExercises(
  exerciseEffort?: Record<string, EffortRating>,
): SessionEffortRating {
  const ratings = Object.values(exerciseEffort ?? {});
  if (ratings.length === 0) return 'normal';

  const total = ratings.length;
  const limitCount = ratings.filter((r) => r === 'limit').length;
  const hardCount = ratings.filter((r) => r === 'hard').length;
  const easyCount = ratings.filter((r) => r === 'easy').length;

  const heavyRatio = (limitCount + hardCount) / total;
  if (limitCount / total >= 0.4 || (heavyRatio >= 0.75 && limitCount > 0)) {
    return 'too-hard';
  }
  if (heavyRatio >= 0.6) {
    return 'hard';
  }
  if (easyCount / total >= 0.6 && hardCount === 0 && limitCount === 0) {
    return 'easy';
  }
  return 'normal';
}

/** Вычисляет директиву адаптации для всей сегодняшней тренировки на основе прошлой */
export function computeWorkoutSessionDirective(
  workoutId: WorkoutId,
  state: AppState,
  options: {
    customWorkoutId?: string;
    isRampUp?: boolean;
    isDeload?: boolean;
    forceBaseline?: boolean;
    adaptation?: OrganismAdaptationStatus;
  } = {},
): WorkoutSessionDirective {
  if (options.forceBaseline || workoutId === 'planB') {
    return {
      mode: 'baseline',
      prevSessionFeel: null,
      bannerTitle: null,
      bannerDetail: null,
      restDeltaSec: 0,
    };
  }

  const adaptation = options.adaptation ?? computeAdaptationStatus(state);

  if (options.isDeload || adaptation.deloadActive) {
    return {
      mode: 'deload',
      prevSessionFeel: null,
      bannerTitle: 'Разгрузочная тренировка (−30% объёма)',
      bannerDetail: 'Снизили подходы и повторения, чтобы ЦНС восстановилась',
      restDeltaSec: 15,
    };
  }

  if (options.isRampUp || adaptation.autoSoftReturn) {
    return {
      mode: 'soft-return',
      prevSessionFeel: null,
      bannerTitle: 'Мягкий вход после перерыва (−20%)',
      bannerDetail: adaptation.softReturnReason ?? 'Работаем с запасом 2–3 повторения',
      restDeltaSec: 15,
    };
  }

  // Ищем последнюю завершённую полноценную сессию этой же программы (или последнюю полноценную тренировку вообще)
  const fullLogs = state.workoutHistory.filter((l) => !l.isPlanB && !l.isRampUp && !l.isDeload);
  const matchingLog =
    fullLogs.find((l) =>
      options.customWorkoutId
        ? l.customWorkoutId === options.customWorkoutId
        : l.workoutId === workoutId && !l.customWorkoutId,
    ) ?? fullLogs[0];

  if (!matchingLog) {
    return {
      mode: 'baseline',
      prevSessionFeel: null,
      bannerTitle: null,
      bannerDetail: null,
      restDeltaSec: 0,
    };
  }

  const prevFeel: SessionEffortRating =
    matchingLog.sessionEffort ?? inferSessionEffortFromExercises(matchingLog.exerciseEffort);

  // Также проверяем «цель vs факт» по всей прошлой сессии
  let missedRatio = 0;
  if (matchingLog.plannedTargets) {
    const entries = Object.entries(matchingLog.plannedTargets);
    if (entries.length > 0) {
      let missedCount = 0;
      for (const [exId, target] of entries) {
        const sets = (matchingLog.exercises[exId] ?? []).filter((s) => s.completed);
        if (sets.length === 0) continue;
        const avgReps = sets.reduce((s, x) => s + x.reps, 0) / sets.length;
        if (sets.length < target.targetSets || avgReps < target.targetReps * 0.85) {
          missedCount += 1;
        }
      }
      missedRatio = missedCount / entries.length;
    }
  }

  if (prevFeel === 'too-hard' || (prevFeel === 'hard' && missedRatio >= 0.4)) {
    return {
      mode: 'ease-up',
      prevSessionFeel: prevFeel,
      bannerTitle: 'В прошлый раз было тяжело — сегодня облегчили план (−15%)',
      bannerDetail: 'Снизили нагрузку и добавили +15–30с к отдыху для восстановления',
      restDeltaSec: prevFeel === 'too-hard' ? 30 : 15,
    };
  }

  if (prevFeel === 'hard') {
    return {
      mode: 'ease-up',
      prevSessionFeel: 'hard',
      bannerTitle: 'Прошлая тренировка далась тяжело — план мягко разгружен',
      bannerDetail: 'Сбавили повторения/подходы в тяжёлых движениях и удлинили отдых',
      restDeltaSec: 15,
    };
  }

  if (prevFeel === 'easy' && missedRatio < 0.2) {
    return {
      mode: 'push-up',
      prevSessionFeel: 'easy',
      bannerTitle: 'В прошлый раз было легко — сегодня подняли нагрузку',
      bannerDetail: 'Добавили повторения / объём и убрали лишние паузы',
      restDeltaSec: -15,
    };
  }

  return {
    mode: 'baseline',
    prevSessionFeel: prevFeel,
    bannerTitle: null,
    bannerDetail: null,
    restDeltaSec: 0,
  };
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
    const feel = log.sessionEffort ?? inferSessionEffortFromExercises(log.exerciseEffort);
    if (feel === 'hard' || feel === 'too-hard') {
      hardSessions += 1;
    }
  }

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
 * — сон < 6ч за последние 3 дня → осторожный режим;
 * — выход из болезни или перерыв ≥ 6 дней → мягкий возврат (-20%);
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
      ? `Перерыв ${daysSinceLastWorkout} дн. · мягкий вход (−20%)`
      : null;

  const continuousActiveWeeks = countContinuousTrainingWeeks(state.workoutHistory);
  const fatigued = detectFatigueOrStagnation(state.workoutHistory);
  const deloadDismissedToday = state.deloadDismissedDateKey === todayKey;

  let deloadReason: string | null = null;
  if (fatigued) {
    deloadReason = 'Высокая усталость в последних сессиях — разгрузка ускорит восстановление';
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
      headline: 'Лёгкий объём (−30%) для суперкомпенсации',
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
      headline: deloadReason ?? 'Рекомендуется лёгкая сессия (−30%)',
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

function getLogDetailsForExercise(
  history: CompletedWorkoutLog[],
  exerciseId: string,
  logId: string,
): {
  effort: EffortRating | null;
  sessionFeel: SessionEffortRating | null;
  plannedTarget: PlannedExerciseTarget | null;
} {
  const match = history.find((l) => l.id === logId);
  if (!match) return { effort: null, sessionFeel: null, plannedTarget: null };
  return {
    effort: match.exerciseEffort?.[exerciseId] ?? null,
    sessionFeel: match.sessionEffort ?? inferSessionEffortFromExercises(match.exerciseEffort),
    plannedTarget: match.plannedTargets?.[exerciseId] ?? null,
  };
}

function formatPlanCompact(sets: number, reps: number, isTimed?: boolean): string {
  return `${sets}×${reps}${isTimed ? 'с' : ''}`;
}

/**
 * Двусторонний 4-ступенчатый движок адаптации тренировок (v4.4):
 * — Учитывает: (1) цель vs факт прошлой сессии, (2) RPE упражнения, (3) общую тяжесть прошлой тренировки.
 * — ВНИЗ (Auto-Regression): при «Тяжело» (недобор / 2× подряд / тяжёлая сессия) и при «Предел»
 *   реально снижает повторения (−1..−2), подходы (−1 при 4+), отягощение/темп, увеличивает отдых (+15..+30с)
 *   и при 2× «Предел» предлагает временное упрощение вариации в 1 тап.
 * — ВВЕРХ (Auto-Progression): при «Легко» заметно поднимает цель (+2 повт., +1 для тяжёлых/одноногих,
 *   затем +1 сет → +вес/темп → ★ Новый уровень); при «Норм» — плавная микро-прогрессия (+1 повт.).
 */
export function computeExerciseProgression(
  exercise: Exercise,
  state: AppState,
  options: {
    isRampUp?: boolean;
    isDeload?: boolean;
    forceBaseline?: boolean;
    sessionDirective?: WorkoutSessionDirective;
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
  const safeMinFloor = exercise.isTimed ? 20 : Math.max(4, range.min - 2);
  const unitSuffix = exercise.isTimed ? 'с' : '';

  // 0. Пользователь вручную нажал «Вернуть базовый план» на сегодняшнюю сессию
  if (options.forceBaseline) {
    return {
      exerciseId: exercise.id,
      action: 'baseline',
      badge: 'Базовый план',
      deltaSummary: null,
      reason: `Базовые параметры программы: ${exercise.sets}×${exercise.defaultReps}${unitSuffix}, отдых ${exercise.restSeconds}с`,
      targetSets: exercise.sets,
      targetReps: exercise.defaultReps,
      targetLoad: exercise.defaultLoad,
      targetRestSeconds: exercise.restSeconds,
      readinessPct: 20,
      tierLevel,
      tierTotal,
    };
  }

  const historyEntries = getExerciseHistory(state.workoutHistory, exercise.id, 4);
  const fullHistory = historyEntries.filter((h) => !h.isRampUp);
  const latest = fullHistory[0] ?? historyEntries[0] ?? null;
  const prev2 = fullHistory[1] ?? null;

  const baseLoad = latest?.load || exercise.defaultLoad;
  const lastMinRep = latest
    ? latest.sets.reduce((m, s) => Math.min(m, s.reps), Number.POSITIVE_INFINITY)
    : exercise.defaultReps;
  const lastAvgRep = latest
    ? Math.round(latest.sets.reduce((sum, s) => sum + s.reps, 0) / Math.max(1, latest.sets.length))
    : exercise.defaultReps;
  const safeLastMin = Number.isFinite(lastMinRep) ? lastMinRep : exercise.defaultReps;
  const safeLastAvg = Number.isFinite(lastAvgRep) ? lastAvgRep : exercise.defaultReps;

  // 1. Активная разгрузка (−30% объёма)
  if (options.isDeload || adaptation.deloadActive) {
    const deloadSets = Math.max(2, Math.round(exercise.sets * 0.7));
    const deloadReps = Math.max(safeMinFloor, Math.round(safeLastAvg * 0.85));
    const deloadRest = clampRestSeconds(exercise.restSeconds, 15);
    return {
      exerciseId: exercise.id,
      action: 'deload',
      badge: '↓ Разгрузка',
      deltaSummary: `↓ ${formatPlanCompact(deloadSets, deloadReps, exercise.isTimed)} · разгрузка (−30%)`,
      reason: `Разгрузочная сессия: ${formatPlanCompact(deloadSets, deloadReps, exercise.isTimed)} без отказа для восстановления`,
      targetSets: deloadSets,
      targetReps: deloadReps,
      targetLoad: baseLoad,
      targetRestSeconds: deloadRest,
      readinessPct: 20,
      tierLevel,
      tierTotal,
    };
  }

  // 2. Мягкий возврат (после болезни или перерыва ≥ 6 дней)
  if (options.isRampUp || adaptation.autoSoftReturn) {
    const rampSets = getEffectiveSetCount(exercise.sets, true);
    const rampReps = Math.max(safeMinFloor, Math.round(safeLastAvg * 0.85));
    const rampRest = clampRestSeconds(exercise.restSeconds, 15);
    return {
      exerciseId: exercise.id,
      action: 'soft-return',
      badge: '↺ Возврат',
      deltaSummary: `↺ ${formatPlanCompact(rampSets, rampReps, exercise.isTimed)} · мягкий вход`,
      reason: adaptation.softReturnReason ?? 'Плавный вход: работай с запасом 2–3 повторения',
      targetSets: rampSets,
      targetReps: rampReps,
      targetLoad: baseLoad,
      targetRestSeconds: rampRest,
      readinessPct: 25,
      tierLevel,
      tierTotal,
    };
  }

  const sessionDir = options.sessionDirective;

  // 3. Первое выполнение упражнения (истории ещё нет — но учитываем директиву сессии, если она облегчённая!)
  if (!latest) {
    if (sessionDir?.mode === 'ease-up') {
      const easedSets = exercise.sets >= 4 ? exercise.sets - 1 : exercise.sets;
      const easedReps = Math.max(safeMinFloor, Math.round(exercise.defaultReps * 0.85));
      const easedRest = clampRestSeconds(exercise.restSeconds, sessionDir.restDeltaSec);
      return {
        exerciseId: exercise.id,
        action: 'reps-down',
        badge: '↓ Облегчено',
        deltaSummary: `↓ ${formatPlanCompact(easedSets, easedReps, exercise.isTimed)} · восстановительный режим`,
        reason: 'Прошлая тренировка была тяжёлой — стартуем мягче с увеличенным отдыхом',
        targetSets: easedSets,
        targetReps: easedReps,
        targetLoad: exercise.defaultLoad,
        targetRestSeconds: easedRest,
        readinessPct: 15,
        tierLevel,
        tierTotal,
      };
    }

    return {
      exerciseId: exercise.id,
      action: 'baseline',
      badge: 'Старт',
      deltaSummary: null,
      reason: `Базовая точка: выполни ${exercise.sets}×${exercise.defaultReps}${unitSuffix} и оцени тяжесть`,
      targetSets: exercise.sets,
      targetReps: exercise.defaultReps,
      targetLoad: exercise.defaultLoad,
      targetRestSeconds: exercise.restSeconds,
      readinessPct: 15,
      tierLevel,
      tierTotal,
    };
  }

  const latestMeta = getLogDetailsForExercise(state.workoutHistory, exercise.id, latest.id);
  const prev2Meta = prev2
    ? getLogDetailsForExercise(state.workoutHistory, exercise.id, prev2.id)
    : null;

  const doneSets = latest.sets.length;
  const lastRepsSummary = latest.sets.map((s) => `${s.reps}${unitSuffix}`).join('/');
  const prevCompact = formatPlanCompact(doneSets, safeLastAvg, exercise.isTimed);

  // Сравнение «цель vs факт» прошлой тренировки
  const plannedSetsPrev = latestMeta.plannedTarget?.targetSets ?? exercise.sets;
  const plannedRepsPrev = latestMeta.plannedTarget?.targetReps ?? range.min;
  const missedSets = doneSets < plannedSetsPrev;
  const missedReps = lastMinRep < plannedRepsPrev;
  const missedTarget = missedSets || missedReps;

  // Эффективная тяжесть упражнения: явная оценка упражнения + влияние общей оценки сессии
  const explicitEffort = latestMeta.effort;
  const prevSessionFeel = sessionDir?.prevSessionFeel ?? latestMeta.sessionFeel ?? 'normal';
  const effectiveEffort: EffortRating = (() => {
    if (explicitEffort === 'limit') return 'limit';
    if (explicitEffort === 'hard') return 'hard';
    if (prevSessionFeel === 'too-hard') return explicitEffort === 'easy' ? 'normal' : 'limit';
    if (prevSessionFeel === 'hard' && (!explicitEffort || explicitEffort === 'normal')) {
      return 'hard';
    }
    if (explicitEffort === 'easy') return 'easy';
    if (
      prevSessionFeel === 'easy' &&
      (!explicitEffort || explicitEffort === 'normal') &&
      !missedTarget
    ) {
      return 'easy';
    }
    return 'normal';
  })();

  const prev2Effort: EffortRating =
    prev2Meta?.effort ??
    (prev2Meta?.sessionFeel === 'too-hard'
      ? 'limit'
      : prev2Meta?.sessionFeel === 'hard'
        ? 'hard'
        : 'normal');

  // ==================== ВЕТКА А: АВТО-ПОНИЖЕНИЕ ПРИ «ПРЕДЕЛ» ====================
  if (effectiveEffort === 'limit') {
    const restUp = clampRestSeconds(exercise.restSeconds, 30);
    const dropReps = exercise.isTimed ? 10 : 2;
    const prevExId = tierInfo?.prevExerciseId ?? null;
    const prevEx = prevExId ? getExerciseById(prevExId, state.customExercises) : undefined;
    const twoLimitsInRow = prev2 !== null && prev2Effort === 'limit';

    // 2× «Предел» подряд и есть более простая ступень → предлагаем временное упрощение + снижаем сегодня
    if (twoLimitsInRow && prevEx) {
      const reducedReps = Math.max(safeMinFloor, safeLastAvg - dropReps);
      const reducedSets = doneSets >= 4 ? doneSets - 1 : doneSets;
      const prevExRange = parseRepRange(prevEx.repsLabel, prevEx.defaultReps);
      return {
        exerciseId: exercise.id,
        action: 'level-down',
        badge: '↓ Упростить',
        deltaSummary: `↓ ${formatPlanCompact(reducedSets, reducedReps, exercise.isTimed)} · было ${prevCompact} (2× предел)`,
        reason: `2 тренировки подряд на пределе (${lastRepsSummary}) — снизили цель, отдых +30с, можно временно перейти на «${prevEx.name}»`,
        targetSets: reducedSets,
        targetReps: reducedReps,
        targetLoad: baseLoad,
        targetRestSeconds: restUp,
        prevExerciseId: prevEx.id,
        prevExerciseName: prevEx.name,
        prevExerciseStartReps: prevExRange.min,
        readinessPct: 15,
        tierLevel,
        tierTotal,
      };
    }

    // Если включён дополнительный вес/темп — откатываем 1 шаг отягощения
    const easierLoad = getPreviousEasierLoadOption(exercise, baseLoad);
    if (easierLoad) {
      const safeReps = Math.max(safeMinFloor, Math.min(range.max, safeLastAvg));
      return {
        exerciseId: exercise.id,
        action: 'load-down',
        badge: buildLoadBadge(easierLoad, 'down'),
        deltaSummary: `↓ ${formatPlanCompact(doneSets, safeReps, exercise.isTimed)} (${easierLoad}) · было ${baseLoad} (предел)`,
        reason: `В прошлый раз на пределе (${lastRepsSummary}) — откатили нагрузку до «${easierLoad}» и добавили +30с отдыха`,
        targetSets: doneSets,
        targetReps: safeReps,
        targetLoad: easierLoad,
        targetRestSeconds: restUp,
        readinessPct: 25,
        tierLevel,
        tierTotal,
      };
    }

    // Если было 4+ подходов — убираем 1 подход и 1 повтор
    if (doneSets >= 4) {
      const nextSets = doneSets - 1;
      const nextReps = Math.max(safeMinFloor, safeLastAvg - (exercise.isTimed ? 5 : 1));
      return {
        exerciseId: exercise.id,
        action: 'sets-down',
        badge: '↓ −1 сет',
        deltaSummary: `↓ ${formatPlanCompact(nextSets, nextReps, exercise.isTimed)} · было ${prevCompact} (предел)`,
        reason: `Прошлый раз «Предел» (${lastRepsSummary}) — убрали 1 подход, сбавили цель и добавили +30с отдыха`,
        targetSets: nextSets,
        targetReps: nextReps,
        targetLoad: baseLoad,
        targetRestSeconds: restUp,
        readinessPct: 25,
        tierLevel,
        tierTotal,
      };
    }

    // Иначе гарантированно снижаем −2 повторения (−10с), или −1 сет если уже на минимуме повторений, +30с отдыха
    const nextReps = Math.max(safeMinFloor, safeLastAvg - dropReps);
    if (nextReps >= safeLastAvg && doneSets > 2) {
      const nextSets = doneSets - 1;
      return {
        exerciseId: exercise.id,
        action: 'sets-down',
        badge: '↓ −1 сет',
        deltaSummary: `↓ ${formatPlanCompact(nextSets, safeLastAvg, exercise.isTimed)} · было ${prevCompact} (предел)`,
        reason: `Прошлый раз «Предел» на минимуме повторов (${lastRepsSummary}) — убрали 1 подход и добавили +30с отдыха`,
        targetSets: nextSets,
        targetReps: safeLastAvg,
        targetLoad: baseLoad,
        targetRestSeconds: restUp,
        readinessPct: 25,
        tierLevel,
        tierTotal,
      };
    }
    return {
      exerciseId: exercise.id,
      action: 'reps-down',
      badge: `↓ −${Math.max(1, safeLastAvg - nextReps)} ${exercise.isTimed ? 'сек' : 'повт'}`,
      deltaSummary: `↓ ${formatPlanCompact(doneSets, nextReps, exercise.isTimed)} · было ${prevCompact} (предел)`,
      reason: `Прошлый раз «Предел» (${lastRepsSummary}) — снизили до ${nextReps}${unitSuffix} и увеличили отдых до ${restUp}с`,
      targetSets: doneSets,
      targetReps: nextReps,
      targetLoad: baseLoad,
      targetRestSeconds: restUp,
      readinessPct: 25,
      tierLevel,
      tierTotal,
    };
  }

  // ==================== ВЕТКА Б: АВТО-ПОНИЖЕНИЕ ПРИ «ТЯЖЕЛО» ====================
  if (effectiveEffort === 'hard') {
    const restUp = clampRestSeconds(exercise.restSeconds, 15);
    const twoHardsInRow = prev2 !== null && (prev2Effort === 'hard' || prev2Effort === 'limit');
    const wholeSessionHard = sessionDir?.mode === 'ease-up';
    const shouldRegress = missedTarget || twoHardsInRow || wholeSessionHard;

    if (shouldRegress) {
      if (doneSets >= 4 && (missedTarget || wholeSessionHard)) {
        const nextSets = doneSets - 1;
        const nextReps = Math.max(
          safeMinFloor,
          wholeSessionHard
            ? Math.round(safeLastAvg * 0.9)
            : safeLastAvg - (exercise.isTimed ? 5 : 1),
        );
        return {
          exerciseId: exercise.id,
          action: 'sets-down',
          badge: '↓ −1 сет',
          deltaSummary: `↓ ${formatPlanCompact(nextSets, nextReps, exercise.isTimed)} · было ${prevCompact} (тяжело)`,
          reason: twoHardsInRow
            ? `2 раза подряд «Тяжело» (${lastRepsSummary}) — снижаем до ${nextSets} подходов, отдых +15с`
            : `Прошлая сессия далась тяжело (${lastRepsSummary}) — облегчаем до ${nextSets}×${nextReps}${unitSuffix}`,
          targetSets: nextSets,
          targetReps: nextReps,
          targetLoad: baseLoad,
          targetRestSeconds: restUp,
          readinessPct: 30,
          tierLevel,
          tierTotal,
        };
      }

      const drop = exercise.isTimed
        ? 5
        : wholeSessionHard || twoHardsInRow
          ? Math.max(1, Math.min(2, Math.round(safeLastAvg * 0.15)))
          : 1;
      const nextReps = Math.max(safeMinFloor, safeLastAvg - drop);
      if (nextReps >= safeLastAvg && doneSets > 2) {
        const nextSets = doneSets - 1;
        return {
          exerciseId: exercise.id,
          action: 'sets-down',
          badge: '↓ −1 сет',
          deltaSummary: `↓ ${formatPlanCompact(nextSets, safeLastAvg, exercise.isTimed)} · было ${prevCompact} (тяжело)`,
          reason: `В прошлый раз было тяжело (${lastRepsSummary}) — убрали 1 подход и добавили +15с отдыха`,
          targetSets: nextSets,
          targetReps: safeLastAvg,
          targetLoad: baseLoad,
          targetRestSeconds: restUp,
          readinessPct: 35,
          tierLevel,
          tierTotal,
        };
      }
      const actualDrop = Math.max(1, safeLastAvg - nextReps);
      return {
        exerciseId: exercise.id,
        action: 'reps-down',
        badge: `↓ −${actualDrop} ${exercise.isTimed ? 'сек' : 'повт'}`,
        deltaSummary: `↓ ${formatPlanCompact(doneSets, nextReps, exercise.isTimed)} · было ${prevCompact} (тяжело)`,
        reason: missedTarget
          ? `В прошлый раз было тяжело и не хватило до цели (${lastRepsSummary}) — снизили на −${actualDrop}`
          : `Повторно «Тяжело» (${lastRepsSummary}) — облегчили на −${actualDrop} и добавили +15с отдыха`,
        targetSets: doneSets,
        targetReps: nextReps,
        targetLoad: baseLoad,
        targetRestSeconds: restUp,
        readinessPct: 35,
        tierLevel,
        tierTotal,
      };
    }

    // Единичное «Тяжело», но все повторения честно закрыты — закрепляем с +15с отдыха
    return {
      exerciseId: exercise.id,
      action: 'hold',
      badge: 'Закрепляем',
      deltaSummary: `= ${formatPlanCompact(doneSets, safeLastMin, exercise.isTimed)} · отдых +15с`,
      reason: `Прошлый раз «Тяжело» (${lastRepsSummary}), но цель закрыта — повторяем увереннее с отдыхом ${restUp}с`,
      targetSets: Math.max(exercise.sets, doneSets),
      targetReps: safeLastMin,
      targetLoad: baseLoad,
      targetRestSeconds: restUp,
      readinessPct: 45,
      tierLevel,
      tierTotal,
    };
  }

  // Недосып < 6ч удерживает прогрессию при не-лёгкой сессии
  if (adaptation.lowSleepRecovery && effectiveEffort !== 'easy') {
    return {
      exerciseId: exercise.id,
      action: 'hold',
      badge: 'Сон < 6ч · держим',
      deltaSummary: `= ${formatPlanCompact(doneSets, safeLastMin, exercise.isTimed)} · бережный режим`,
      reason: `Недосып за 3 дня — повторяем ${lastRepsSummary} без форсирования нагрузки`,
      targetSets: Math.max(exercise.sets, doneSets),
      targetReps: safeLastMin,
      targetLoad: baseLoad,
      targetRestSeconds: exercise.restSeconds,
      readinessPct: 45,
      tierLevel,
      tierTotal,
    };
  }

  // Если пользователь не закрыл прошлую цель даже при «Норм» — закрепляем без рывка вверх
  if (effectiveEffort === 'normal' && missedTarget) {
    return {
      exerciseId: exercise.id,
      action: 'hold',
      badge: 'Закрепляем',
      deltaSummary: `= ${formatPlanCompact(plannedSetsPrev, Math.max(safeMinFloor, safeLastMin), exercise.isTimed)} · добираем цель`,
      reason: `Прошлый раз ${lastRepsSummary} — закрепляем план перед следующим шагом вверх`,
      targetSets: plannedSetsPrev,
      targetReps: Math.max(safeMinFloor, safeLastMin),
      targetLoad: baseLoad,
      targetRestSeconds: exercise.restSeconds,
      readinessPct: 45,
      tierLevel,
      tierTotal,
    };
  }

  // ==================== ВЕТКА В: АВТО-ПОВЫШЕНИЕ («ЛЕГКО» ИЛИ ЧИСТОЕ «НОРМ») ====================
  const isEasy = effectiveEffort === 'easy';
  const restAdapted =
    sessionDir?.mode === 'push-up'
      ? clampRestSeconds(exercise.restSeconds, -15)
      : exercise.restSeconds;
  const feelLabel = isEasy ? ' (легко)' : '';

  const allHitCap = latest.sets.every((s) => s.reps >= range.max);
  const allHitMin = latest.sets.every((s) => s.reps >= range.min);
  const repProgressFraction = Math.max(
    0,
    Math.min(1, (safeLastMin - range.min) / Math.max(1, range.max - range.min)),
  );

  // Если только что в прошлой сессии вырос вес/сеты и было «Норм» — 1 сессия закрепления
  const justIncreasedLoadOrSets =
    prev2 !== null &&
    !isEasy &&
    (latest.load !== prev2.load || latest.sets.length > prev2.sets.length) &&
    !allHitCap;
  if (justIncreasedLoadOrSets) {
    return {
      exerciseId: exercise.id,
      action: 'hold',
      badge: 'Закрепляем',
      deltaSummary: `= ${formatPlanCompact(doneSets, safeLastMin, exercise.isTimed)} · новая ступень`,
      reason: `Только что подняли нагрузку (${baseLoad}) — закрепляем технику на ${doneSets}×${safeLastMin}${unitSuffix}`,
      targetSets: doneSets,
      targetReps: safeLastMin,
      targetLoad: baseLoad,
      targetRestSeconds: restAdapted,
      readinessPct: 50,
      tierLevel,
      tierTotal,
    };
  }

  // СТУПЕНЬ 1: ПОВТОРЕНИЯ (Double Progression)
  if (!allHitCap) {
    const heavyMove = isHeavyCompoundOrUnilateral(exercise);
    const step = exercise.isTimed ? (isEasy ? 10 : 5) : isEasy ? (heavyMove ? 1 : 2) : 1;
    const nextReps = allHitMin || isEasy ? Math.min(range.max, safeLastMin + step) : range.min;
    const delta = Math.max(1, nextReps - safeLastMin);
    const unitLabel = exercise.isTimed ? 'сек' : 'повт';
    const nextSets = Math.max(exercise.sets, doneSets);

    return {
      exerciseId: exercise.id,
      action: 'reps-up',
      badge: `↑ +${delta} ${unitLabel}`,
      deltaSummary: `↑ ${formatPlanCompact(nextSets, nextReps, exercise.isTimed)} · было ${prevCompact}${feelLabel}`,
      reason: isEasy
        ? `Прошлый раз было легко (${lastRepsSummary}) — уверенно поднимаем до ${nextReps}${unitSuffix}`
        : `Прошлый раз ${lastRepsSummary} чисто — добавляем до ${nextReps} ${unitLabel} в подходе`,
      targetSets: nextSets,
      targetReps: nextReps,
      targetLoad: baseLoad,
      targetRestSeconds: restAdapted,
      readinessPct: Math.round(35 + repProgressFraction * 48),
      tierLevel,
      tierTotal,
    };
  }

  // Потолок повторений закрыт! Выбираем Ступень 2 → 3 → 4
  const nextLoad = getNextHarderLoadOption(exercise, baseLoad);
  const nextExId = tierInfo?.nextExerciseId ?? null;
  const nextEx = nextExId ? getExerciseById(nextExId, state.customExercises) : undefined;
  const maxSetsForExercise = Math.min(4, exercise.sets + 1);
  const weeklySets = options.weeklyMuscleSets ?? 0;
  const weeklyMax = options.weeklyTargetMax ?? 16;

  // СТУПЕНЬ 2: РАБОЧИЙ ОБЪЁМ (+1 СЕТ для 2–3-сетовых упражнений, если ещё не на макс. весе)
  if (doneSets < maxSetsForExercise && weeklySets < weeklyMax && nextLoad) {
    const nextSets = doneSets + 1;
    const resetReps = Math.max(range.min, range.max - (exercise.isTimed ? 5 : 2));
    return {
      exerciseId: exercise.id,
      action: 'sets-up',
      badge: '↑ +1 сет',
      deltaSummary: `↑ ${formatPlanCompact(nextSets, resetReps, exercise.isTimed)} · было ${prevCompact}${feelLabel}`,
      reason: `Потолок ${range.max}${unitSuffix} закрыт (${lastRepsSummary}) — добавляем ${nextSets}-й рабочий подход`,
      targetSets: nextSets,
      targetReps: resetReps,
      targetLoad: baseLoad,
      targetRestSeconds: restAdapted,
      readinessPct: 86,
      tierLevel,
      tierTotal,
    };
  }

  // СТУПЕНЬ 3: ВЕС / ТЕМП / ПАУЗА / РЮКЗАК
  if (nextLoad) {
    return {
      exerciseId: exercise.id,
      action: 'load-up',
      badge: buildLoadBadge(nextLoad, 'up'),
      deltaSummary: `↑ ${nextLoad} (${exercise.sets}×${range.min}${unitSuffix}) · было ${baseLoad}${feelLabel}`,
      reason: `Потолок ${range.max}${unitSuffix} закрыт (${lastRepsSummary}) — переходим на «${nextLoad}» с ${range.min}${unitSuffix}`,
      targetSets: exercise.sets,
      targetReps: range.min,
      targetLoad: nextLoad,
      targetRestSeconds: exercise.restSeconds,
      readinessPct: 92,
      tierLevel,
      tierTotal,
    };
  }

  // Если нет loadOptions выше — добираем 4-й подход перед сменой вариации (если не было «Легко»)
  if (doneSets < maxSetsForExercise && weeklySets < weeklyMax && !isEasy) {
    const nextSets = doneSets + 1;
    const resetReps = Math.max(range.min, range.max - (exercise.isTimed ? 5 : 2));
    return {
      exerciseId: exercise.id,
      action: 'sets-up',
      badge: '↑ +1 сет',
      deltaSummary: `↑ ${formatPlanCompact(nextSets, resetReps, exercise.isTimed)} · было ${prevCompact}`,
      reason: `Потолок ${range.max}${unitSuffix} закрыт — наращиваем объём до ${nextSets} подходов перед переходом выше`,
      targetSets: nextSets,
      targetReps: resetReps,
      targetLoad: baseLoad,
      targetRestSeconds: restAdapted,
      readinessPct: 90,
      tierLevel,
      tierTotal,
    };
  }

  // СТУПЕНЬ 4: НОВЫЙ УРОВЕНЬ УПРАЖНЕНИЯ
  if (nextEx) {
    const prev2HitCap = Boolean(prev2?.sets.every((s) => s.reps >= range.max));
    const readyNow = isEasy || prev2HitCap || doneSets >= maxSetsForExercise;
    const nextRange = parseRepRange(nextEx.repsLabel, nextEx.defaultReps);

    if (readyNow) {
      return {
        exerciseId: exercise.id,
        action: 'level-up',
        badge: '★ Новый уровень',
        deltaSummary: `★ Готов к «${nextEx.name}» · было ${prevCompact}${feelLabel}`,
        reason: `Упражнение освоено на максимуме — готов к «${nextEx.name}» (${nextEx.sets}×${nextRange.min})`,
        targetSets: doneSets,
        targetReps: range.max,
        targetLoad: baseLoad,
        targetRestSeconds: restAdapted,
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
      deltaSummary: `= ${formatPlanCompact(doneSets, range.max, exercise.isTimed)} · ещё 1 раз до апгрейда`,
      reason: `Закрой потолок ${range.max}${unitSuffix} ещё раз — и откроется «${nextEx.name}»`,
      targetSets: doneSets,
      targetReps: range.max,
      targetLoad: baseLoad,
      targetRestSeconds: restAdapted,
      nextExerciseId: nextEx.id,
      nextExerciseName: nextEx.name,
      nextExerciseStartReps: nextRange.min,
      readinessPct: 94,
      tierLevel,
      tierTotal,
    };
  }

  // Верхняя вариация в цепочке уже освоена — растём дальше сверх диапазона
  const extraStep = exercise.isTimed ? 5 : isEasy ? 2 : 1;
  const nextTopReps = safeLastMin + extraStep;
  return {
    exerciseId: exercise.id,
    action: 'reps-up',
    badge: `↑ +${extraStep} ${exercise.isTimed ? 'сек' : 'повт'}`,
    deltaSummary: `↑ ${formatPlanCompact(doneSets, nextTopReps, exercise.isTimed)} · было ${prevCompact}${feelLabel}`,
    reason: `Максимальная вариация в цепочке — улучшаем личный рекорд (${nextTopReps}${unitSuffix})`,
    targetSets: doneSets,
    targetReps: nextTopReps,
    targetLoad: baseLoad,
    targetRestSeconds: restAdapted,
    readinessPct: 96,
    tierLevel,
    tierTotal,
  };
}

/**
 * Превью «Что изменится в следующий раз» для экрана итогов после тренировки:
 * прогоняет обновлённый лог через движок и показывает 2–4 главных реальных сдвига вверх/вниз.
 */
export function computeNextSessionPreview(
  log: CompletedWorkoutLog,
  state: AppState,
): NextSessionPreview {
  const directive = computeWorkoutSessionDirective(log.workoutId, state, {
    customWorkoutId: log.customWorkoutId,
  });
  const adaptation = computeAdaptationStatus(state);
  const weeklyVol = computeWeeklyMuscleVolume(state.workoutHistory, state.customExercises, 7);
  const weeklyMap = new Map(weeklyVol.map((r) => [r.group, r]));

  const exIds = log.exerciseIds ?? Object.keys(log.exercises);
  const items: NextSessionPreviewItem[] = [];

  for (const exId of exIds) {
    const ex = getExerciseById(exId, state.customExercises);
    if (!ex) continue;
    const completed = (log.exercises[exId] ?? []).filter((s) => s.completed);
    if (completed.length === 0) continue;

    const vol = weeklyMap.get(ex.muscleGroup);
    const advice = computeExerciseProgression(ex, state, {
      sessionDirective: directive,
      weeklyMuscleSets: vol?.sets ?? 0,
      weeklyTargetMax: vol?.targetMax ?? 14,
      adaptation,
    });

    const isDown =
      advice.action === 'reps-down' ||
      advice.action === 'sets-down' ||
      advice.action === 'load-down' ||
      advice.action === 'level-down' ||
      advice.action === 'deload';
    const isUp =
      advice.action === 'reps-up' ||
      advice.action === 'sets-up' ||
      advice.action === 'load-up' ||
      advice.action === 'level-up';

    const changeText =
      advice.deltaSummary ??
      `${formatPlanCompact(advice.targetSets, advice.targetReps, ex.isTimed)}`;

    items.push({
      exerciseId: ex.id,
      exerciseName: ex.name,
      direction: isDown ? 'down' : isUp ? 'up' : 'hold',
      badge: advice.badge,
      changeText,
    });
  }

  // Сортируем: сначала явные изменения (down/up), потом hold
  items.sort((a, b) => {
    const rank = (d: NextSessionPreviewItem['direction']) => (d === 'hold' ? 1 : 0);
    return rank(a.direction) - rank(b.direction);
  });

  const downCount = items.filter((i) => i.direction === 'down').length;
  const upCount = items.filter((i) => i.direction === 'up').length;

  let headline = 'Следующая тренировка — по плану';
  let tone: NextSessionPreview['tone'] = 'neutral';
  if (directive.mode === 'ease-up' || (downCount > 0 && downCount >= upCount)) {
    headline = 'В следующий раз нагрузка станет мягче';
    tone = 'down';
  } else if (directive.mode === 'push-up' || upCount > 0) {
    headline =
      directive.mode === 'push-up'
        ? 'В следующий раз заметно поднимем нагрузку'
        : 'В следующий раз плавный шаг вверх';
    tone = 'up';
  }

  return {
    headline,
    tone,
    items: items.slice(0, 4),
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
