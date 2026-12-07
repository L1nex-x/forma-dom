import { DEFAULT_SHOPPING_ITEMS } from '../data/nutrition';
import type { AppState, DailyLog } from '../types/app';
import { getDefaultMealPlanForDate, toDateKey } from './dates';

const STORAGE_KEY = 'forma_pwa_state_v1';

export function createEmptyDailyLog(date: Date = new Date()): DailyLog {
  return {
    creatineDone: false,
    waterMl: 0,
    sleepChecked: false,
    selectedMealPlanId: getDefaultMealPlanForDate(date),
    mealsDone: {},
    planBActive: false,
  };
}

export function createInitialState(): AppState {
  const todayKey = toDateKey();
  return {
    version: 1,
    progressionStage: 1,
    soundEnabled: true,
    vibrationEnabled: true,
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

export function loadState(): AppState {
  if (typeof window === 'undefined') return createInitialState();

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();

    const parsed = JSON.parse(raw) as Partial<AppState>;
    const fallback = createInitialState();

    return {
      version: 1,
      progressionStage:
        parsed.progressionStage === 1 ||
        parsed.progressionStage === 2 ||
        parsed.progressionStage === 3 ||
        parsed.progressionStage === 4
          ? parsed.progressionStage
          : 1,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      vibrationEnabled:
        typeof parsed.vibrationEnabled === 'boolean' ? parsed.vibrationEnabled : true,
      dailyLogs:
        parsed.dailyLogs && typeof parsed.dailyLogs === 'object'
          ? parsed.dailyLogs
          : fallback.dailyLogs,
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
    const base = createInitialState();
    const merged: AppState = {
      version: 1,
      progressionStage:
        parsed.progressionStage === 1 ||
        parsed.progressionStage === 2 ||
        parsed.progressionStage === 3 ||
        parsed.progressionStage === 4
          ? parsed.progressionStage
          : 1,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      vibrationEnabled:
        typeof parsed.vibrationEnabled === 'boolean' ? parsed.vibrationEnabled : true,
      dailyLogs: parsed.dailyLogs,
      activeSession: parsed.activeSession ?? null,
      workoutHistory: parsed.workoutHistory,
      shoppingItems:
        Array.isArray(parsed.shoppingItems) && parsed.shoppingItems.length > 0
          ? parsed.shoppingItems
          : base.shoppingItems,
      weightEntries:
        Array.isArray(parsed.weightEntries) && parsed.weightEntries.length > 0
          ? parsed.weightEntries
          : base.weightEntries,
    };
    return { state: merged };
  } catch {
    return { error: 'Не удалось прочитать JSON-файл. Проверь, что он не повреждён.' };
  }
}
