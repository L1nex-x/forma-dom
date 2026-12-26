import { DEFAULT_DISLIKED_FOODS } from '../data/nutrition';
import { ALL_SUPPLEMENT_COLORS, createDefaultSupplements } from '../data/supplements';
import type {
  AccentId,
  ActiveWorkoutSession,
  AppearancePreferences,
  AppState,
  AthleticBackground,
  BodyFactorId,
  BodyMeasurementEntry,
  CafeteriaLogEntry,
  CalorieCoachAdjustment,
  ColorMode,
  CompletedWorkoutLog,
  CustomWorkoutTemplate,
  DailyLog,
  DensityMode,
  DishClarificationRecord,
  DishIngredientBreakdownItem,
  EffortRating,
  EquipmentCategory,
  EquipmentItem,
  Exercise,
  ExperienceLevel,
  FitnessGoal,
  FontSizeMode,
  FreeFoodEntry,
  GeneratedProgram,
  GeneratedProgramDay,
  LevelUpRecord,
  MealCombo,
  MealComboItem,
  MealPlanId,
  MotionIntensity,
  PlannedExerciseTarget,
  RestTimerPreset,
  RestTimerSettings,
  SavedFoodTemplate,
  SessionEffortRating,
  SickModeState,
  SleepInputMethod,
  SleepLog,
  SportExperienceEntry,
  SportKind,
  SportStatus,
  SupplementColor,
  SupplementItem,
  SupplementTiming,
  ThemeId,
  TipPreferences,
  UserProfile,
  WorkoutId,
} from '../types/app';
import {
  BODY_FACTOR_ORDER,
  createEmptyAthleticBackground,
  SPORT_KIND_ORDER,
  SPORT_STATUS_ORDER,
} from '../utils/athleticBackgroundEngine';
import {
  applyAutoNormsToProfile,
  computeAutoCreatineGrams,
  computeAutoWaterNorm,
  getLatestWeightKg,
} from '../utils/autoNorms';
import { normalizeHex } from '../utils/colorMath';
import {
  getDefaultMealPlanForDate,
  isActiveSessionFromToday,
  parseDateKey,
  toDateKey,
} from '../utils/dates';
import { buildNapOnlySleepLog, buildSleepLog, normalizeSleepNaps } from '../utils/sleep';

export const CURRENT_SCHEMA_VERSION = 18;
const STORAGE_KEY = 'forma_pwa_state_v1';

const VALID_THEMES: ThemeId[] = [
  'graphite',
  'amoled',
  'light',
  'paper',
  'ocean',
  'matcha',
  'twilight',
  'sakura',
];
const VALID_ACCENTS: AccentId[] = [
  'ochre',
  'rose',
  'coral',
  'mint',
  'cobalt',
  'teal',
  'lavender',
  'lime',
  'terracotta',
  'sky',
  'amber',
  'steel',
];
const VALID_COLOR_MODES: ColorMode[] = ['vivid', 'uniform'];
const VALID_MOTION_INTENSITIES: MotionIntensity[] = ['max', 'moderate', 'calm'];
const VALID_DENSITIES: DensityMode[] = ['standard', 'compact'];
const VALID_FONT_SIZES: FontSizeMode[] = ['normal', 'large'];
const VALID_MEAL_PLANS: MealPlanId[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function normalizeMealPlanId(raw: unknown, dateKey: string): MealPlanId {
  if (typeof raw === 'string' && VALID_MEAL_PLANS.includes(raw as MealPlanId)) {
    return raw as MealPlanId;
  }
  // Безопасная миграция старых ключей v1–v14 ('classic' | 'lavash' | 'homestyle' | 'weekend') в чистые дни недели
  if (raw === 'classic') return 'mon';
  if (raw === 'lavash') return 'tue';
  if (raw === 'homestyle') return 'wed';
  if (raw === 'weekend') return 'sat';
  try {
    return getDefaultMealPlanForDate(parseDateKey(dateKey));
  } catch {
    return getDefaultMealPlanForDate();
  }
}

function normalizeAthleticBackground(raw: unknown): AthleticBackground {
  if (!raw || typeof raw !== 'object') return createEmptyAthleticBackground();
  const obj = raw as Partial<AthleticBackground>;
  const sportHistory: SportExperienceEntry[] = [];
  if (Array.isArray(obj.sportHistory)) {
    for (const item of obj.sportHistory) {
      if (!item || typeof item !== 'object') continue;
      const e = item as Partial<SportExperienceEntry>;
      const sport: SportKind = e.sport && SPORT_KIND_ORDER.includes(e.sport) ? e.sport : 'custom';
      const status: SportStatus =
        e.status && SPORT_STATUS_ORDER.includes(e.status) ? e.status : 'medium_break';
      const durationMonths =
        typeof e.durationMonths === 'number' && Number.isFinite(e.durationMonths)
          ? Math.max(1, Math.min(360, Math.round(e.durationMonths)))
          : 12;
      sportHistory.push({
        id:
          typeof e.id === 'string' && e.id.trim()
            ? e.id.trim()
            : `sp-${sport}-${sportHistory.length + 1}`,
        sport,
        customName:
          typeof e.customName === 'string' && e.customName.trim()
            ? e.customName.trim().slice(0, 40)
            : undefined,
        durationMonths,
        status,
      });
    }
  }
  const bodyFactors: BodyFactorId[] = Array.isArray(obj.bodyFactors)
    ? Array.from(
        new Set(
          obj.bodyFactors.filter((f): f is BodyFactorId =>
            BODY_FACTOR_ORDER.includes(f as BodyFactorId),
          ),
        ),
      )
    : [];
  const experienceNote =
    typeof obj.experienceNote === 'string' ? obj.experienceNote.trim().slice(0, 320) : '';

  return {
    sportHistory: sportHistory.slice(0, 8),
    bodyFactors,
    experienceNote,
  };
}
const VALID_WORKOUT_IDS: WorkoutId[] = ['upper1', 'lower1', 'upper2', 'lower2', 'bonus', 'planB'];
const VALID_FITNESS_GOALS: FitnessGoal[] = ['bulk', 'recomp', 'strength', 'cut', 'tone'];
const VALID_EXPERIENCE_LEVELS: ExperienceLevel[] = ['beginner', 'intermediate', 'advanced'];
const VALID_EQUIPMENT_CATEGORIES: EquipmentCategory[] = [
  'dumbbell',
  'barbell',
  'kettlebell',
  'pullup_bar',
  'dip_bars',
  'bands',
  'bench',
  'backpack',
  'bodyweight',
  'other',
];

export function createDefaultEquipmentInventory(): EquipmentItem[] {
  return [
    {
      id: 'eq-bodyweight',
      name: 'Свой вес (пол)',
      category: 'bodyweight',
      quantity: 1,
      notes: 'Отжимания, планка, выпады и приседания',
    },
    {
      id: 'eq-mini-barbell',
      name: 'Мини-штанга разборная',
      category: 'barbell',
      weightKg: 14,
      isAdjustable: true,
      minWeightKg: 6,
      maxWeightKg: 14,
      quantity: 1,
      notes: 'Тяга в наклоне, жимы, румынская тяга, бицепс',
    },
    {
      id: 'eq-dumbbell-6',
      name: 'Гантель 6 кг',
      category: 'dumbbell',
      weightKg: 6,
      quantity: 1,
      notes: 'Тяга одной рукой, плечи, выпады, трицепс',
    },
    {
      id: 'eq-couch-bench',
      name: 'Диван / устойчивый стул',
      category: 'bench',
      quantity: 1,
      notes: 'Болгарские выпады, отжимания под углом, обратные отжимания',
    },
    {
      id: 'eq-backpack',
      name: 'Рюкзак с утяжелением',
      category: 'backpack',
      weightKg: 6,
      isAdjustable: true,
      minWeightKg: 2,
      maxWeightKg: 10,
      quantity: 1,
      notes: 'Добавочный вес на отжимания и приседания',
    },
  ];
}

export function createDefaultAppearance(): AppearancePreferences {
  return {
    theme: 'graphite',
    accent: 'ochre',
    customAccentHex: null,
    colorMode: 'vivid',
    motionIntensity: 'max',
    calmMotion: false,
    density: 'standard',
    fontSize: 'normal',
  };
}

export function createDefaultTips(): TipPreferences {
  return {
    showSleepHint: true,
    showProgressionHints: true,
    showEyeSafetyHint: true,
  };
}

export function createDefaultProfile(startDateKey: string = toDateKey()): UserProfile {
  const base: UserProfile = {
    age: 16,
    heightCm: 174.5,
    startWeightKg: 58.5,
    startDateKey,
    goal: 'bulk',
    experienceLevel: 'beginner',
    workoutsPerWeek: 4,
    goalTitle: 'Крепкое подтянутое тело',
    targetWeightMin: 62,
    targetWeightMax: 64,
    weeklyRateLabel: '+0,25–0,4 кг/нед',
    kcalMin: 2700,
    kcalMax: 2850,
    proteinMin: 100,
    proteinMax: 115,
    fatMin: 55,
    fatMax: 65,
    carbsMin: 370,
    carbsMax: 415,
    waterLiters: computeAutoWaterNorm(58.5, false).baseLiters,
    creatineGrams: computeAutoCreatineGrams(58.5),
    athleticBackground: createEmptyAthleticBackground(),
  };
  return applyAutoNormsToProfile(base, 58.5);
}

export function createDefaultSickMode(): SickModeState {
  return {
    active: false,
    startedDateKey: null,
    pausedWeekKeys: [],
    sickDateKeys: [],
    rampUpRemaining: 0,
  };
}

export function createEmptyDailyLog(date: Date = new Date()): DailyLog {
  return {
    creatineDone: false,
    supplementsDone: {},
    waterMl: 0,
    sleepChecked: false,
    sleep: null,
    selectedMealPlanId: getDefaultMealPlanForDate(date),
    mealsDone: {},
    planBActive: false,
    cafeteriaEntries: [],
    freeFoodEntries: [],
    note: '',
    sickDay: false,
  };
}

export function createDefaultRestTimerSettings(): RestTimerSettings {
  return {
    autoStart: true,
    defaultSeconds: 90,
    overrideExerciseRest: false,
  };
}

export function createInitialState(): AppState {
  const todayKey = toDateKey();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    version: CURRENT_SCHEMA_VERSION,
    progressionStage: 1,
    soundEnabled: true,
    vibrationEnabled: true,
    keepScreenAwake: true,
    appearance: createDefaultAppearance(),
    tips: createDefaultTips(),
    profile: createDefaultProfile(todayKey),
    sickMode: createDefaultSickMode(),
    dislikedFoods: [...DEFAULT_DISLIKED_FOODS],
    workoutOverrides: {},
    customExercises: [],
    customWorkouts: [],
    favoriteRecipeIds: [],
    favoriteFoods: [],
    mealCombos: [],
    equipmentInventory: createDefaultEquipmentInventory(),
    generatedProgram: null,
    lastViewedWeeklyReviewKey: null,
    restTimerSettings: createDefaultRestTimerSettings(),
    supplements: createDefaultSupplements(computeAutoCreatineGrams(58.5)),
    levelUpHistory: [],
    deloadActive: false,
    deloadDismissedDateKey: null,
    calorieCoachDismissedDateKey: null,
    calorieCoachHistory: [],
    dailyLogs: {
      [todayKey]: createEmptyDailyLog(),
    },
    activeSession: null,
    workoutHistory: [],
    shoppingItems: [],
    weightEntries: [
      {
        id: 'start-weight',
        dateKey: todayKey,
        kg: 58.5,
        note: 'Стартовый вес',
      },
    ],
    bodyMeasurements: [],
  };
}

const VALID_SUPPLEMENT_TIMINGS: SupplementTiming[] = [
  'morning',
  'day',
  'post_workout',
  'evening',
  'any',
];
const VALID_SUPPLEMENT_COLORS: SupplementColor[] = ALL_SUPPLEMENT_COLORS;

function normalizeSleepLog(raw: unknown): SleepLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SleepLog>;
  const naps = normalizeSleepNaps(obj.naps);
  const hasBedWake =
    typeof obj.bedTime === 'string' &&
    typeof obj.wakeTime === 'string' &&
    Boolean(obj.bedTime.trim()) &&
    Boolean(obj.wakeTime.trim());

  if (!hasBedWake) {
    return naps.length > 0 ? buildNapOnlySleepLog(naps, obj.targetMinutes) : null;
  }

  const inputMethod: SleepInputMethod | undefined =
    obj.inputMethod === 'arc' || obj.inputMethod === 'wheel' || obj.inputMethod === 'quick'
      ? obj.inputMethod
      : undefined;
  return buildSleepLog(obj.bedTime as string, obj.wakeTime as string, {
    targetMinutes: obj.targetMinutes,
    inputMethod,
    naps,
  });
}

function normalizeSupplements(
  raw: unknown,
  creatineGrams: number,
  upgradeLegacyBuiltins = false,
): SupplementItem[] {
  const defaults = createDefaultSupplements(creatineGrams);
  if (!Array.isArray(raw) || raw.length === 0) return defaults;

  const byId = new Map<string, SupplementItem>();
  for (const d of defaults) {
    byId.set(d.id, { ...d });
  }

  const orderedIds: string[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<SupplementItem>;
    if (typeof obj.id !== 'string' || !obj.id.trim() || typeof obj.name !== 'string') continue;
    const id = obj.id.trim();
    const base = byId.get(id);
    // При переходе на v16 обновляем слот времени суток у встроенных добавок на оптимальный (post_workout/day)
    const timing =
      upgradeLegacyBuiltins && base
        ? base.timing
        : VALID_SUPPLEMENT_TIMINGS.includes(obj.timing as SupplementTiming)
          ? (obj.timing as SupplementTiming)
          : (base?.timing ?? 'any');
    const color = VALID_SUPPLEMENT_COLORS.includes(obj.color as SupplementColor)
      ? (obj.color as SupplementColor)
      : (base?.color ?? 'accent');
    byId.set(id, {
      id,
      name: obj.name.trim().slice(0, 36) || base?.name || 'Добавка',
      dose:
        typeof obj.dose === 'string' && obj.dose.trim()
          ? obj.dose.trim().slice(0, 24)
          : (base?.dose ?? '1 порц.'),
      timing,
      color,
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : (base?.enabled ?? true),
      isCustom: base ? false : Boolean(obj.isCustom ?? true),
    });
    if (!orderedIds.includes(id)) orderedIds.push(id);
  }

  // Сохраняем все новые встроенные добавки каталога, если их ещё не было в старом сохранении
  for (const d of defaults) {
    if (!orderedIds.includes(d.id)) {
      orderedIds.push(d.id);
    }
  }

  return orderedIds.map((id) => byId.get(id)).filter((s): s is SupplementItem => Boolean(s));
}

function normalizeAppearance(raw: unknown): AppearancePreferences {
  const defaults = createDefaultAppearance();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Omit<Partial<AppearancePreferences>, 'theme' | 'accent'> & {
    theme?: string;
    accent?: string;
  };

  const rawTheme = obj.theme === 'warm' ? 'sakura' : obj.theme;
  const rawAccent = obj.accent === 'sage' ? 'mint' : obj.accent === 'plum' ? 'rose' : obj.accent;

  const rawMotion: MotionIntensity =
    obj.motionIntensity && VALID_MOTION_INTENSITIES.includes(obj.motionIntensity)
      ? obj.motionIntensity
      : obj.calmMotion === true
        ? 'calm'
        : defaults.motionIntensity;

  return {
    theme:
      rawTheme && VALID_THEMES.includes(rawTheme as ThemeId)
        ? (rawTheme as ThemeId)
        : defaults.theme,
    accent:
      rawAccent && VALID_ACCENTS.includes(rawAccent as AccentId)
        ? (rawAccent as AccentId)
        : defaults.accent,
    customAccentHex: normalizeHex(obj.customAccentHex),
    colorMode:
      obj.colorMode && VALID_COLOR_MODES.includes(obj.colorMode)
        ? obj.colorMode
        : defaults.colorMode,
    motionIntensity: rawMotion,
    calmMotion: rawMotion === 'calm',
    density: obj.density && VALID_DENSITIES.includes(obj.density) ? obj.density : defaults.density,
    fontSize:
      obj.fontSize && VALID_FONT_SIZES.includes(obj.fontSize) ? obj.fontSize : defaults.fontSize,
  };
}

function normalizeTips(raw: unknown): TipPreferences {
  const defaults = createDefaultTips();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<TipPreferences>;
  return {
    showSleepHint:
      typeof obj.showSleepHint === 'boolean' ? obj.showSleepHint : defaults.showSleepHint,
    showProgressionHints:
      typeof obj.showProgressionHints === 'boolean'
        ? obj.showProgressionHints
        : defaults.showProgressionHints,
    showEyeSafetyHint:
      typeof obj.showEyeSafetyHint === 'boolean'
        ? obj.showEyeSafetyHint
        : defaults.showEyeSafetyHint,
  };
}

function normalizeSickMode(raw: unknown): SickModeState {
  if (!raw || typeof raw !== 'object') return createDefaultSickMode();
  const obj = raw as Partial<SickModeState>;
  return {
    active: Boolean(obj.active),
    startedDateKey: typeof obj.startedDateKey === 'string' ? obj.startedDateKey : null,
    pausedWeekKeys: Array.isArray(obj.pausedWeekKeys)
      ? obj.pausedWeekKeys.filter((k): k is string => typeof k === 'string')
      : [],
    sickDateKeys: Array.isArray(obj.sickDateKeys)
      ? obj.sickDateKeys.filter((k): k is string => typeof k === 'string')
      : [],
    rampUpRemaining:
      typeof obj.rampUpRemaining === 'number' && Number.isFinite(obj.rampUpRemaining)
        ? Math.max(0, Math.min(5, Math.round(obj.rampUpRemaining)))
        : 0,
  };
}

function convertLegacyCafeteriaToFreeFood(raw: unknown): FreeFoodEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: FreeFoodEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<CafeteriaLogEntry>;
    if (typeof obj.name !== 'string' || !obj.name.trim()) continue;
    const grams =
      typeof obj.grams === 'number' && Number.isFinite(obj.grams)
        ? Math.max(10, Math.round(obj.grams))
        : 150;
    const kcal =
      typeof obj.kcal === 'number' && Number.isFinite(obj.kcal)
        ? Math.max(0, Math.round(obj.kcal))
        : 0;
    const protein =
      typeof obj.protein === 'number' && Number.isFinite(obj.protein)
        ? Math.max(0, Math.round(obj.protein))
        : 0;
    const estFat = Math.round((kcal * 0.27) / 9);
    const estCarbs = Math.max(0, Math.round((kcal - protein * 4 - estFat * 9) / 4));
    entries.push({
      id: typeof obj.id === 'string' ? `legacy-${obj.id}` : `legacy-caf-${entries.length + 1}`,
      name: obj.name.trim(),
      grams,
      unitSummary: `${grams} г`,
      kcal,
      protein,
      fat: estFat,
      carbs: estCarbs,
      source: 'legacy-cafeteria',
    });
  }
  return entries;
}

function normalizeIngredientsBreakdown(raw: unknown): DishIngredientBreakdownItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: DishIngredientBreakdownItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<DishIngredientBreakdownItem>;
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
    if (!name) continue;
    const grams =
      typeof obj.grams === 'number' && Number.isFinite(obj.grams)
        ? Math.max(1, Math.min(3000, Math.round(obj.grams)))
        : 100;
    const optNum = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v * 10) / 10 : undefined;
    out.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `ing-${out.length + 1}`,
      name,
      grams,
      isLiquid: Boolean(obj.isLiquid),
      kcal:
        typeof obj.kcal === 'number' && Number.isFinite(obj.kcal)
          ? Math.max(0, Math.round(obj.kcal))
          : 0,
      protein:
        typeof obj.protein === 'number' && Number.isFinite(obj.protein)
          ? Math.max(0, Math.round(obj.protein * 10) / 10)
          : 0,
      fat:
        typeof obj.fat === 'number' && Number.isFinite(obj.fat)
          ? Math.max(0, Math.round(obj.fat * 10) / 10)
          : 0,
      carbs:
        typeof obj.carbs === 'number' && Number.isFinite(obj.carbs)
          ? Math.max(0, Math.round(obj.carbs * 10) / 10)
          : 0,
      kcalPer100g: optNum(obj.kcalPer100g),
      proteinPer100g: optNum(obj.proteinPer100g),
      fatPer100g: optNum(obj.fatPer100g),
      carbsPer100g: optNum(obj.carbsPer100g),
    });
  }
  return out.length > 0 ? out.slice(0, 24) : undefined;
}

function normalizeClarifications(raw: unknown): DishClarificationRecord[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: DishClarificationRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<DishClarificationRecord>;
    const question = typeof obj.question === 'string' ? obj.question.trim().slice(0, 140) : '';
    const answers = Array.isArray(obj.answers)
      ? obj.answers
          .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
          .map((a) => a.trim().slice(0, 80))
      : [];
    if (!question || answers.length === 0) continue;
    out.push({
      questionId:
        typeof obj.questionId === 'string' && obj.questionId.trim()
          ? obj.questionId.trim()
          : `q-${out.length + 1}`,
      question,
      answers: answers.slice(0, 8),
    });
  }
  return out.length > 0 ? out.slice(0, 8) : undefined;
}

function normalizeFreeFoodEntries(raw: unknown): FreeFoodEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: FreeFoodEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<FreeFoodEntry>;
    if (typeof obj.name !== 'string' || !obj.name.trim()) continue;
    entries.push({
      id: typeof obj.id === 'string' ? obj.id : `ff-${entries.length + 1}`,
      foodId: typeof obj.foodId === 'string' ? obj.foodId : undefined,
      name: obj.name.trim(),
      brand: typeof obj.brand === 'string' && obj.brand.trim() ? obj.brand.trim() : undefined,
      grams:
        typeof obj.grams === 'number' && Number.isFinite(obj.grams)
          ? Math.max(1, Math.round(obj.grams))
          : 100,
      isLiquid: Boolean(obj.isLiquid),
      unitSummary: typeof obj.unitSummary === 'string' ? obj.unitSummary : undefined,
      kcal:
        typeof obj.kcal === 'number' && Number.isFinite(obj.kcal)
          ? Math.max(0, Math.round(obj.kcal))
          : 0,
      protein:
        typeof obj.protein === 'number' && Number.isFinite(obj.protein)
          ? Math.max(0, Math.round(obj.protein))
          : 0,
      fat:
        typeof obj.fat === 'number' && Number.isFinite(obj.fat)
          ? Math.max(0, Math.round(obj.fat))
          : 0,
      carbs:
        typeof obj.carbs === 'number' && Number.isFinite(obj.carbs)
          ? Math.max(0, Math.round(obj.carbs))
          : 0,
      source:
        obj.source === 'photo' ||
        obj.source === 'label' ||
        obj.source === 'online' ||
        obj.source === 'recipe' ||
        obj.source === 'combo' ||
        obj.source === 'topup' ||
        obj.source === 'favorite' ||
        obj.source === 'legacy-cafeteria' ||
        obj.source === 'text'
          ? obj.source
          : 'text',
      components: Array.isArray(obj.components)
        ? obj.components.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        : undefined,
      ingredientsBreakdown: normalizeIngredientsBreakdown(obj.ingredientsBreakdown),
      clarifications: normalizeClarifications(obj.clarifications),
      clarificationNote:
        typeof obj.clarificationNote === 'string' && obj.clarificationNote.trim()
          ? obj.clarificationNote.trim().slice(0, 260)
          : undefined,
      confidence:
        obj.confidence === 'high' || obj.confidence === 'medium' || obj.confidence === 'low'
          ? obj.confidence
          : undefined,
      hydrationMl:
        typeof obj.hydrationMl === 'number' &&
        Number.isFinite(obj.hydrationMl) &&
        obj.hydrationMl > 0
          ? Math.max(0, Math.min(3000, Math.round(obj.hydrationMl)))
          : undefined,
    });
  }
  return entries;
}

function normalizeDislikedFoods(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_DISLIKED_FOODS];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const cleaned = entry.trim().toLowerCase();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
  }
  return result;
}

function normalizeWorkoutOverrides(
  raw: unknown,
): Partial<Record<WorkoutId, Record<string, string>>> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Partial<Record<WorkoutId, Record<string, string>>> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!VALID_WORKOUT_IDS.includes(key as WorkoutId)) continue;
    if (!value || typeof value !== 'object') continue;
    const map: Record<string, string> = {};
    for (const [fromId, toId] of Object.entries(value as Record<string, unknown>)) {
      if (typeof fromId === 'string' && typeof toId === 'string' && toId.trim()) {
        map[fromId] = toId;
      }
    }
    if (Object.keys(map).length > 0) {
      result[key as WorkoutId] = map;
    }
  }
  return result;
}

function clampNum(raw: unknown, fallback: number, min: number, max: number, decimals = 0): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  const clamped = Math.max(min, Math.min(max, raw));
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

function normalizeProfile(
  raw: unknown,
  fallbackStartDate: string,
  latestWeightKg?: number,
): UserProfile {
  const d = createDefaultProfile(fallbackStartDate);
  if (!raw || typeof raw !== 'object') return d;
  const obj = raw as Partial<UserProfile>;
  const startWeightKg = clampNum(obj.startWeightKg, d.startWeightKg, 30, 180, 1);
  const weightForNorms = latestWeightKg ?? startWeightKg;
  const goal: FitnessGoal = obj.goal && VALID_FITNESS_GOALS.includes(obj.goal) ? obj.goal : d.goal;
  const experienceLevel: ExperienceLevel =
    obj.experienceLevel && VALID_EXPERIENCE_LEVELS.includes(obj.experienceLevel)
      ? obj.experienceLevel
      : d.experienceLevel;
  const workoutsPerWeek = clampNum(obj.workoutsPerWeek, d.workoutsPerWeek, 2, 6, 0);

  return {
    age: clampNum(obj.age, d.age, 12, 99, 0),
    heightCm: clampNum(obj.heightCm, d.heightCm, 120, 230, 1),
    startWeightKg,
    startDateKey:
      typeof obj.startDateKey === 'string' && obj.startDateKey ? obj.startDateKey : d.startDateKey,
    goal,
    experienceLevel,
    workoutsPerWeek,
    goalTitle:
      typeof obj.goalTitle === 'string' && obj.goalTitle.trim()
        ? obj.goalTitle.trim()
        : d.goalTitle,
    targetWeightMin: clampNum(obj.targetWeightMin, d.targetWeightMin, 30, 180, 1),
    targetWeightMax: clampNum(obj.targetWeightMax, d.targetWeightMax, 30, 180, 1),
    weeklyRateLabel:
      typeof obj.weeklyRateLabel === 'string' && obj.weeklyRateLabel.trim()
        ? obj.weeklyRateLabel.trim()
        : d.weeklyRateLabel,
    kcalMin: clampNum(obj.kcalMin, d.kcalMin, 1200, 6000, 0),
    kcalMax: clampNum(obj.kcalMax, d.kcalMax, 1200, 6500, 0),
    proteinMin: clampNum(obj.proteinMin, d.proteinMin, 40, 300, 0),
    proteinMax: clampNum(obj.proteinMax, d.proteinMax, 40, 350, 0),
    fatMin: clampNum(obj.fatMin, d.fatMin, 25, 200, 0),
    fatMax: clampNum(obj.fatMax, d.fatMax, 25, 220, 0),
    carbsMin: clampNum(obj.carbsMin, d.carbsMin, 80, 900, 0),
    carbsMax: clampNum(obj.carbsMax, d.carbsMax, 80, 950, 0),
    // Вода и креатин всегда рассчитываются автоматически от актуального веса тела и активного спорта
    waterLiters: computeAutoWaterNorm(weightForNorms, false).baseLiters,
    creatineGrams: computeAutoCreatineGrams(weightForNorms),
    athleticBackground: normalizeAthleticBackground(obj.athleticBackground),
  };
}

function normalizeEquipmentInventory(raw: unknown): EquipmentItem[] {
  if (!Array.isArray(raw)) return createDefaultEquipmentInventory();
  const out: EquipmentItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<EquipmentItem>;
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 64) : '';
    if (!name) continue;
    const category: EquipmentCategory =
      obj.category && VALID_EQUIPMENT_CATEGORIES.includes(obj.category) ? obj.category : 'other';
    const optKg = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0.5 && v <= 300
        ? Math.round(v * 10) / 10
        : undefined;
    out.push({
      id:
        typeof obj.id === 'string' && obj.id.trim() ? obj.id : `eq-${Date.now()}-${out.length + 1}`,
      name,
      category,
      weightKg: optKg(obj.weightKg),
      isAdjustable: Boolean(obj.isAdjustable),
      minWeightKg: optKg(obj.minWeightKg),
      maxWeightKg: optKg(obj.maxWeightKg),
      quantity: obj.quantity === 2 ? 2 : 1,
      notes:
        typeof obj.notes === 'string' && obj.notes.trim()
          ? obj.notes.trim().slice(0, 120)
          : undefined,
    });
  }
  return out.length > 0 ? out.slice(0, 30) : createDefaultEquipmentInventory();
}

function normalizeGeneratedProgram(raw: unknown): GeneratedProgram | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<GeneratedProgram>;
  if (!Array.isArray(obj.days) || obj.days.length === 0) return null;
  const days: GeneratedProgramDay[] = [];
  for (const d of obj.days) {
    if (!d || typeof d !== 'object') continue;
    const dayObj = d as Partial<GeneratedProgramDay>;
    if (!dayObj.workoutId || !VALID_WORKOUT_IDS.includes(dayObj.workoutId)) continue;
    const exerciseIds = Array.isArray(dayObj.exerciseIds)
      ? dayObj.exerciseIds.filter(
          (id): id is string => typeof id === 'string' && id.trim().length > 0,
        )
      : [];
    if (exerciseIds.length === 0) continue;
    days.push({
      weekdayIndex:
        typeof dayObj.weekdayIndex === 'number' &&
        dayObj.weekdayIndex >= 0 &&
        dayObj.weekdayIndex <= 6
          ? dayObj.weekdayIndex
          : 1,
      workoutId: dayObj.workoutId,
      title:
        typeof dayObj.title === 'string' && dayObj.title.trim()
          ? dayObj.title.trim()
          : 'Тренировка',
      subtitle: typeof dayObj.subtitle === 'string' ? dayObj.subtitle.trim() : '',
      exerciseIds: exerciseIds.slice(0, 10),
      targetSetsMap: dayObj.targetSetsMap,
      targetRepsMap: dayObj.targetRepsMap,
      targetLoadMap: dayObj.targetLoadMap,
    });
  }
  if (days.length === 0) return null;
  return {
    id: typeof obj.id === 'string' ? obj.id : `prog-${Date.now()}`,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
    source: obj.source === 'ai' ? 'ai' : 'offline',
    goal: obj.goal && VALID_FITNESS_GOALS.includes(obj.goal) ? obj.goal : 'bulk',
    workoutsPerWeek: clampNum(obj.workoutsPerWeek, days.length, 2, 6, 0),
    summary: typeof obj.summary === 'string' ? obj.summary.slice(0, 260) : '',
    backgroundAdaptations: Array.isArray(obj.backgroundAdaptations)
      ? obj.backgroundAdaptations
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .slice(0, 6)
      : undefined,
    days,
  };
}

function normalizeBodyMeasurements(raw: unknown): BodyMeasurementEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: BodyMeasurementEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<BodyMeasurementEntry>;
    if (typeof obj.dateKey !== 'string' || !obj.dateKey) continue;
    const optNum = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 15 && v <= 200
        ? Math.round(v * 10) / 10
        : undefined;
    entries.push({
      id: typeof obj.id === 'string' ? obj.id : `bm-${obj.dateKey}-${entries.length + 1}`,
      dateKey: obj.dateKey,
      chestCm: optNum(obj.chestCm),
      shouldersCm: optNum(obj.shouldersCm),
      bicepsCm: optNum(obj.bicepsCm),
      waistCm: optNum(obj.waistCm),
      thighCm: optNum(obj.thighCm),
      calfCm: optNum(obj.calfCm),
      note: typeof obj.note === 'string' ? obj.note.trim() || undefined : undefined,
    });
  }
  return entries.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

function normalizeCustomExercises(raw: unknown): Exercise[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is Exercise =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as Exercise).id === 'string' &&
      typeof (item as Exercise).name === 'string',
  );
}

function normalizeCustomWorkouts(raw: unknown): CustomWorkoutTemplate[] {
  if (!Array.isArray(raw)) return [];
  const result: CustomWorkoutTemplate[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<CustomWorkoutTemplate>;
    if (typeof obj.id !== 'string' || typeof obj.title !== 'string' || !obj.title.trim()) continue;
    const exerciseIds = Array.isArray(obj.exerciseIds)
      ? obj.exerciseIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];
    if (exerciseIds.length === 0) continue;
    const warmupType =
      obj.warmupType === 'upper' || obj.warmupType === 'lower' || obj.warmupType === 'full'
        ? obj.warmupType
        : 'full';
    result.push({
      id: obj.id,
      title: obj.title.trim().slice(0, 48),
      subtitle: typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 72) : 'Своя сборка',
      warmupType,
      exerciseIds,
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
    });
  }
  return result;
}

function normalizeFavoriteRecipeIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(raw.filter((id): id is string => typeof id === 'string' && id.length > 0)),
  );
}

function normalizeFavoriteFoods(raw: unknown): SavedFoodTemplate[] {
  if (!Array.isArray(raw)) return [];
  const result: SavedFoodTemplate[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<SavedFoodTemplate>;
    if (typeof obj.name !== 'string' || !obj.name.trim()) continue;
    result.push({
      id: typeof obj.id === 'string' ? obj.id : `fav-food-${result.length + 1}`,
      name: obj.name.trim(),
      grams:
        typeof obj.grams === 'number' && Number.isFinite(obj.grams)
          ? Math.max(10, Math.round(obj.grams))
          : 150,
      isLiquid: Boolean(obj.isLiquid),
      kcal:
        typeof obj.kcal === 'number' && Number.isFinite(obj.kcal)
          ? Math.max(0, Math.round(obj.kcal))
          : 0,
      protein:
        typeof obj.protein === 'number' && Number.isFinite(obj.protein)
          ? Math.max(0, Math.round(obj.protein))
          : 0,
      fat:
        typeof obj.fat === 'number' && Number.isFinite(obj.fat)
          ? Math.max(0, Math.round(obj.fat))
          : 0,
      carbs:
        typeof obj.carbs === 'number' && Number.isFinite(obj.carbs)
          ? Math.max(0, Math.round(obj.carbs))
          : 0,
      hydrationMl:
        typeof obj.hydrationMl === 'number' &&
        Number.isFinite(obj.hydrationMl) &&
        obj.hydrationMl > 0
          ? Math.max(0, Math.min(3000, Math.round(obj.hydrationMl)))
          : undefined,
    });
  }
  return result;
}

const VALID_REST_PRESETS: RestTimerPreset[] = [45, 60, 90, 120];

function normalizeRestTimerSettings(raw: unknown): RestTimerSettings {
  const defaults = createDefaultRestTimerSettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<RestTimerSettings>;
  const sec = VALID_REST_PRESETS.includes(obj.defaultSeconds as RestTimerPreset)
    ? (obj.defaultSeconds as RestTimerPreset)
    : defaults.defaultSeconds;
  return {
    autoStart: typeof obj.autoStart === 'boolean' ? obj.autoStart : defaults.autoStart,
    defaultSeconds: sec,
    overrideExerciseRest:
      typeof obj.overrideExerciseRest === 'boolean'
        ? obj.overrideExerciseRest
        : defaults.overrideExerciseRest,
  };
}

const VALID_EFFORT_RATINGS: EffortRating[] = ['easy', 'normal', 'hard', 'limit'];
const VALID_SESSION_EFFORT_RATINGS: SessionEffortRating[] = ['easy', 'normal', 'hard', 'too-hard'];

function normalizeEffortMap(raw: unknown): Record<string, EffortRating> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, EffortRating> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof k === 'string' && VALID_EFFORT_RATINGS.includes(v as EffortRating)) {
      out[k] = v as EffortRating;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function normalizePlannedTargets(raw: unknown): Record<string, PlannedExerciseTarget> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, PlannedExerciseTarget> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const obj = v as Partial<PlannedExerciseTarget>;
    if (typeof obj.targetSets === 'number' && typeof obj.targetReps === 'number') {
      out[k] = {
        targetSets: Math.max(1, Math.min(8, Math.round(obj.targetSets))),
        targetReps: Math.max(1, Math.min(200, Math.round(obj.targetReps))),
        targetLoad: typeof obj.targetLoad === 'string' ? obj.targetLoad : '',
        targetRestSeconds:
          typeof obj.targetRestSeconds === 'number' && Number.isFinite(obj.targetRestSeconds)
            ? Math.max(30, Math.min(300, Math.round(obj.targetRestSeconds)))
            : 90,
      };
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function normalizeWorkoutHistory(raw: unknown): CompletedWorkoutLog[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is CompletedWorkoutLog => Boolean(item && typeof item === 'object'))
    .map((log) => ({
      ...log,
      isDeload: Boolean(log.isDeload),
      exerciseEffort: normalizeEffortMap(log.exerciseEffort),
      sessionEffort: VALID_SESSION_EFFORT_RATINGS.includes(log.sessionEffort as SessionEffortRating)
        ? (log.sessionEffort as SessionEffortRating)
        : undefined,
      plannedTargets: normalizePlannedTargets(log.plannedTargets),
    }));
}

function normalizeLevelUpHistory(raw: unknown): LevelUpRecord[] {
  if (!Array.isArray(raw)) return [];
  const result: LevelUpRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<LevelUpRecord>;
    if (
      typeof obj.dateKey !== 'string' ||
      typeof obj.fromExerciseId !== 'string' ||
      typeof obj.toExerciseId !== 'string'
    ) {
      continue;
    }
    result.push({
      id: typeof obj.id === 'string' ? obj.id : `lu-${obj.dateKey}-${result.length + 1}`,
      dateKey: obj.dateKey,
      fromExerciseId: obj.fromExerciseId,
      fromName: typeof obj.fromName === 'string' ? obj.fromName : obj.fromExerciseId,
      toExerciseId: obj.toExerciseId,
      toName: typeof obj.toName === 'string' ? obj.toName : obj.toExerciseId,
      workoutId: VALID_WORKOUT_IDS.includes(obj.workoutId as WorkoutId)
        ? (obj.workoutId as WorkoutId)
        : undefined,
      slotIndex:
        typeof obj.slotIndex === 'number' && Number.isInteger(obj.slotIndex) && obj.slotIndex >= 0
          ? obj.slotIndex
          : undefined,
    });
  }
  return result.slice(0, 60);
}

function normalizeCalorieCoachHistory(raw: unknown): CalorieCoachAdjustment[] {
  if (!Array.isArray(raw)) return [];
  const result: CalorieCoachAdjustment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<CalorieCoachAdjustment>;
    if (typeof obj.dateKey !== 'string' || typeof obj.deltaKcal !== 'number') continue;
    result.push({
      id: typeof obj.id === 'string' ? obj.id : `cc-${obj.dateKey}-${result.length + 1}`,
      dateKey: obj.dateKey,
      deltaKcal: Math.round(obj.deltaKcal),
      deltaProtein:
        typeof obj.deltaProtein === 'number' && Number.isFinite(obj.deltaProtein)
          ? Math.round(obj.deltaProtein)
          : 0,
      reason: typeof obj.reason === 'string' ? obj.reason.slice(0, 120) : 'Корректировка цели',
    });
  }
  return result.slice(0, 30);
}

function normalizeMealCombos(raw: unknown): MealCombo[] {
  if (!Array.isArray(raw)) return [];
  const result: MealCombo[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<MealCombo>;
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 64) : '';
    if (!name || !Array.isArray(obj.items)) continue;
    const items: MealComboItem[] = [];
    for (const rawSub of obj.items) {
      if (!rawSub || typeof rawSub !== 'object') continue;
      const sub = rawSub as Partial<MealComboItem>;
      const subName = typeof sub.name === 'string' ? sub.name.trim().slice(0, 80) : '';
      if (!subName) continue;
      items.push({
        id:
          typeof sub.id === 'string' && sub.id.trim()
            ? sub.id
            : `ci-${result.length}-${items.length + 1}`,
        foodId: typeof sub.foodId === 'string' ? sub.foodId : undefined,
        name: subName,
        grams:
          typeof sub.grams === 'number' && Number.isFinite(sub.grams)
            ? Math.max(1, Math.round(sub.grams))
            : 100,
        isLiquid: Boolean(sub.isLiquid),
        kcal:
          typeof sub.kcal === 'number' && Number.isFinite(sub.kcal)
            ? Math.max(0, Math.round(sub.kcal))
            : 0,
        protein:
          typeof sub.protein === 'number' && Number.isFinite(sub.protein)
            ? Math.max(0, Math.round(sub.protein))
            : 0,
        fat:
          typeof sub.fat === 'number' && Number.isFinite(sub.fat)
            ? Math.max(0, Math.round(sub.fat))
            : 0,
        carbs:
          typeof sub.carbs === 'number' && Number.isFinite(sub.carbs)
            ? Math.max(0, Math.round(sub.carbs))
            : 0,
      });
    }
    if (items.length < 2) continue;
    const totalGrams = items.reduce((s, x) => s + x.grams, 0);
    const kcal = items.reduce((s, x) => s + x.kcal, 0);
    const protein = items.reduce((s, x) => s + x.protein, 0);
    const fat = items.reduce((s, x) => s + x.fat, 0);
    const carbs = items.reduce((s, x) => s + x.carbs, 0);
    result.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id
          : `combo-${Date.now()}-${result.length + 1}`,
      name,
      items,
      totalGrams,
      kcal,
      protein,
      fat,
      carbs,
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
      lastUsedAt: typeof obj.lastUsedAt === 'string' ? obj.lastUsedAt : undefined,
    });
  }
  return result.slice(0, 40);
}

/**
 * Проверяет активную сессию относительно сегодняшней локальной даты:
 * — если сессия начата сегодня — оставляет её без изменений;
 * — если осталась со вчерашнего или более раннего дня и в ней есть выполненные подходы —
 *   аккуратно архивирует её в workoutHistory под её исходной датой, чтобы не потерять прогресс;
 * — если выполненных подходов не было — просто очищает зависшую пустую сессию.
 */
export function archiveStaleActiveSession(
  activeSession: ActiveWorkoutSession | null,
  workoutHistory: CompletedWorkoutLog[],
  todayKey: string = toDateKey(),
): {
  activeSession: ActiveWorkoutSession | null;
  workoutHistory: CompletedWorkoutLog[];
  changed: boolean;
} {
  if (!activeSession || isActiveSessionFromToday(activeSession, todayKey)) {
    return { activeSession, workoutHistory, changed: false };
  }

  const totalSetsDone = Object.values(activeSession.sets ?? {}).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.filter((s) => s.completed).length : 0),
    0,
  );

  if (totalSetsDone === 0) {
    return { activeSession: null, workoutHistory, changed: true };
  }

  const safeDateKey =
    typeof activeSession.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(activeSession.dateKey)
      ? activeSession.dateKey
      : todayKey;
  const archivedId = `auto-archived-${safeDateKey}-${activeSession.customWorkoutId ?? activeSession.workoutId}`;
  const alreadyExists = workoutHistory.some((item) => item.id === archivedId);

  if (alreadyExists) {
    return { activeSession: null, workoutHistory, changed: true };
  }

  const archivedLog: CompletedWorkoutLog = {
    id: archivedId,
    dateKey: safeDateKey,
    workoutId: activeSession.workoutId,
    customWorkoutId: activeSession.customWorkoutId,
    customTitle: activeSession.customTitle,
    isPlanB: activeSession.workoutId === 'planB' && !activeSession.customWorkoutId,
    isRampUp: Boolean(activeSession.isRampUp),
    isDeload: Boolean(activeSession.isDeload),
    completedAt: activeSession.startedAt || new Date().toISOString(),
    totalSetsDone,
    exerciseIds: activeSession.exerciseIds,
    exercises: activeSession.sets,
    exerciseEffort:
      activeSession.exerciseEffort && Object.keys(activeSession.exerciseEffort).length > 0
        ? activeSession.exerciseEffort
        : undefined,
    plannedTargets: activeSession.plannedTargets,
  };

  return {
    activeSession: null,
    workoutHistory: [archivedLog, ...workoutHistory],
    changed: true,
  };
}

/**
 * Безопасная миграция сохранённого состояния (v1–v17)
 * и старых JSON-бэкапов без потери истории тренировок, весов, сна, добавок, комбо и замеров.
 */
export function migrateState(parsed: Partial<AppState>, todayKey: string = toDateKey()): AppState {
  const fallback = createInitialState();

  const dailyLogs: Record<string, DailyLog> = {};
  if (parsed.dailyLogs && typeof parsed.dailyLogs === 'object') {
    for (const [dateKey, rawLog] of Object.entries(parsed.dailyLogs)) {
      if (!rawLog || typeof rawLog !== 'object') continue;
      const planId = normalizeMealPlanId(rawLog.selectedMealPlanId, dateKey);

      const normalizedFree = normalizeFreeFoodEntries(rawLog.freeFoodEntries);
      const migratedCafeteria = convertLegacyCafeteriaToFreeFood(rawLog.cafeteriaEntries);
      const existingIds = new Set(normalizedFree.map((e) => e.id));
      const mergedFood: FreeFoodEntry[] = [
        ...normalizedFree,
        ...migratedCafeteria.filter((e) => !existingIds.has(e.id)),
      ];

      const supplementsDone: Record<string, boolean> = {};
      if (rawLog.supplementsDone && typeof rawLog.supplementsDone === 'object') {
        for (const [k, v] of Object.entries(rawLog.supplementsDone)) {
          if (typeof k === 'string' && v === true) supplementsDone[k] = true;
        }
      }
      const creatineDone = Boolean(rawLog.creatineDone || supplementsDone.creatine);
      if (creatineDone) supplementsDone.creatine = true;

      const sleep = normalizeSleepLog(rawLog.sleep);
      const sleepChecked = Boolean(sleep || rawLog.sleepChecked);

      dailyLogs[dateKey] = {
        creatineDone,
        supplementsDone,
        waterMl:
          typeof rawLog.waterMl === 'number' && Number.isFinite(rawLog.waterMl)
            ? rawLog.waterMl
            : 0,
        sleepChecked,
        sleep,
        selectedMealPlanId: planId,
        mealsDone: rawLog.mealsDone && typeof rawLog.mealsDone === 'object' ? rawLog.mealsDone : {},
        planBActive: Boolean(rawLog.planBActive),
        cafeteriaEntries: [],
        freeFoodEntries: mergedFood,
        note: typeof rawLog.note === 'string' ? rawLog.note : '',
        sickDay: Boolean(rawLog.sickDay),
      };
    }
  }

  const weightEntries =
    Array.isArray(parsed.weightEntries) && parsed.weightEntries.length > 0
      ? parsed.weightEntries
      : fallback.weightEntries;
  const earliestWeightDate =
    [...weightEntries].sort((a, b) => a.dateKey.localeCompare(b.dateKey))[0]?.dateKey ??
    toDateKey();
  const latestWeightKg = getLatestWeightKg(
    weightEntries,
    typeof parsed.profile?.startWeightKg === 'number' ? parsed.profile.startWeightKg : 58.5,
  );
  const normalizedProfile = normalizeProfile(parsed.profile, earliestWeightDate, latestWeightKg);
  const prevSchemaVersion =
    typeof parsed.schemaVersion === 'number'
      ? parsed.schemaVersion
      : typeof parsed.version === 'number'
        ? parsed.version
        : 0;
  const normalizedSupplements = normalizeSupplements(
    parsed.supplements,
    normalizedProfile.creatineGrams,
    prevSchemaVersion < 16,
  ).map((s) => (s.id === 'creatine' ? { ...s, dose: `${normalizedProfile.creatineGrams} г` } : s));

  const rawActiveSession: ActiveWorkoutSession | null = parsed.activeSession
    ? {
        ...parsed.activeSession,
        isDeload: Boolean(parsed.activeSession.isDeload),
        exerciseEffort: normalizeEffortMap(parsed.activeSession.exerciseEffort),
      }
    : null;
  const normalizedHistory = normalizeWorkoutHistory(parsed.workoutHistory);
  const resolvedSession = archiveStaleActiveSession(rawActiveSession, normalizedHistory, todayKey);

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    version: CURRENT_SCHEMA_VERSION,
    progressionStage:
      parsed.progressionStage === 1 ||
      parsed.progressionStage === 2 ||
      parsed.progressionStage === 3 ||
      parsed.progressionStage === 4
        ? parsed.progressionStage
        : 1,
    soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    vibrationEnabled: typeof parsed.vibrationEnabled === 'boolean' ? parsed.vibrationEnabled : true,
    keepScreenAwake: typeof parsed.keepScreenAwake === 'boolean' ? parsed.keepScreenAwake : true,
    appearance: normalizeAppearance(parsed.appearance),
    tips: normalizeTips(parsed.tips),
    profile: normalizedProfile,
    sickMode: normalizeSickMode(parsed.sickMode),
    dislikedFoods:
      parsed.dislikedFoods !== undefined
        ? normalizeDislikedFoods(parsed.dislikedFoods)
        : [...DEFAULT_DISLIKED_FOODS],
    workoutOverrides: normalizeWorkoutOverrides(parsed.workoutOverrides),
    customExercises: normalizeCustomExercises(parsed.customExercises),
    customWorkouts: normalizeCustomWorkouts(parsed.customWorkouts),
    favoriteRecipeIds: normalizeFavoriteRecipeIds(parsed.favoriteRecipeIds),
    favoriteFoods: normalizeFavoriteFoods(parsed.favoriteFoods),
    mealCombos: normalizeMealCombos(parsed.mealCombos),
    equipmentInventory: normalizeEquipmentInventory(parsed.equipmentInventory),
    generatedProgram: normalizeGeneratedProgram(parsed.generatedProgram),
    lastViewedWeeklyReviewKey:
      typeof parsed.lastViewedWeeklyReviewKey === 'string'
        ? parsed.lastViewedWeeklyReviewKey
        : null,
    restTimerSettings: normalizeRestTimerSettings(parsed.restTimerSettings),
    supplements: normalizedSupplements,
    levelUpHistory: normalizeLevelUpHistory(parsed.levelUpHistory),
    deloadActive: Boolean(parsed.deloadActive),
    deloadDismissedDateKey:
      typeof parsed.deloadDismissedDateKey === 'string' ? parsed.deloadDismissedDateKey : null,
    calorieCoachDismissedDateKey:
      typeof parsed.calorieCoachDismissedDateKey === 'string'
        ? parsed.calorieCoachDismissedDateKey
        : null,
    calorieCoachHistory: normalizeCalorieCoachHistory(parsed.calorieCoachHistory),
    dailyLogs: Object.keys(dailyLogs).length > 0 ? dailyLogs : fallback.dailyLogs,
    activeSession: resolvedSession.activeSession,
    workoutHistory: resolvedSession.workoutHistory,
    shoppingItems: [],
    weightEntries,
    bodyMeasurements: normalizeBodyMeasurements(parsed.bodyMeasurements),
  };
}

export function loadState(): AppState {
  if (typeof window === 'undefined') return createInitialState();

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const migrated = migrateState(parsed);
    const hadStaleSession = Boolean(parsed.activeSession && !migrated.activeSession);
    if (parsed.schemaVersion !== CURRENT_SCHEMA_VERSION || hadStaleSession) {
      saveState(migrated);
    }
    return migrated;
  } catch {
    return createInitialState();
  }
}

export function saveState(state: AppState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Превышена квота или приватный режим
  }
}

/**
 * Неблокирующий планировщик сохранения: выносит синхронный JSON.stringify/setItem
 * из горячего пути кликов в дебаунс + requestIdleCallback,
 * а при скрытии/закрытии вкладки сбрасывает данные мгновенно.
 */
export function createDeferredSaver(delayMs = 450) {
  let latestState: AppState | null = null;
  let dirty = false;
  let timeoutId: number | null = null;
  let idleId: number | null = null;

  const flush = () => {
    if (typeof window === 'undefined') return;
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
      timeoutId = null;
    }
    if (idleId !== null && 'cancelIdleCallback' in window) {
      window.cancelIdleCallback(idleId);
      idleId = null;
    }
    if (dirty && latestState) {
      dirty = false;
      saveState(latestState);
    }
  };

  const schedule = (nextState: AppState) => {
    if (typeof window === 'undefined') return;
    latestState = nextState;
    dirty = true;

    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
    }
    timeoutId = window.setTimeout(() => {
      timeoutId = null;
      if ('requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(
          () => {
            idleId = null;
            flush();
          },
          { timeout: 1000 },
        );
      } else {
        flush();
      }
    }, delayMs);
  };

  return { schedule, flush };
}

export function parseBackupJson(rawText: string): { state?: AppState; error?: string } {
  try {
    const parsed = JSON.parse(rawText) as Partial<AppState>;
    if (!parsed || typeof parsed !== 'object') {
      return { error: 'Файл не содержит корректного объекта бэкапа.' };
    }
    if (!parsed.dailyLogs || !Array.isArray(parsed.workoutHistory)) {
      return { error: 'Непохоже на бэкап приложения «Форма» — отсутствуют основные поля.' };
    }
    return { state: migrateState(parsed) };
  } catch {
    return { error: 'Не удалось прочитать JSON-файл. Проверь, что он не повреждён.' };
  }
}
