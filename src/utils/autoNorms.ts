import type {
  AppState,
  AthleticBackground,
  ExperienceLevel,
  FitnessGoal,
  UserProfile,
  WeightEntry,
} from '../types/app';
import { analyzeAthleticBackground } from './athleticBackgroundEngine';

export const FITNESS_GOAL_META: Record<
  FitnessGoal,
  {
    label: string;
    shortLabel: string;
    goalTitle: string;
    weeklyRateLabel: string;
    repRangeLabel: string;
    repMin: number;
    repMax: number;
  }
> = {
  bulk: {
    label: 'Набор массы',
    shortLabel: 'Масса',
    goalTitle: 'Набор мышечной массы',
    weeklyRateLabel: '+0,25–0,4 кг/нед',
    repRangeLabel: '8–15',
    repMin: 8,
    repMax: 15,
  },
  recomp: {
    label: 'Рекомпозиция',
    shortLabel: 'Рекомп.',
    goalTitle: 'Сухие мышцы и рекомпозиция',
    weeklyRateLabel: '±0,1 кг/нед',
    repRangeLabel: '8–14',
    repMin: 8,
    repMax: 14,
  },
  strength: {
    label: 'Сила',
    shortLabel: 'Сила',
    goalTitle: 'Рост силы и рабочих весов',
    weeklyRateLabel: '+0,1–0,2 кг/нед',
    repRangeLabel: '6–10',
    repMin: 6,
    repMax: 10,
  },
  cut: {
    label: 'Рельеф / сушка',
    shortLabel: 'Рельеф',
    goalTitle: 'Снижение жира и рельеф',
    weeklyRateLabel: '−0,3–0,5 кг/нед',
    repRangeLabel: '10–15',
    repMin: 10,
    repMax: 15,
  },
  tone: {
    label: 'Тонус и поддержание',
    shortLabel: 'Тонус',
    goalTitle: 'Крепкое подтянутое тело',
    weeklyRateLabel: 'Стабильный вес',
    repRangeLabel: '10–16',
    repMin: 10,
    repMax: 16,
  },
};

export const FITNESS_GOAL_ORDER: FitnessGoal[] = ['bulk', 'recomp', 'strength', 'cut', 'tone'];

export const EXPERIENCE_LEVEL_LABELS: Record<ExperienceLevel, string> = {
  beginner: 'Новичок',
  intermediate: 'Средний',
  advanced: 'Продвинутый',
};

export interface AutoWaterNorm {
  baseLiters: number;
  effectiveLiters: number;
  effectiveMl: number;
  isWorkoutDay: boolean;
  bonusMl: number;
  reasonShort: string;
}

export interface AutoNormsResult {
  weightKg: number;
  waterBaseLiters: number;
  waterWorkoutLiters: number;
  creatineGrams: 3 | 4 | 5;
  kcalMin: number;
  kcalMax: number;
  proteinMin: number;
  proteinMax: number;
  fatMin: number;
  fatMax: number;
  carbsMin: number;
  carbsMax: number;
  targetWeightMin: number;
  targetWeightMax: number;
}

/** Возвращает актуальный вес пользователя из последнего замера веса (или startWeightKg) */
export function getLatestWeightKg(weightEntries: WeightEntry[], fallbackStartKg: number): number {
  if (!weightEntries || weightEntries.length === 0) return fallbackStartKg;
  const sorted = [...weightEntries].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const latest = sorted[sorted.length - 1]?.kg;
  return typeof latest === 'number' && Number.isFinite(latest) && latest >= 30 && latest <= 180
    ? latest
    : fallbackStartKg;
}

/**
 * Авто-норма креатина по весу (~0,05–0,06 г/кг с практическим округлением):
 * — до 55 кг → 3 г;
 * — 56–70 кг → 4 г;
 * — 71+ кг → 5 г.
 */
export function computeAutoCreatineGrams(weightKg: number): 3 | 4 | 5 {
  if (weightKg <= 55.4) return 3;
  if (weightKg <= 70.4) return 4;
  return 5;
}

/**
 * Авто-норма воды по весу и типу дня:
 * базовая 35 мл × вес (безопасный коридор 1,8–4,0 л) + бонус +400–500 мл в день тренировки.
 */
export function computeAutoWaterNorm(
  weightKg: number,
  isWorkoutDay: boolean,
  extraSportWaterMl = 0,
): AutoWaterNorm {
  const safeWeight = Math.max(35, Math.min(160, weightKg));
  const rawBaseLiters = (safeWeight * 35) / 1000;
  const baseLiters = Math.round(Math.max(1.8, Math.min(3.6, rawBaseLiters)) * 10) / 10;
  const workoutBonus = isWorkoutDay ? (safeWeight >= 72 ? 500 : 400) : 0;
  const sportBonus = Math.max(0, Math.min(500, Math.round(extraSportWaterMl)));
  const bonusMl = workoutBonus + sportBonus;
  const effectiveLiters =
    Math.round(Math.max(1.8, Math.min(4.2, baseLiters + bonusMl / 1000)) * 10) / 10;
  const effectiveMl = Math.round(effectiveLiters * 1000);

  const fmt = (n: number) => n.toFixed(1).replace('.', ',');
  const reasonShort =
    isWorkoutDay && sportBonus > 0
      ? `Авто · ${fmt(effectiveLiters)} л (тренировка + спорт)`
      : isWorkoutDay
        ? `Авто · ${fmt(effectiveLiters)} л (день тренировки)`
        : sportBonus > 0
          ? `Авто · ${fmt(effectiveLiters)} л (по весу + спорт)`
          : `Авто · ${fmt(effectiveLiters)} л (по весу ${fmt(safeWeight)} кг)`;

  return {
    baseLiters,
    effectiveLiters,
    effectiveMl,
    isWorkoutDay,
    bonusMl,
    reasonShort,
  };
}

/**
 * Единый научный расчёт суточных норм КБЖУ, воды и креатина
 * на основе веса, роста, возраста, цели, числа тренировок и активного спорта
 * (Миффлин–Сан Жеор с поправкой на возраст и физическую активность).
 */
export function computeAutoNorms(input: {
  weightKg: number;
  heightCm: number;
  age: number;
  goal: FitnessGoal;
  workoutsPerWeek: number;
  athleticBackground?: AthleticBackground;
}): AutoNormsResult {
  const w = Math.max(35, Math.min(160, input.weightKg));
  const h = Math.max(130, Math.min(220, input.heightCm));
  const age = Math.max(13, Math.min(90, Math.round(input.age)));
  const days = Math.max(2, Math.min(6, Math.round(input.workoutsPerWeek)));
  const bg = analyzeAthleticBackground({ athleticBackground: input.athleticBackground });

  // Формула Миффлина–Сан Жеора (базовый обмен)
  const bmr = 10 * w + 6.25 * h - 5 * age + 5;
  // Коэффициент активности по числу тренировок в неделю + небольшая поправка на рост у подростков (< 19 лет)
  const activityByDays: Record<number, number> = {
    2: 1.38,
    3: 1.46,
    4: 1.54,
    5: 1.62,
    6: 1.7,
  };
  const teenGrowthBonus = age < 19 ? 1.04 : 1.0;
  const tdee = bmr * (activityByDays[days] ?? 1.52) * teenGrowthBonus + bg.activeSportBonusKcal;

  let goalMultiplier = 1.0;
  let proteinPerKgMin = 1.65;
  let proteinPerKgMax = 1.9;
  let fatPerKgMin = 0.85;
  let fatPerKgMax = 1.05;
  let targetWeightMin = w;
  let targetWeightMax = w;

  switch (input.goal) {
    case 'bulk':
      goalMultiplier = 1.11;
      proteinPerKgMin = 1.65;
      proteinPerKgMax = 1.95;
      fatPerKgMin = 0.9;
      fatPerKgMax = 1.1;
      targetWeightMin = Math.round((w + 3.5) * 2) / 2;
      targetWeightMax = Math.round((w + 5.5) * 2) / 2;
      break;
    case 'strength':
      goalMultiplier = 1.06;
      proteinPerKgMin = 1.7;
      proteinPerKgMax = 2.0;
      fatPerKgMin = 0.9;
      fatPerKgMax = 1.1;
      targetWeightMin = Math.round((w + 1.5) * 2) / 2;
      targetWeightMax = Math.round((w + 3.5) * 2) / 2;
      break;
    case 'recomp':
      goalMultiplier = 1.0;
      proteinPerKgMin = 1.8;
      proteinPerKgMax = 2.05;
      fatPerKgMin = 0.85;
      fatPerKgMax = 1.0;
      targetWeightMin = Math.round((w - 0.5) * 2) / 2;
      targetWeightMax = Math.round((w + 1.5) * 2) / 2;
      break;
    case 'cut':
      // Подросткам (< 18) ограничиваем дефицит мягко (−8%), чтобы не мешать росту
      goalMultiplier = age < 18 ? 0.92 : 0.86;
      proteinPerKgMin = 1.85;
      proteinPerKgMax = 2.1;
      fatPerKgMin = 0.8;
      fatPerKgMax = 0.95;
      targetWeightMin = Math.max(42, Math.round((w - 5.0) * 2) / 2);
      targetWeightMax = Math.max(44, Math.round((w - 2.5) * 2) / 2);
      break;
    case 'tone':
      goalMultiplier = 1.02;
      proteinPerKgMin = 1.6;
      proteinPerKgMax = 1.85;
      fatPerKgMin = 0.85;
      fatPerKgMax = 1.05;
      targetWeightMin = Math.round((w - 1.0) * 2) / 2;
      targetWeightMax = Math.round((w + 1.5) * 2) / 2;
      break;
  }

  const centerKcal = Math.max(1500, Math.min(4400, Math.round((tdee * goalMultiplier) / 50) * 50));
  const kcalMin = Math.max(1450, centerKcal - 75);
  const kcalMax = centerKcal + 75;

  const proteinMin = Math.max(65, Math.round((w * proteinPerKgMin) / 5) * 5);
  const proteinMax = Math.max(proteinMin + 10, Math.round((w * proteinPerKgMax) / 5) * 5);

  const fatMin = Math.max(45, Math.round((w * fatPerKgMin) / 5) * 5);
  const fatMax = Math.max(fatMin + 10, Math.round((w * fatPerKgMax) / 5) * 5);

  const carbsFromMin = Math.max(
    100,
    Math.round((kcalMin - proteinMin * 4 - fatMax * 9) / 4 / 5) * 5,
  );
  const carbsFromMax = Math.max(
    carbsFromMin + 25,
    Math.round((kcalMax - proteinMax * 4 - fatMin * 9) / 4 / 5) * 5,
  );

  const waterBase = computeAutoWaterNorm(w, false, bg.activeSportBonusWaterMl);
  const waterWorkout = computeAutoWaterNorm(w, true, bg.activeSportBonusWaterMl);

  return {
    weightKg: w,
    waterBaseLiters: waterBase.effectiveLiters,
    waterWorkoutLiters: waterWorkout.effectiveLiters,
    creatineGrams: computeAutoCreatineGrams(w),
    kcalMin,
    kcalMax,
    proteinMin,
    proteinMax,
    fatMin,
    fatMax,
    carbsMin: carbsFromMin,
    carbsMax: carbsFromMax,
    targetWeightMin,
    targetWeightMax,
  };
}

/** Применяет авто-расчёт норм к UserProfile, сохраняя пользовательское название цели при желании */
export function applyAutoNormsToProfile(
  profile: UserProfile,
  currentWeightKg: number,
  options: { updateTargetWeights?: boolean; updateGoalLabels?: boolean } = {},
): UserProfile {
  const norms = computeAutoNorms({
    weightKg: currentWeightKg,
    heightCm: profile.heightCm,
    age: profile.age,
    goal: profile.goal,
    workoutsPerWeek: profile.workoutsPerWeek,
    athleticBackground: profile.athleticBackground,
  });
  const goalMeta = FITNESS_GOAL_META[profile.goal];
  return {
    ...profile,
    goalTitle: options.updateGoalLabels ? goalMeta.goalTitle : profile.goalTitle,
    weeklyRateLabel: options.updateGoalLabels ? goalMeta.weeklyRateLabel : profile.weeklyRateLabel,
    targetWeightMin: options.updateTargetWeights ? norms.targetWeightMin : profile.targetWeightMin,
    targetWeightMax: options.updateTargetWeights ? norms.targetWeightMax : profile.targetWeightMax,
    kcalMin: norms.kcalMin,
    kcalMax: norms.kcalMax,
    proteinMin: norms.proteinMin,
    proteinMax: norms.proteinMax,
    fatMin: norms.fatMin,
    fatMax: norms.fatMax,
    carbsMin: norms.carbsMin,
    carbsMax: norms.carbsMax,
    waterLiters: norms.waterBaseLiters,
    creatineGrams: norms.creatineGrams,
  };
}

/** Быстрый хелпер получения авто-нормы воды на текущий день с учётом расписания и завершённых тренировок */
export function getTodayAutoWaterNorm(state: AppState, isWorkoutDayToday: boolean): AutoWaterNorm {
  const currentWeight = getLatestWeightKg(state.weightEntries, state.profile.startWeightKg);
  const bg = analyzeAthleticBackground(state.profile);
  return computeAutoWaterNorm(currentWeight, isWorkoutDayToday, bg.activeSportBonusWaterMl);
}
