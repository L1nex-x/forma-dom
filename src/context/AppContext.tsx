import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CAFETERIA_CATALOG, computeCafeteriaMacros } from '../data/cafeteria';
import { getExerciseById } from '../data/exercises';
import { getFoodById } from '../data/foodDatabase';
import { DEFAULT_DISLIKED_FOODS } from '../data/nutrition';
import { WORKOUT_PLANS } from '../data/workouts';
import {
  invalidateParticlePalette,
  setParticleMotionIntensity,
} from '../design-system/ParticleLayer';
import { syncSystemThemeBar } from '../storage/native';
import {
  createDefaultProfile,
  createDeferredSaver,
  createEmptyDailyLog,
  createInitialState,
  loadState,
  saveState,
} from '../storage/storage';
import type {
  AccentId,
  ActiveWorkoutSession,
  AppState,
  BodyMeasurementEntry,
  CafeteriaLogEntry,
  ColorMode,
  CompletedWorkoutLog,
  DailyLog,
  DensityMode,
  Exercise,
  FontSizeMode,
  FreeFoodEntry,
  MealPlanId,
  MotionIntensity,
  RecipeShoppingEntry,
  SetLog,
  ShoppingCategory,
  ThemeId,
  TipPreferences,
  UserProfile,
  WorkoutId,
  WorkoutSummaryData,
} from '../types/app';
import { getDateKeysBetween, getIsoWeeksBetween, toDateKey } from '../utils/dates';
import { playMilestoneFeedback, playSoftTick } from '../utils/feedback';
import { computeFoodMacros } from '../utils/foodParser';
import {
  buildWorkoutSummary,
  getEffectiveSetCount,
  getExerciseHistory,
  resolveWorkoutExercises,
} from '../utils/workoutStats';

interface AppContextValue {
  state: AppState;
  todayKey: string;
  todayLog: DailyLog;
  // Чек-лист дня и заметки
  toggleCreatine: () => void;
  addWater: (ml: number) => void;
  resetWater: () => void;
  toggleSleep: () => void;
  togglePlanB: () => void;
  toggleCafeteriaFallback: () => void;
  setDayNote: (dateKey: string, note: string) => void;
  // Режим болезни и мягкое вкатывание
  toggleSickMode: (enableRampUpOnExit?: boolean) => void;
  setRampUpRemaining: (count: number) => void;
  // Питание и столовая
  setMealPlan: (planId: MealPlanId) => void;
  toggleMealDone: (mealId: string) => void;
  addCafeteriaEntry: (entry: Omit<CafeteriaLogEntry, 'id'>) => void;
  updateCafeteriaEntryGrams: (entryId: string, grams: number) => void;
  removeCafeteriaEntry: (entryId: string) => void;
  clearTodayCafeteria: () => void;
  addFreeFoodEntries: (entries: Omit<FreeFoodEntry, 'id'>[]) => void;
  updateFreeFoodEntryGrams: (entryId: string, grams: number) => void;
  removeFreeFoodEntry: (entryId: string) => void;
  clearTodayFreeFood: () => void;
  addDislikedFood: (food: string) => void;
  removeDislikedFood: (food: string) => void;
  resetDislikedFoods: () => void;
  // Тренировка, замены и пользовательские упражнения
  startWorkout: (workoutId: WorkoutId, forceRampUp?: boolean) => void;
  swapExerciseInWorkout: (
    workoutId: WorkoutId,
    slotIndex: number,
    newExerciseId: string,
    saveForFuture: boolean,
  ) => void;
  resetWorkoutOverrides: (workoutId: WorkoutId) => void;
  addCustomExercise: (draft: Omit<Exercise, 'id' | 'isCustom'>) => Exercise;
  toggleWarmupItem: (itemId: string) => void;
  updateSet: (exerciseId: string, setIndex: number, patch: Partial<SetLog>) => void;
  toggleSetComplete: (exerciseId: string, setIndex: number) => boolean;
  copyLastWorkoutForExercise: (exerciseId: string) => boolean;
  finishWorkout: () => WorkoutSummaryData | null;
  cancelActiveWorkout: () => void;
  setProgressionStage: (stage: 1 | 2 | 3 | 4) => void;
  // Список покупок
  toggleShoppingItem: (id: string) => void;
  addShoppingItem: (category: ShoppingCategory, name: string, note?: string) => void;
  addRecipeIngredientsToShopping: (entries: RecipeShoppingEntry[]) => {
    added: number;
    unchecked: number;
  };
  removeShoppingItem: (id: string) => void;
  resetShoppingChecks: () => void;
  // Вес и показатели профиля
  addWeightEntry: (kg: number, dateKey?: string, note?: string) => void;
  removeWeightEntry: (id: string) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  resetProfile: () => void;
  addBodyMeasurement: (entry: Omit<BodyMeasurementEntry, 'id'>) => void;
  removeBodyMeasurement: (id: string) => void;
  // Внешний вид, подсказки и системные настройки
  setTheme: (theme: ThemeId) => void;
  setAccent: (accent: AccentId) => void;
  setColorMode: (mode: ColorMode) => void;
  setMotionIntensity: (mode: MotionIntensity) => void;
  toggleCalmMotion: () => void;
  setDensity: (density: DensityMode) => void;
  setFontSize: (fontSize: FontSizeMode) => void;
  toggleTip: (key: keyof TipPreferences) => void;
  toggleSound: () => void;
  toggleVibration: () => void;
  toggleKeepScreenAwake: () => void;
  importState: (nextState: AppState) => void;
  resetAllData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function makeInitialSetsForExercises(
  exercises: Exercise[],
  history: CompletedWorkoutLog[],
  isRampUp: boolean,
): Record<string, SetLog[]> {
  const sets: Record<string, SetLog[]> = {};
  for (const ex of exercises) {
    const prevList = getExerciseHistory(history, ex.id, 1);
    const prevSets = prevList[0]?.sets;
    const targetSets = getEffectiveSetCount(ex.sets, isRampUp);
    sets[ex.id] = Array.from({ length: targetSets }, (_, idx) => {
      const prev = prevSets?.[idx] ?? prevSets?.[prevSets.length - 1];
      return {
        reps: prev ? prev.reps : ex.defaultReps,
        load: prev?.load || ex.defaultLoad,
        completed: false,
      };
    });
  }
  return sets;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadState());
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  const saverRef = useRef<ReturnType<typeof createDeferredSaver> | null>(null);
  if (!saverRef.current) {
    saverRef.current = createDeferredSaver(450);
  }
  const isFirstRenderRef = useRef(true);

  const todayKey = toDateKey();

  // Синхронизация темы, акцента, живых цветов, спокойных анимаций, плотности, шрифта и статус-бара Android
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = state.appearance.theme;
    root.dataset.accent = state.appearance.accent;
    root.dataset.colorMode = state.appearance.colorMode;
    root.dataset.motion = state.appearance.motionIntensity;
    setParticleMotionIntensity(state.appearance.motionIntensity);
    invalidateParticlePalette();
    root.dataset.density = state.appearance.density;
    root.dataset.fontSize = state.appearance.fontSize;
    void syncSystemThemeBar(state.appearance.theme);
  }, [state.appearance]);

  // Неблокирующее сохранение состояния
  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    saverRef.current?.schedule(state);
  }, [state]);

  // Мгновенный сброс при сворачивании/закрытии
  useEffect(() => {
    const flushNow = () => saverRef.current?.flush();
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', handleVisibility);
      flushNow();
    };
  }, []);

  const todayLog = useMemo<DailyLog>(() => {
    return state.dailyLogs[todayKey] ?? createEmptyDailyLog();
  }, [state.dailyLogs, todayKey]);

  const updateDayLog = useCallback((dateKey: string, updater: (prev: DailyLog) => DailyLog) => {
    setState((prev) => {
      const current = prev.dailyLogs[dateKey] ?? createEmptyDailyLog();
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [dateKey]: updater(current),
        },
      };
    });
  }, []);

  const updateTodayLog = useCallback(
    (updater: (prev: DailyLog) => DailyLog) => updateDayLog(todayKey, updater),
    [todayKey, updateDayLog],
  );

  const toggleCreatine = useCallback(() => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    updateTodayLog((log) => ({ ...log, creatineDone: !log.creatineDone }));
  }, [updateTodayLog]);

  const addWater = useCallback(
    (ml: number) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      updateTodayLog((log) => ({
        ...log,
        waterMl: Math.max(0, Math.min(4500, log.waterMl + ml)),
      }));
    },
    [updateTodayLog],
  );

  const resetWater = useCallback(() => {
    updateTodayLog((log) => ({ ...log, waterMl: 0 }));
  }, [updateTodayLog]);

  const toggleSleep = useCallback(() => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    updateTodayLog((log) => ({ ...log, sleepChecked: !log.sleepChecked }));
  }, [updateTodayLog]);

  const togglePlanB = useCallback(() => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    updateTodayLog((log) => ({ ...log, planBActive: !log.planBActive }));
  }, [updateTodayLog]);

  const toggleCafeteriaFallback = useCallback(() => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    updateTodayLog((log) => ({ ...log, cafeteriaFallback: !log.cafeteriaFallback }));
  }, [updateTodayLog]);

  const setDayNote = useCallback(
    (dateKey: string, note: string) => {
      updateDayLog(dateKey, (log) => ({ ...log, note: note.slice(0, 280) }));
    },
    [updateDayLog],
  );

  const toggleSickMode = useCallback(
    (enableRampUpOnExit = true) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      setState((prev) => {
        if (!prev.sickMode.active) {
          const nextSickDates = Array.from(new Set([...prev.sickMode.sickDateKeys, todayKey]));
          const existingDay = prev.dailyLogs[todayKey] ?? createEmptyDailyLog();
          return {
            ...prev,
            sickMode: {
              ...prev.sickMode,
              active: true,
              startedDateKey: todayKey,
              sickDateKeys: nextSickDates,
            },
            dailyLogs: {
              ...prev.dailyLogs,
              [todayKey]: { ...existingDay, sickDay: true },
            },
          };
        }

        const startKey = prev.sickMode.startedDateKey ?? todayKey;
        const weeksToFreeze = getIsoWeeksBetween(startKey, todayKey);
        const datesToMark = getDateKeysBetween(startKey, todayKey);
        const mergedWeeks = Array.from(
          new Set([...prev.sickMode.pausedWeekKeys, ...weeksToFreeze]),
        );
        const mergedDates = Array.from(new Set([...prev.sickMode.sickDateKeys, ...datesToMark]));

        return {
          ...prev,
          sickMode: {
            active: false,
            startedDateKey: null,
            pausedWeekKeys: mergedWeeks,
            sickDateKeys: mergedDates,
            rampUpRemaining: enableRampUpOnExit ? 2 : 0,
          },
        };
      });
    },
    [todayKey],
  );

  const setRampUpRemaining = useCallback((count: number) => {
    const safe = Math.max(0, Math.min(3, Math.round(count)));
    setState((prev) => ({
      ...prev,
      sickMode: {
        ...prev.sickMode,
        rampUpRemaining: safe,
      },
    }));
  }, []);

  const setMealPlan = useCallback(
    (planId: MealPlanId) => {
      updateTodayLog((log) => ({ ...log, selectedMealPlanId: planId }));
    },
    [updateTodayLog],
  );

  const toggleMealDone = useCallback(
    (mealId: string) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      updateTodayLog((log) => ({
        ...log,
        mealsDone: {
          ...log.mealsDone,
          [mealId]: !log.mealsDone[mealId],
        },
      }));
    },
    [updateTodayLog],
  );

  const addCafeteriaEntry = useCallback(
    (entry: Omit<CafeteriaLogEntry, 'id'>) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      updateTodayLog((log) => ({
        ...log,
        cafeteriaEntries: [
          ...log.cafeteriaEntries,
          {
            ...entry,
            id: `caf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          },
        ],
      }));
    },
    [updateTodayLog],
  );

  const updateCafeteriaEntryGrams = useCallback(
    (entryId: string, grams: number) => {
      const safeGrams = Math.max(25, Math.min(800, Math.round(grams)));
      updateTodayLog((log) => ({
        ...log,
        cafeteriaEntries: log.cafeteriaEntries.map((item) => {
          if (item.id !== entryId) return item;
          const catalogItem = item.itemId
            ? CAFETERIA_CATALOG.find((c) => c.id === item.itemId)
            : undefined;
          if (catalogItem) {
            const { kcal, protein } = computeCafeteriaMacros(
              safeGrams,
              catalogItem.kcalPer100g,
              catalogItem.proteinPer100g,
            );
            return { ...item, grams: safeGrams, kcal, protein };
          }
          const ratio = safeGrams / Math.max(10, item.grams);
          return {
            ...item,
            grams: safeGrams,
            kcal: Math.round(item.kcal * ratio),
            protein: Math.round(item.protein * ratio),
          };
        }),
      }));
    },
    [updateTodayLog],
  );

  const removeCafeteriaEntry = useCallback(
    (entryId: string) => {
      updateTodayLog((log) => ({
        ...log,
        cafeteriaEntries: log.cafeteriaEntries.filter((item) => item.id !== entryId),
      }));
    },
    [updateTodayLog],
  );

  const clearTodayCafeteria = useCallback(() => {
    updateTodayLog((log) => ({ ...log, cafeteriaEntries: [] }));
  }, [updateTodayLog]);

  const addFreeFoodEntries = useCallback(
    (entries: Omit<FreeFoodEntry, 'id'>[]) => {
      if (entries.length === 0) return;
      const stamped: FreeFoodEntry[] = entries.map((entry, idx) => ({
        ...entry,
        id: `ff-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      }));
      updateTodayLog((log) => ({
        ...log,
        freeFoodEntries: [...stamped, ...log.freeFoodEntries],
      }));
    },
    [updateTodayLog],
  );

  const updateFreeFoodEntryGrams = useCallback(
    (entryId: string, grams: number) => {
      const safeGrams = Math.max(5, Math.min(2500, Math.round(grams)));
      updateTodayLog((log) => ({
        ...log,
        freeFoodEntries: log.freeFoodEntries.map((item) => {
          if (item.id !== entryId) return item;
          const dbItem = item.foodId ? getFoodById(item.foodId) : undefined;
          const suffix = item.isLiquid ? 'мл' : 'г';
          if (dbItem) {
            const m = computeFoodMacros(dbItem, safeGrams);
            return {
              ...item,
              grams: m.grams,
              unitSummary: `${m.grams} ${suffix}`,
              kcal: m.kcal,
              protein: m.protein,
              fat: m.fat,
              carbs: m.carbs,
            };
          }
          const ratio = safeGrams / Math.max(1, item.grams);
          return {
            ...item,
            grams: safeGrams,
            unitSummary: `${safeGrams} ${suffix}`,
            kcal: Math.round(item.kcal * ratio),
            protein: Math.round(item.protein * ratio),
            fat: Math.round(item.fat * ratio),
            carbs: Math.round(item.carbs * ratio),
          };
        }),
      }));
    },
    [updateTodayLog],
  );

  const removeFreeFoodEntry = useCallback(
    (entryId: string) => {
      updateTodayLog((log) => ({
        ...log,
        freeFoodEntries: log.freeFoodEntries.filter((item) => item.id !== entryId),
      }));
    },
    [updateTodayLog],
  );

  const clearTodayFreeFood = useCallback(() => {
    updateTodayLog((log) => ({ ...log, freeFoodEntries: [] }));
  }, [updateTodayLog]);

  const addDislikedFood = useCallback((food: string) => {
    const normalized = food.trim().toLowerCase();
    if (!normalized) return;
    setState((prev) => {
      if (prev.dislikedFoods.includes(normalized)) return prev;
      return {
        ...prev,
        dislikedFoods: [...prev.dislikedFoods, normalized],
      };
    });
  }, []);

  const removeDislikedFood = useCallback((food: string) => {
    const normalized = food.trim().toLowerCase();
    setState((prev) => ({
      ...prev,
      dislikedFoods: prev.dislikedFoods.filter((item) => item !== normalized),
    }));
  }, []);

  const resetDislikedFoods = useCallback(() => {
    setState((prev) => ({
      ...prev,
      dislikedFoods: [...DEFAULT_DISLIKED_FOODS],
    }));
  }, []);

  const startWorkout = useCallback(
    (workoutId: WorkoutId, forceRampUp?: boolean) => {
      setState((prev) => {
        if (prev.activeSession && prev.activeSession.workoutId === workoutId) {
          return prev;
        }
        const isRampUp =
          forceRampUp !== undefined
            ? forceRampUp
            : prev.sickMode.rampUpRemaining > 0 && workoutId !== 'planB';

        const exercises = resolveWorkoutExercises(
          workoutId,
          prev.workoutOverrides,
          prev.customExercises,
        );

        const session: ActiveWorkoutSession = {
          dateKey: todayKey,
          workoutId,
          warmupDone: [],
          exerciseIds: exercises.map((ex) => ex.id),
          sets: makeInitialSetsForExercises(exercises, prev.workoutHistory, isRampUp),
          startedAt: new Date().toISOString(),
          isRampUp,
        };
        return { ...prev, activeSession: session };
      });
    },
    [todayKey],
  );

  const swapExerciseInWorkout = useCallback(
    (workoutId: WorkoutId, slotIndex: number, newExerciseId: string, saveForFuture: boolean) => {
      setState((prev) => {
        const plan = WORKOUT_PLANS[workoutId];
        const baseId = plan.exerciseIds[slotIndex];
        const newEx = getExerciseById(newExerciseId, prev.customExercises);
        if (!baseId || !newEx) return prev;

        const nextOverrides = { ...prev.workoutOverrides };
        if (saveForFuture) {
          const planOverrides = { ...(nextOverrides[workoutId] ?? {}) };
          if (newExerciseId === baseId) {
            delete planOverrides[baseId];
          } else {
            planOverrides[baseId] = newExerciseId;
          }
          nextOverrides[workoutId] = planOverrides;
        }

        let nextSession = prev.activeSession;
        if (nextSession && nextSession.workoutId === workoutId) {
          const currentIds =
            nextSession.exerciseIds ??
            resolveWorkoutExercises(workoutId, prev.workoutOverrides, prev.customExercises).map(
              (e) => e.id,
            );
          const updatedIds = [...currentIds];
          updatedIds[slotIndex] = newExerciseId;

          const nextSets = { ...nextSession.sets };
          if (!nextSets[newExerciseId]) {
            const generated = makeInitialSetsForExercises(
              [newEx],
              prev.workoutHistory,
              Boolean(nextSession.isRampUp),
            );
            nextSets[newExerciseId] = generated[newExerciseId];
          }

          nextSession = {
            ...nextSession,
            exerciseIds: updatedIds,
            sets: nextSets,
          };
        }

        return {
          ...prev,
          workoutOverrides: nextOverrides,
          activeSession: nextSession,
        };
      });
    },
    [],
  );

  const resetWorkoutOverrides = useCallback((workoutId: WorkoutId) => {
    setState((prev) => {
      const nextOverrides = { ...prev.workoutOverrides };
      delete nextOverrides[workoutId];

      let nextSession = prev.activeSession;
      if (nextSession && nextSession.workoutId === workoutId) {
        const defaultExercises = resolveWorkoutExercises(workoutId, {}, prev.customExercises);
        nextSession = {
          ...nextSession,
          exerciseIds: defaultExercises.map((e) => e.id),
          sets: makeInitialSetsForExercises(
            defaultExercises,
            prev.workoutHistory,
            Boolean(nextSession.isRampUp),
          ),
        };
      }

      return {
        ...prev,
        workoutOverrides: nextOverrides,
        activeSession: nextSession,
      };
    });
  }, []);

  const addCustomExercise = useCallback((draft: Omit<Exercise, 'id' | 'isCustom'>): Exercise => {
    const created: Exercise = {
      ...draft,
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isCustom: true,
    };
    setState((prev) => ({
      ...prev,
      customExercises: [...prev.customExercises, created],
    }));
    return created;
  }, []);

  const toggleWarmupItem = useCallback((itemId: string) => {
    setState((prev) => {
      if (!prev.activeSession) return prev;
      const exists = prev.activeSession.warmupDone.includes(itemId);
      const nextWarmup = exists
        ? prev.activeSession.warmupDone.filter((id) => id !== itemId)
        : [...prev.activeSession.warmupDone, itemId];
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          warmupDone: nextWarmup,
        },
      };
    });
  }, []);

  const updateSet = useCallback((exerciseId: string, setIndex: number, patch: Partial<SetLog>) => {
    setState((prev) => {
      if (!prev.activeSession) return prev;
      const currentList = prev.activeSession.sets[exerciseId];
      if (!currentList?.[setIndex]) return prev;
      const nextList = currentList.map((item, idx) =>
        idx === setIndex ? { ...item, ...patch } : item,
      );
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          sets: {
            ...prev.activeSession.sets,
            [exerciseId]: nextList,
          },
        },
      };
    });
  }, []);

  const toggleSetComplete = useCallback((exerciseId: string, setIndex: number): boolean => {
    const snap = stateRef.current;
    const session = snap.activeSession;
    const currentList = session?.sets[exerciseId];
    if (!session || !currentList?.[setIndex]) return false;

    const nowCompleted = !currentList[setIndex].completed;
    const allCompletedAfter =
      nowCompleted && currentList.every((item, idx) => (idx === setIndex ? true : item.completed));

    setState((prev) => {
      if (!prev.activeSession) return prev;
      const list = prev.activeSession.sets[exerciseId];
      if (!list?.[setIndex]) return prev;
      const nextList = list.map((item, idx) =>
        idx === setIndex ? { ...item, completed: nowCompleted } : item,
      );
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          sets: {
            ...prev.activeSession.sets,
            [exerciseId]: nextList,
          },
        },
      };
    });

    if (allCompletedAfter) {
      playMilestoneFeedback(snap.soundEnabled, snap.vibrationEnabled);
    } else if (nowCompleted) {
      playSoftTick(snap.soundEnabled, snap.vibrationEnabled);
    }

    return nowCompleted;
  }, []);

  const copyLastWorkoutForExercise = useCallback((exerciseId: string): boolean => {
    const snap = stateRef.current;
    if (!snap.activeSession) return false;
    const prevEntries = getExerciseHistory(snap.workoutHistory, exerciseId, 1);
    const prevSets = prevEntries[0]?.sets;
    if (!prevSets || prevSets.length === 0) return false;

    playSoftTick(snap.soundEnabled, snap.vibrationEnabled);

    setState((prev) => {
      if (!prev.activeSession) return prev;
      const currentList = prev.activeSession.sets[exerciseId];
      if (!currentList) return prev;
      const nextList = currentList.map((item, idx) => {
        const src = prevSets[idx] ?? prevSets[prevSets.length - 1];
        return {
          ...item,
          reps: src.reps,
          load: src.load || item.load,
        };
      });
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          sets: {
            ...prev.activeSession.sets,
            [exerciseId]: nextList,
          },
        },
      };
    });
    return true;
  }, []);

  const finishWorkout = useCallback((): WorkoutSummaryData | null => {
    const snap = stateRef.current;
    const session = snap.activeSession;
    if (!session) return null;

    const totalSetsDone = Object.values(session.sets).reduce(
      (sum, list) => sum + list.filter((s) => s.completed).length,
      0,
    );
    if (totalSetsDone === 0) return null;

    const plan = WORKOUT_PLANS[session.workoutId];
    const exercises = resolveWorkoutExercises(
      session.workoutId,
      snap.workoutOverrides,
      snap.customExercises,
      session.exerciseIds,
    );
    const summary = buildWorkoutSummary(session, plan, exercises, snap.workoutHistory);

    const log: CompletedWorkoutLog = {
      id: `${session.dateKey}-${session.workoutId}-${Date.now()}`,
      dateKey: session.dateKey,
      workoutId: session.workoutId,
      isPlanB: session.workoutId === 'planB',
      isRampUp: Boolean(session.isRampUp),
      durationMinutes: summary.durationMinutes,
      completedAt: new Date().toISOString(),
      totalSetsDone,
      exerciseIds: exercises.map((ex) => ex.id),
      exercises: session.sets,
    };

    playMilestoneFeedback(snap.soundEnabled, snap.vibrationEnabled);

    setState((prev) => {
      const nextRampUp =
        session.isRampUp && prev.sickMode.rampUpRemaining > 0
          ? prev.sickMode.rampUpRemaining - 1
          : prev.sickMode.rampUpRemaining;

      return {
        ...prev,
        sickMode: {
          ...prev.sickMode,
          rampUpRemaining: nextRampUp,
        },
        workoutHistory: [log, ...prev.workoutHistory],
        activeSession: null,
      };
    });

    return summary;
  }, []);

  const cancelActiveWorkout = useCallback(() => {
    setState((prev) => ({ ...prev, activeSession: null }));
  }, []);

  const setProgressionStage = useCallback((stage: 1 | 2 | 3 | 4) => {
    setState((prev) => ({ ...prev, progressionStage: stage }));
  }, []);

  const toggleShoppingItem = useCallback((id: string) => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    setState((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item,
      ),
    }));
  }, []);

  const addShoppingItem = useCallback((category: ShoppingCategory, name: string, note?: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      shoppingItems: [
        ...prev.shoppingItems,
        {
          id: `custom-${Date.now()}`,
          category,
          name: trimmed,
          note: note?.trim() || undefined,
          checked: false,
          isCustom: true,
        },
      ],
    }));
  }, []);

  const addRecipeIngredientsToShopping = useCallback(
    (entries: RecipeShoppingEntry[]): { added: number; unchecked: number } => {
      const snap = stateRef.current;
      let added = 0;
      let unchecked = 0;

      const existingMap = new Map(
        snap.shoppingItems.map((item) => [item.name.trim().toLowerCase(), item]),
      );
      for (const entry of entries) {
        const key = entry.name.trim().toLowerCase();
        const found = existingMap.get(key);
        if (found) {
          if (found.checked) unchecked += 1;
        } else {
          added += 1;
        }
      }

      playSoftTick(snap.soundEnabled, snap.vibrationEnabled);

      setState((prev) => {
        const nextItems = prev.shoppingItems.map((item) => ({ ...item }));
        for (const entry of entries) {
          const key = entry.name.trim().toLowerCase();
          const idx = nextItems.findIndex((item) => item.name.trim().toLowerCase() === key);
          if (idx >= 0) {
            if (nextItems[idx].checked) {
              nextItems[idx] = { ...nextItems[idx], checked: false };
            }
          } else {
            nextItems.push({
              id: `recipe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              category: entry.category,
              name: entry.name,
              checked: false,
              isCustom: true,
            });
          }
        }
        return { ...prev, shoppingItems: nextItems };
      });

      return { added, unchecked };
    },
    [],
  );

  const removeShoppingItem = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.filter((item) => item.id !== id),
    }));
  }, []);

  const resetShoppingChecks = useCallback(() => {
    setState((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.map((item) => ({ ...item, checked: false })),
    }));
  }, []);

  const addWeightEntry = useCallback(
    (kg: number, dateKey: string = todayKey, note?: string) => {
      if (!Number.isFinite(kg) || kg < 30 || kg > 160) return;
      const rounded = Math.round(kg * 10) / 10;
      setState((prev) => {
        const filtered = prev.weightEntries.filter((e) => e.dateKey !== dateKey);
        const nextEntries = [
          ...filtered,
          {
            id: `w-${dateKey}-${Date.now()}`,
            dateKey,
            kg: rounded,
            note: note?.trim() || undefined,
          },
        ].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
        return { ...prev, weightEntries: nextEntries };
      });
    },
    [todayKey],
  );

  const removeWeightEntry = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      weightEntries: prev.weightEntries.filter((e) => e.id !== id),
    }));
  }, []);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        ...patch,
      },
    }));
  }, []);

  const resetProfile = useCallback(() => {
    setState((prev) => ({
      ...prev,
      profile: createDefaultProfile(prev.profile.startDateKey || todayKey),
    }));
  }, [todayKey]);

  const addBodyMeasurement = useCallback((entry: Omit<BodyMeasurementEntry, 'id'>) => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    setState((prev) => {
      const filtered = prev.bodyMeasurements.filter((m) => m.dateKey !== entry.dateKey);
      const next = [
        ...filtered,
        {
          ...entry,
          id: `bm-${entry.dateKey}-${Date.now()}`,
        },
      ].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
      return { ...prev, bodyMeasurements: next };
    });
  }, []);

  const removeBodyMeasurement = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      bodyMeasurements: prev.bodyMeasurements.filter((m) => m.id !== id),
    }));
  }, []);

  const setTheme = useCallback((theme: ThemeId) => {
    setState((prev) => ({
      ...prev,
      appearance: { ...prev.appearance, theme },
    }));
  }, []);

  const setAccent = useCallback((accent: AccentId) => {
    setState((prev) => ({
      ...prev,
      appearance: { ...prev.appearance, accent },
    }));
  }, []);

  const setColorMode = useCallback((colorMode: ColorMode) => {
    setState((prev) => ({
      ...prev,
      appearance: { ...prev.appearance, colorMode },
    }));
  }, []);

  const setMotionIntensity = useCallback((motionIntensity: MotionIntensity) => {
    setState((prev) => ({
      ...prev,
      appearance: {
        ...prev.appearance,
        motionIntensity,
        calmMotion: motionIntensity === 'calm',
      },
    }));
  }, []);

  const toggleCalmMotion = useCallback(() => {
    setState((prev) => {
      const next: MotionIntensity = prev.appearance.motionIntensity === 'calm' ? 'max' : 'calm';
      return {
        ...prev,
        appearance: {
          ...prev.appearance,
          motionIntensity: next,
          calmMotion: next === 'calm',
        },
      };
    });
  }, []);

  const setDensity = useCallback((density: DensityMode) => {
    setState((prev) => ({
      ...prev,
      appearance: { ...prev.appearance, density },
    }));
  }, []);

  const setFontSize = useCallback((fontSize: FontSizeMode) => {
    setState((prev) => ({
      ...prev,
      appearance: { ...prev.appearance, fontSize },
    }));
  }, []);

  const toggleTip = useCallback((key: keyof TipPreferences) => {
    setState((prev) => ({
      ...prev,
      tips: {
        ...prev.tips,
        [key]: !prev.tips[key],
      },
    }));
  }, []);

  const toggleSound = useCallback(() => {
    setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const toggleVibration = useCallback(() => {
    setState((prev) => ({ ...prev, vibrationEnabled: !prev.vibrationEnabled }));
  }, []);

  const toggleKeepScreenAwake = useCallback(() => {
    setState((prev) => ({ ...prev, keepScreenAwake: !prev.keepScreenAwake }));
  }, []);

  const importState = useCallback((nextState: AppState) => {
    saveState(nextState);
    setState(nextState);
  }, []);

  const resetAllData = useCallback(() => {
    const fresh = createInitialState();
    saveState(fresh);
    setState(fresh);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      todayKey,
      todayLog,
      toggleCreatine,
      addWater,
      resetWater,
      toggleSleep,
      togglePlanB,
      toggleCafeteriaFallback,
      setDayNote,
      toggleSickMode,
      setRampUpRemaining,
      setMealPlan,
      toggleMealDone,
      addCafeteriaEntry,
      updateCafeteriaEntryGrams,
      removeCafeteriaEntry,
      clearTodayCafeteria,
      addFreeFoodEntries,
      updateFreeFoodEntryGrams,
      removeFreeFoodEntry,
      clearTodayFreeFood,
      addDislikedFood,
      removeDislikedFood,
      resetDislikedFoods,
      startWorkout,
      swapExerciseInWorkout,
      resetWorkoutOverrides,
      addCustomExercise,
      toggleWarmupItem,
      updateSet,
      toggleSetComplete,
      copyLastWorkoutForExercise,
      finishWorkout,
      cancelActiveWorkout,
      setProgressionStage,
      toggleShoppingItem,
      addShoppingItem,
      addRecipeIngredientsToShopping,
      removeShoppingItem,
      resetShoppingChecks,
      addWeightEntry,
      removeWeightEntry,
      updateProfile,
      resetProfile,
      addBodyMeasurement,
      removeBodyMeasurement,
      setTheme,
      setAccent,
      setColorMode,
      setMotionIntensity,
      toggleCalmMotion,
      setDensity,
      setFontSize,
      toggleTip,
      toggleSound,
      toggleVibration,
      toggleKeepScreenAwake,
      importState,
      resetAllData,
    }),
    [
      state,
      todayKey,
      todayLog,
      toggleCreatine,
      addWater,
      resetWater,
      toggleSleep,
      togglePlanB,
      toggleCafeteriaFallback,
      setDayNote,
      toggleSickMode,
      setRampUpRemaining,
      setMealPlan,
      toggleMealDone,
      addCafeteriaEntry,
      updateCafeteriaEntryGrams,
      removeCafeteriaEntry,
      clearTodayCafeteria,
      addFreeFoodEntries,
      updateFreeFoodEntryGrams,
      removeFreeFoodEntry,
      clearTodayFreeFood,
      addDislikedFood,
      removeDislikedFood,
      resetDislikedFoods,
      startWorkout,
      swapExerciseInWorkout,
      resetWorkoutOverrides,
      addCustomExercise,
      toggleWarmupItem,
      updateSet,
      toggleSetComplete,
      copyLastWorkoutForExercise,
      finishWorkout,
      cancelActiveWorkout,
      setProgressionStage,
      toggleShoppingItem,
      addShoppingItem,
      addRecipeIngredientsToShopping,
      removeShoppingItem,
      resetShoppingChecks,
      addWeightEntry,
      removeWeightEntry,
      updateProfile,
      resetProfile,
      addBodyMeasurement,
      removeBodyMeasurement,
      setTheme,
      setAccent,
      setColorMode,
      setMotionIntensity,
      toggleCalmMotion,
      setDensity,
      setFontSize,
      toggleTip,
      toggleSound,
      toggleVibration,
      toggleKeepScreenAwake,
      importState,
      resetAllData,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp должен использоваться внутри AppProvider');
  }
  return ctx;
}
