import { DEFAULT_SHOPPING_ITEMS } from '../data/nutrition';
import type { AppState, DailyLog, SickModeState } from '../types/app';
import { getDefaultMealPlanForDate, toDateKey } from './dates';

const STORAGE_KEY = 'forma_pwa_state_v1';

export function createDefaultSickMode(): SickModeState {
  return {
    active: false,
    startedDateKey: null,
    pausedWeekKeys: [],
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
  };
}

export function createInitialState(): AppState {
  const todayKey = toDateKey();
  return {
    version: 2,
    progressionStage: 1,
    soundEnabled: true,
    vibrationEnabled: true,
    keepScreenAwake: true,
    sickMode: createDefaultSickMode(),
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

function normalizeSickMode(raw: unknown): SickModeState {
  if (!raw || typeof raw !== 'object') return createDefaultSickMode();
  const obj = raw as Partial<SickModeState>;
  return {
    active: Boolean(obj.active),
    startedDateKey: typeof obj.startedDateKey === 'string' ? obj.startedDateKey : null,
    pausedWeekKeys: Array.isArray(obj.pausedWeekKeys)
      ? obj.pausedWeekKeys.filter((k): k is string => typeof k === 'string')
      : [],
    rampUpRemaining:
      typeof obj.rampUpRemaining === 'number' && Number.isFinite(obj.rampUpRemaining)
        ? Math.max(0, Math.min(5, Math.round(obj.rampUpRemaining)))
        : 0,
  };
}

/** Безопасная миграция сохранённого состояния (v1 → v2 и старых JSON-бэкапов) без потери данных */
export function migrateState(parsed: Partial<AppState>): AppState {
  const fallback = createInitialState();

  const dailyLogs: Record<string, DailyLog> = {};
  if (parsed.dailyLogs && typeof parsed.dailyLogs === 'object') {
    for (const [dateKey, rawLog] of Object.entries(parsed.dailyLogs)) {
      if (!rawLog || typeof rawLog !== 'object') continue;
      dailyLogs[dateKey] = {
        creatineDone: Boolean(rawLog.creatineDone),
        waterMl: typeof rawLog.waterMl === 'number' ? rawLog.waterMl : 0,
        sleepChecked: Boolean(rawLog.sleepChecked),
        selectedMealPlanId: rawLog.selectedMealPlanId ?? 'classic',
        mealsDone: rawLog.mealsDone && typeof rawLog.mealsDone === 'object' ? rawLog.mealsDone : {},
        planBActive: Boolean(rawLog.planBActive),
        cafeteriaFallback: Boolean(rawLog.cafeteriaFallback),
      };
    }
  }

  return {
    version: 2,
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
    sickMode: normalizeSickMode(parsed.sickMode),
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
