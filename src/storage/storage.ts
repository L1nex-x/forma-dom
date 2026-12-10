import { DEFAULT_DISLIKED_FOODS, DEFAULT_SHOPPING_ITEMS } from '../data/nutrition';
import type {
  AccentId,
  AppearancePreferences,
  AppState,
  CafeteriaLogEntry,
  DailyLog,
  DensityMode,
  Exercise,
  FontSizeMode,
  MealPlanId,
  SickModeState,
  ThemeId,
  TipPreferences,
  WorkoutId,
} from '../types/app';
import { getDefaultMealPlanForDate, toDateKey } from '../utils/dates';

export const CURRENT_SCHEMA_VERSION = 3;
const STORAGE_KEY = 'forma_pwa_state_v1';

const VALID_THEMES: ThemeId[] = ['graphite', 'amoled', 'light', 'warm'];
const VALID_ACCENTS: AccentId[] = ['ochre', 'sage', 'cobalt', 'terracotta', 'steel', 'plum'];
const VALID_DENSITIES: DensityMode[] = ['standard', 'compact'];
const VALID_FONT_SIZES: FontSizeMode[] = ['normal', 'large'];
const VALID_MEAL_PLANS: MealPlanId[] = ['classic', 'lavash', 'homestyle', 'weekend'];
const VALID_WORKOUT_IDS: WorkoutId[] = ['upper1', 'lower1', 'upper2', 'lower2', 'bonus', 'planB'];

export function createDefaultAppearance(): AppearancePreferences {
  return {
    theme: 'graphite',
    accent: 'ochre',
    density: 'standard',
    fontSize: 'normal',
  };
}

export function createDefaultTips(): TipPreferences {
  return {
    showCafeteriaWarning: true,
    showSleepHint: true,
    showProgressionHints: true,
    showEyeSafetyHint: true,
  };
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
    waterMl: 0,
    sleepChecked: false,
    selectedMealPlanId: getDefaultMealPlanForDate(date),
    mealsDone: {},
    planBActive: false,
    cafeteriaFallback: false,
    cafeteriaEntries: [],
    note: '',
    sickDay: false,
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
    sickMode: createDefaultSickMode(),
    dislikedFoods: [...DEFAULT_DISLIKED_FOODS],
    workoutOverrides: {},
    customExercises: [],
    dailyLogs: {
      [todayKey]: createEmptyDailyLog(),
    },
    activeSession: null,
    workoutHistory: [],
    shoppingItems: DEFAULT_SHOPPING_ITEMS.map((item) => ({ ...item })),
    weightEntries: [
      {
        id: 'start-weight',
        dateKey: todayKey,
        kg: 58.5,
        note: 'Стартовый вес',
      },
    ],
  };
}

function normalizeAppearance(raw: unknown): AppearancePreferences {
  const defaults = createDefaultAppearance();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<AppearancePreferences>;
  return {
    theme: obj.theme && VALID_THEMES.includes(obj.theme) ? obj.theme : defaults.theme,
    accent: obj.accent && VALID_ACCENTS.includes(obj.accent) ? obj.accent : defaults.accent,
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
    showCafeteriaWarning:
      typeof obj.showCafeteriaWarning === 'boolean'
        ? obj.showCafeteriaWarning
        : defaults.showCafeteriaWarning,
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

function normalizeCafeteriaEntries(raw: unknown): CafeteriaLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: CafeteriaLogEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<CafeteriaLogEntry>;
    if (typeof obj.name !== 'string' || !obj.name.trim()) continue;
    entries.push({
      id: typeof obj.id === 'string' ? obj.id : `caf-${entries.length + 1}`,
      itemId: typeof obj.itemId === 'string' ? obj.itemId : undefined,
      name: obj.name.trim(),
      grams:
        typeof obj.grams === 'number' && Number.isFinite(obj.grams)
          ? Math.max(10, Math.round(obj.grams))
          : 150,
      kcal:
        typeof obj.kcal === 'number' && Number.isFinite(obj.kcal)
          ? Math.max(0, Math.round(obj.kcal))
          : 0,
      protein:
        typeof obj.protein === 'number' && Number.isFinite(obj.protein)
          ? Math.max(0, Math.round(obj.protein))
          : 0,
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

/**
 * Безопасная миграция сохранённого состояния (v1 / v2 → schemaVersion 3)
 * и старых JSON-бэкапов без потери истории тренировок, весов и дневников.
 */
export function migrateState(parsed: Partial<AppState>): AppState {
  const fallback = createInitialState();

  const dailyLogs: Record<string, DailyLog> = {};
  if (parsed.dailyLogs && typeof parsed.dailyLogs === 'object') {
    for (const [dateKey, rawLog] of Object.entries(parsed.dailyLogs)) {
      if (!rawLog || typeof rawLog !== 'object') continue;
      const planId =
        rawLog.selectedMealPlanId && VALID_MEAL_PLANS.includes(rawLog.selectedMealPlanId)
          ? rawLog.selectedMealPlanId
          : 'classic';
      dailyLogs[dateKey] = {
        creatineDone: Boolean(rawLog.creatineDone),
        waterMl:
          typeof rawLog.waterMl === 'number' && Number.isFinite(rawLog.waterMl)
            ? rawLog.waterMl
            : 0,
        sleepChecked: Boolean(rawLog.sleepChecked),
        selectedMealPlanId: planId,
        mealsDone: rawLog.mealsDone && typeof rawLog.mealsDone === 'object' ? rawLog.mealsDone : {},
        planBActive: Boolean(rawLog.planBActive),
        cafeteriaFallback: Boolean(rawLog.cafeteriaFallback),
        cafeteriaEntries: normalizeCafeteriaEntries(rawLog.cafeteriaEntries),
        note: typeof rawLog.note === 'string' ? rawLog.note : '',
        sickDay: Boolean(rawLog.sickDay),
      };
    }
  }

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
    sickMode: normalizeSickMode(parsed.sickMode),
    dislikedFoods:
      parsed.dislikedFoods !== undefined
        ? normalizeDislikedFoods(parsed.dislikedFoods)
        : [...DEFAULT_DISLIKED_FOODS],
    workoutOverrides: normalizeWorkoutOverrides(parsed.workoutOverrides),
    customExercises: normalizeCustomExercises(parsed.customExercises),
    dailyLogs: Object.keys(dailyLogs).length > 0 ? dailyLogs : fallback.dailyLogs,
    activeSession: parsed.activeSession ?? null,
    workoutHistory: Array.isArray(parsed.workoutHistory) ? parsed.workoutHistory : [],
    shoppingItems:
      Array.isArray(parsed.shoppingItems) && parsed.shoppingItems.length > 0
        ? parsed.shoppingItems
        : fallback.shoppingItems,
    weightEntries:
      Array.isArray(parsed.weightEntries) && parsed.weightEntries.length > 0
        ? parsed.weightEntries
        : fallback.weightEntries,
  };
}

export function loadState(): AppState {
  if (typeof window === 'undefined') return createInitialState();

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return migrateState(parsed);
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
