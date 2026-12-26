import {
  createContext,
  type ReactNode,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getExerciseById } from '../data/exercises';
import { getFoodById } from '../data/foodDatabase';
import { DEFAULT_DISLIKED_FOODS } from '../data/nutrition';
import { WORKOUT_PLANS } from '../data/workouts';
import {
  invalidateParticlePalette,
  setParticleMotionIntensity,
} from '../design-system/ParticleLayer';
import { registerNativeAppResumeHandler, syncSystemThemeBar } from '../storage/native';
import {
  archiveStaleActiveSession,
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
  ColorMode,
  CompletedWorkoutLog,
  CustomWorkoutTemplate,
  DailyLog,
  DensityMode,
  EffortRating,
  EquipmentItem,
  Exercise,
  FontSizeMode,
  FreeFoodEntry,
  GeneratedProgram,
  LevelUpRecord,
  MealCombo,
  MealComboItem,
  MealPlanId,
  MotionIntensity,
  PlannedExerciseTarget,
  RestTimerSettings,
  SavedFoodTemplate,
  SessionEffortRating,
  SetLog,
  SleepInputMethod,
  SupplementColor,
  SupplementItem,
  SupplementTiming,
  ThemeId,
  TipPreferences,
  UserProfile,
  WorkoutId,
  WorkoutSummaryData,
} from '../types/app';
import {
  applyAutoNormsToProfile,
  computeAutoCreatineGrams,
  computeAutoWaterNorm,
  getLatestWeightKg,
} from '../utils/autoNorms';
import { applyThemeColorHarmony, normalizeHex } from '../utils/colorMath';
import {
  getDateKeysBetween,
  getIsoWeeksBetween,
  isActiveSessionFromToday,
  parseDateKey,
  toDateKey,
} from '../utils/dates';
import { playMilestoneFeedback, playSoftTick } from '../utils/feedback';
import { computeFoodMacros } from '../utils/foodParser';
import { computeFoodItemsHydration, rollbackWaterMl } from '../utils/hydration';
import {
  computeAdaptationStatus,
  computeExerciseProgression,
  computeWorkoutSessionDirective,
  inferSessionEffortFromExercises,
} from '../utils/progressionEngine';
import {
  addNapToSleepLog,
  buildSleepLog,
  removeNapFromSleepLog,
  updateNapInSleepLog,
} from '../utils/sleep';
import { computeWeeklyMuscleVolume } from '../utils/weeklyAnalytics';
import {
  buildWorkoutSummary,
  getExerciseHistory,
  resolveWorkoutExercises,
} from '../utils/workoutStats';

interface AppContextValue {
  state: AppState;
  todayKey: string;
  todayLog: DailyLog;
  syncTodayKey: () => string;
  // Чек-лист дня, добавки, сон и заметки
  toggleCreatine: () => void;
  toggleSupplementDone: (supplementId: string) => boolean;
  toggleSupplementEnabled: (supplementId: string) => void;
  addCustomSupplement: (draft: {
    name: string;
    dose: string;
    timing: SupplementTiming;
    color: SupplementColor;
  }) => SupplementItem | null;
  removeCustomSupplement: (supplementId: string) => void;
  addWater: (ml: number) => void;
  setWater: (ml: number) => void;
  resetWater: () => void;
  toggleSleep: () => void;
  setTodaySleep: (
    bedTime: string,
    wakeTime: string,
    meta?: { targetMinutes?: number; inputMethod?: SleepInputMethod },
  ) => void;
  addTodaySleepNap: (durationMinutes: number) => void;
  updateTodaySleepNap: (napId: string, durationMinutes: number) => void;
  removeTodaySleepNap: (napId: string) => void;
  clearTodaySleep: () => void;
  togglePlanB: () => void;
  setDayNote: (dateKey: string, note: string) => void;
  // Режим болезни и мягкое вкатывание
  toggleSickMode: (enableRampUpOnExit?: boolean) => void;
  setRampUpRemaining: (count: number) => void;
  // Питание (рационы, текст, фото-сканер, нелюбимое, избранное)
  setMealPlan: (planId: MealPlanId) => void;
  toggleMealDone: (mealId: string) => void;
  addFreeFoodEntries: (entries: Omit<FreeFoodEntry, 'id'>[]) => void;
  updateFreeFoodEntryGrams: (entryId: string, grams: number) => void;
  removeFreeFoodEntry: (entryId: string) => void;
  clearTodayFreeFood: () => void;
  toggleFavoriteRecipe: (recipeId: string) => void;
  toggleFavoriteFood: (item: Omit<SavedFoodTemplate, 'id'>) => void;
  saveMealCombo: (draft: {
    id?: string;
    name: string;
    items: Omit<MealComboItem, 'id'>[];
  }) => MealCombo | null;
  deleteMealCombo: (comboId: string) => void;
  logMealCombo: (
    comboId: string,
    targetTotalGrams?: number,
    hydrationMlOverride?: number,
  ) => boolean;
  addDislikedFood: (food: string) => void;
  removeDislikedFood: (food: string) => void;
  resetDislikedFoods: () => void;
  // Тренировка, конструктор шаблонов, замены и таймер отдыха
  startWorkout: (workoutId: WorkoutId, forceRampUp?: boolean, forceBaseline?: boolean) => void;
  startCustomWorkout: (templateId: string, forceBaseline?: boolean) => void;
  toggleSessionBaselinePlan: (useBaseline: boolean) => void;
  setCompletedWorkoutEffort: (logId: string, effort: SessionEffortRating) => void;
  saveCustomWorkout: (
    draft: Omit<CustomWorkoutTemplate, 'id' | 'createdAt'> & { id?: string },
  ) => CustomWorkoutTemplate;
  deleteCustomWorkout: (templateId: string) => void;
  swapExerciseInWorkout: (
    workoutId: WorkoutId,
    slotIndex: number,
    newExerciseId: string,
    saveForFuture: boolean,
  ) => void;
  swapExerciseInCustomWorkout: (
    templateId: string,
    slotIndex: number,
    newExerciseId: string,
    saveForFuture: boolean,
  ) => void;
  resetWorkoutOverrides: (workoutId: WorkoutId) => void;
  addCustomExercise: (draft: Omit<Exercise, 'id' | 'isCustom'>) => Exercise;
  updateRestTimerSettings: (patch: Partial<RestTimerSettings>) => void;
  toggleWarmupItem: (itemId: string) => void;
  toggleWarmupSetDone: (exerciseId: string) => void;
  updateSet: (exerciseId: string, setIndex: number, patch: Partial<SetLog>) => void;
  toggleSetComplete: (exerciseId: string, setIndex: number) => boolean;
  setExerciseEffort: (exerciseId: string, effort: EffortRating) => void;
  setDeloadActive: (active: boolean) => void;
  dismissDeloadSuggestion: () => void;
  acceptExerciseLevelUp: (
    workoutId: WorkoutId,
    slotIndex: number,
    fromExerciseId: string,
    toExerciseId: string,
    customWorkoutId?: string,
  ) => void;
  revertExerciseLevelUp: (
    workoutId: WorkoutId,
    slotIndex: number,
    toPrevExerciseId: string,
    customWorkoutId?: string,
  ) => void;
  acceptTemporaryStepDown: (
    workoutId: WorkoutId,
    slotIndex: number,
    easierExerciseId: string,
    customWorkoutId?: string,
  ) => void;
  copyLastWorkoutForExercise: (exerciseId: string) => boolean;
  finishWorkout: () => WorkoutSummaryData | null;
  cancelActiveWorkout: () => void;
  setProgressionStage: (stage: 1 | 2 | 3 | 4) => void;
  // Вес, показатели профиля и коуч калорий
  addWeightEntry: (kg: number, dateKey?: string, note?: string) => void;
  removeWeightEntry: (id: string) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  resetProfile: () => void;
  applyCalorieCoachAdjustment: (deltaKcal: number, deltaProtein: number, reason: string) => void;
  dismissCalorieCoach: () => void;
  addBodyMeasurement: (entry: Omit<BodyMeasurementEntry, 'id'>) => void;
  removeBodyMeasurement: (id: string) => void;
  // Инвентарь, персональная программа и Итог недели (v5.0)
  addEquipmentItem: (item: Omit<EquipmentItem, 'id'>) => EquipmentItem | null;
  updateEquipmentItem: (id: string, patch: Partial<Omit<EquipmentItem, 'id'>>) => void;
  removeEquipmentItem: (id: string) => void;
  applyGeneratedProgram: (program: GeneratedProgram) => void;
  markWeeklyReviewViewed: (weekKey: string) => void;
  // Внешний вид, RGB-акцент, подсказки и системные настройки
  setTheme: (theme: ThemeId) => void;
  setAccent: (accent: AccentId) => void;
  setCustomAccentHex: (hex: string | null) => void;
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

function makeInitialPlanForExercises(
  exercises: Exercise[],
  stateSnapshot: AppState,
  workoutId: WorkoutId,
  options: {
    customWorkoutId?: string;
    isRampUp?: boolean;
    isDeload?: boolean;
    forceBaseline?: boolean;
  } = {},
): {
  sets: Record<string, SetLog[]>;
  plannedTargets: Record<string, PlannedExerciseTarget>;
} {
  const adaptation = computeAdaptationStatus(stateSnapshot);
  const directive = computeWorkoutSessionDirective(workoutId, stateSnapshot, {
    customWorkoutId: options.customWorkoutId,
    isRampUp: options.isRampUp,
    isDeload: options.isDeload,
    forceBaseline: options.forceBaseline,
    adaptation,
  });
  const weeklyVol = computeWeeklyMuscleVolume(
    stateSnapshot.workoutHistory,
    stateSnapshot.customExercises,
    7,
  );
  const weeklyMap = new Map(weeklyVol.map((row) => [row.group, row]));
  const sets: Record<string, SetLog[]> = {};
  const plannedTargets: Record<string, PlannedExerciseTarget> = {};

  for (const ex of exercises) {
    const vol = weeklyMap.get(ex.muscleGroup);
    const advice = computeExerciseProgression(ex, stateSnapshot, {
      isRampUp: options.isRampUp,
      isDeload: options.isDeload,
      forceBaseline: options.forceBaseline,
      sessionDirective: directive,
      weeklyMuscleSets: vol?.sets ?? 0,
      weeklyTargetMax: vol?.targetMax ?? 14,
      adaptation,
    });
    sets[ex.id] = Array.from({ length: advice.targetSets }, () => ({
      reps: advice.targetReps,
      load: advice.targetLoad || ex.defaultLoad,
      completed: false,
    }));
    plannedTargets[ex.id] = {
      targetSets: advice.targetSets,
      targetReps: advice.targetReps,
      targetLoad: advice.targetLoad || ex.defaultLoad,
      targetRestSeconds: advice.targetRestSeconds,
    };
  }
  return { sets, plannedTargets };
}

function makeInitialSetsForExercises(
  exercises: Exercise[],
  stateSnapshot: AppState,
  isRampUp: boolean,
  isDeload = false,
  workoutId: WorkoutId = 'upper1',
  forceBaseline = false,
): Record<string, SetLog[]> {
  return makeInitialPlanForExercises(exercises, stateSnapshot, workoutId, {
    isRampUp,
    isDeload,
    forceBaseline,
  }).sets;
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

  const [todayKey, setTodayKey] = useState<string>(() => toDateKey());

  const syncTodayKey = useCallback((): string => {
    const next = toDateKey();
    setTodayKey((prev) => (prev === next ? prev : next));
    return next;
  }, []);

  // Мягкое обновление календарной даты (0% нагрузки в простое; срабатывает при возврате в приложение, фокусе и смене суток)
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncTodayKey();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', syncTodayKey);
    window.addEventListener('pageshow', syncTodayKey);
    const unsubResume = registerNativeAppResumeHandler(syncTodayKey);
    const timer = window.setInterval(syncTodayKey, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', syncTodayKey);
      window.removeEventListener('pageshow', syncTodayKey);
      unsubResume();
      window.clearInterval(timer);
    };
  }, [syncTodayKey]);

  // При наступлении нового календарного дня автоматически архивируем или очищаем вчерашнюю незавершённую сессию
  useEffect(() => {
    setState((prev) => {
      if (!prev.activeSession || isActiveSessionFromToday(prev.activeSession, todayKey)) {
        return prev;
      }
      const resolved = archiveStaleActiveSession(prev.activeSession, prev.workoutHistory, todayKey);
      if (!resolved.changed) return prev;
      return {
        ...prev,
        activeSession: resolved.activeSession,
        workoutHistory: resolved.workoutHistory,
      };
    });
  }, [todayKey]);

  // Синхронизация темы, пресета/RGB-акцента, живых цветов, анимаций, плотности, шрифта и статус-бара Android
  // Обновляем только реально изменившиеся свойства, чтобы не провоцировать лишние Recalculate Style
  const prevSyncedThemeRef = useRef<ThemeId | null>(null);
  const prevSyncedAccentKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const root = document.documentElement;
    const ap = state.appearance;
    if (root.dataset.theme !== ap.theme) root.dataset.theme = ap.theme;
    if (root.dataset.accent !== ap.accent) root.dataset.accent = ap.accent;
    if (root.dataset.colorMode !== ap.colorMode) root.dataset.colorMode = ap.colorMode;
    if (root.dataset.motion !== ap.motionIntensity) {
      root.dataset.motion = ap.motionIntensity;
      setParticleMotionIntensity(ap.motionIntensity);
    }
    if (root.dataset.density !== ap.density) root.dataset.density = ap.density;
    if (root.dataset.fontSize !== ap.fontSize) root.dataset.fontSize = ap.fontSize;

    const harmonyKey = `${ap.theme}|${ap.accent}|${ap.customAccentHex ?? ''}|${ap.colorMode}`;
    if (prevSyncedAccentKeyRef.current !== harmonyKey) {
      prevSyncedAccentKeyRef.current = harmonyKey;
      applyThemeColorHarmony({
        theme: ap.theme,
        accent: ap.accent,
        customAccentHex: ap.customAccentHex ?? null,
        colorMode: ap.colorMode,
      });
    }
    invalidateParticlePalette();
    if (prevSyncedThemeRef.current !== ap.theme) {
      prevSyncedThemeRef.current = ap.theme;
      void syncSystemThemeBar(ap.theme);
    }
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
    return state.dailyLogs[todayKey] ?? createEmptyDailyLog(parseDateKey(todayKey));
  }, [state.dailyLogs, todayKey]);

  const updateDayLog = useCallback((dateKey: string, updater: (prev: DailyLog) => DailyLog) => {
    setState((prev) => {
      const current = prev.dailyLogs[dateKey] ?? createEmptyDailyLog(parseDateKey(dateKey));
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

  const toggleSupplementDone = useCallback(
    (supplementId: string): boolean => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      const currentLog = stateRef.current.dailyLogs[todayKey] ?? createEmptyDailyLog();
      const wasDone =
        supplementId === 'creatine'
          ? Boolean(currentLog.creatineDone || currentLog.supplementsDone?.creatine)
          : Boolean(currentLog.supplementsDone?.[supplementId]);
      const nextDone = !wasDone;
      updateTodayLog((log) => {
        const nextMap = { ...(log.supplementsDone ?? {}), [supplementId]: nextDone };
        if (!nextDone) delete nextMap[supplementId];
        return {
          ...log,
          supplementsDone: nextMap,
          creatineDone: supplementId === 'creatine' ? nextDone : log.creatineDone,
        };
      });
      return nextDone;
    },
    [todayKey, updateTodayLog],
  );

  const toggleCreatine = useCallback(() => {
    toggleSupplementDone('creatine');
  }, [toggleSupplementDone]);

  const toggleSupplementEnabled = useCallback((supplementId: string) => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    setState((prev) => ({
      ...prev,
      supplements: prev.supplements.map((item) =>
        item.id === supplementId ? { ...item, enabled: !item.enabled } : item,
      ),
    }));
  }, []);

  const addCustomSupplement = useCallback(
    (draft: {
      name: string;
      dose: string;
      timing: SupplementTiming;
      color: SupplementColor;
    }): SupplementItem | null => {
      const name = draft.name.trim().slice(0, 36);
      if (!name) return null;
      const created: SupplementItem = {
        id: `supp-custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name,
        dose: draft.dose.trim().slice(0, 24) || '1 порц.',
        timing: draft.timing,
        color: draft.color,
        enabled: true,
        isCustom: true,
      };
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      setState((prev) => ({
        ...prev,
        supplements: [...prev.supplements, created],
      }));
      return created;
    },
    [],
  );

  const removeCustomSupplement = useCallback((supplementId: string) => {
    setState((prev) => ({
      ...prev,
      supplements: prev.supplements.filter((item) => item.id !== supplementId || !item.isCustom),
    }));
  }, []);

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

  const setWater = useCallback(
    (ml: number) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      const safeMl = Number.isFinite(ml) ? Math.max(0, Math.min(4500, Math.round(ml))) : 0;
      updateTodayLog((log) => ({
        ...log,
        waterMl: safeMl,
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

  const setTodaySleep = useCallback(
    (
      bedTime: string,
      wakeTime: string,
      meta?: { targetMinutes?: number; inputMethod?: SleepInputMethod },
    ) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      updateTodayLog((log) => {
        const sleep = buildSleepLog(bedTime, wakeTime, {
          ...meta,
          naps: log.sleep?.naps,
        });
        return {
          ...log,
          sleep,
          sleepChecked: true,
        };
      });
    },
    [updateTodayLog],
  );

  const addTodaySleepNap = useCallback(
    (durationMinutes: number) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      updateTodayLog((log) => ({
        ...log,
        sleep: addNapToSleepLog(log.sleep, durationMinutes),
        sleepChecked: true,
      }));
    },
    [updateTodayLog],
  );

  const updateTodaySleepNap = useCallback(
    (napId: string, durationMinutes: number) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      updateTodayLog((log) => {
        const nextSleep = updateNapInSleepLog(log.sleep, napId, durationMinutes);
        return {
          ...log,
          sleep: nextSleep,
          sleepChecked: Boolean(nextSleep),
        };
      });
    },
    [updateTodayLog],
  );

  const removeTodaySleepNap = useCallback(
    (napId: string) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      updateTodayLog((log) => {
        const nextSleep = removeNapFromSleepLog(log.sleep, napId);
        return {
          ...log,
          sleep: nextSleep,
          sleepChecked: Boolean(nextSleep),
        };
      });
    },
    [updateTodayLog],
  );

  const clearTodaySleep = useCallback(() => {
    updateTodayLog((log) => ({
      ...log,
      sleep: null,
      sleepChecked: false,
    }));
  }, [updateTodayLog]);

  const togglePlanB = useCallback(() => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    updateTodayLog((log) => ({ ...log, planBActive: !log.planBActive }));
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

  const addFreeFoodEntries = useCallback(
    (entries: Omit<FreeFoodEntry, 'id'>[]) => {
      if (entries.length === 0) return;
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      const stamped: FreeFoodEntry[] = entries.map((entry, idx) => ({
        ...entry,
        hydrationMl:
          typeof entry.hydrationMl === 'number' &&
          Number.isFinite(entry.hydrationMl) &&
          entry.hydrationMl > 0
            ? Math.max(0, Math.min(3000, Math.round(entry.hydrationMl)))
            : undefined,
        id: `ff-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      }));
      const addedHydrationMl = stamped.reduce((sum, item) => sum + (item.hydrationMl ?? 0), 0);
      updateTodayLog((log) => ({
        ...log,
        waterMl:
          addedHydrationMl > 0
            ? Math.max(0, Math.min(4500, log.waterMl + addedHydrationMl))
            : log.waterMl,
        freeFoodEntries: [...stamped, ...log.freeFoodEntries],
      }));
    },
    [updateTodayLog],
  );

  const updateFreeFoodEntryGrams = useCallback(
    (entryId: string, grams: number) => {
      const safeGrams = Math.max(5, Math.min(2500, Math.round(grams)));
      updateTodayLog((log) => {
        let waterDelta = 0;
        const nextEntries = log.freeFoodEntries.map((item) => {
          if (item.id !== entryId) return item;
          const dbItem = item.foodId ? getFoodById(item.foodId) : undefined;
          const suffix = item.isLiquid ? 'мл' : 'г';
          const ratio = safeGrams / Math.max(1, item.grams);
          const nextHydration =
            item.hydrationMl && item.hydrationMl > 0
              ? Math.max(0, Math.min(3000, Math.round(item.hydrationMl * ratio)))
              : undefined;
          if (item.hydrationMl && item.hydrationMl > 0) {
            waterDelta += (nextHydration ?? 0) - item.hydrationMl;
          }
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
              hydrationMl: nextHydration && nextHydration > 0 ? nextHydration : undefined,
            };
          }
          return {
            ...item,
            grams: safeGrams,
            unitSummary: `${safeGrams} ${suffix}`,
            kcal: Math.round(item.kcal * ratio),
            protein: Math.round(item.protein * ratio),
            fat: Math.round(item.fat * ratio),
            carbs: Math.round(item.carbs * ratio),
            hydrationMl: nextHydration && nextHydration > 0 ? nextHydration : undefined,
          };
        });
        return {
          ...log,
          waterMl:
            waterDelta !== 0 ? Math.max(0, Math.min(4500, log.waterMl + waterDelta)) : log.waterMl,
          freeFoodEntries: nextEntries,
        };
      });
    },
    [updateTodayLog],
  );

  const removeFreeFoodEntry = useCallback(
    (entryId: string) => {
      updateTodayLog((log) => {
        const target = log.freeFoodEntries.find((item) => item.id === entryId);
        const nextWaterMl = target?.hydrationMl
          ? rollbackWaterMl(log.waterMl, target.hydrationMl)
          : log.waterMl;
        return {
          ...log,
          waterMl: nextWaterMl,
          freeFoodEntries: log.freeFoodEntries.filter((item) => item.id !== entryId),
        };
      });
    },
    [updateTodayLog],
  );

  const clearTodayFreeFood = useCallback(() => {
    updateTodayLog((log) => {
      const totalHydrationMl = log.freeFoodEntries.reduce(
        (sum, item) => sum + (item.hydrationMl ?? 0),
        0,
      );
      return {
        ...log,
        waterMl:
          totalHydrationMl > 0 ? rollbackWaterMl(log.waterMl, totalHydrationMl) : log.waterMl,
        freeFoodEntries: [],
      };
    });
  }, [updateTodayLog]);

  const toggleFavoriteRecipe = useCallback((recipeId: string) => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    setState((prev) => {
      const exists = prev.favoriteRecipeIds.includes(recipeId);
      return {
        ...prev,
        favoriteRecipeIds: exists
          ? prev.favoriteRecipeIds.filter((id) => id !== recipeId)
          : [recipeId, ...prev.favoriteRecipeIds],
      };
    });
  }, []);

  const toggleFavoriteFood = useCallback((item: Omit<SavedFoodTemplate, 'id'>) => {
    const norm = item.name.trim().toLowerCase();
    if (!norm) return;
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    setState((prev) => {
      const exists = prev.favoriteFoods.some((f) => f.name.trim().toLowerCase() === norm);
      if (exists) {
        return {
          ...prev,
          favoriteFoods: prev.favoriteFoods.filter((f) => f.name.trim().toLowerCase() !== norm),
        };
      }
      const next: SavedFoodTemplate = {
        ...item,
        id: `fav-food-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: item.name.trim(),
      };
      return {
        ...prev,
        favoriteFoods: [next, ...prev.favoriteFoods].slice(0, 24),
      };
    });
  }, []);

  const saveMealCombo = useCallback(
    (draft: {
      id?: string;
      name: string;
      items: Omit<MealComboItem, 'id'>[];
    }): MealCombo | null => {
      const cleanName = draft.name.trim().slice(0, 64);
      if (!cleanName || draft.items.length < 2) return null;
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);

      const nowIso = new Date().toISOString();
      const normalizedItems: MealComboItem[] = draft.items.map((item, idx) => ({
        id: `ci-${Date.now()}-${idx}`,
        foodId: item.foodId,
        name: item.name.trim().slice(0, 80),
        grams: Math.max(1, Math.round(item.grams)),
        isLiquid: Boolean(item.isLiquid),
        kcal: Math.max(0, Math.round(item.kcal)),
        protein: Math.max(0, Math.round(item.protein)),
        fat: Math.max(0, Math.round(item.fat)),
        carbs: Math.max(0, Math.round(item.carbs)),
      }));

      const totalGrams = normalizedItems.reduce((s, x) => s + x.grams, 0);
      const kcal = normalizedItems.reduce((s, x) => s + x.kcal, 0);
      const protein = normalizedItems.reduce((s, x) => s + x.protein, 0);
      const fat = normalizedItems.reduce((s, x) => s + x.fat, 0);
      const carbs = normalizedItems.reduce((s, x) => s + x.carbs, 0);

      const existing = draft.id
        ? stateRef.current.mealCombos.find((c) => c.id === draft.id)
        : undefined;
      const combo: MealCombo = {
        id: existing?.id ?? `combo-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: cleanName,
        items: normalizedItems,
        totalGrams,
        kcal,
        protein,
        fat,
        carbs,
        createdAt: existing?.createdAt ?? nowIso,
        lastUsedAt: existing?.lastUsedAt,
      };

      setState((prev) => {
        const has = prev.mealCombos.some((c) => c.id === combo.id);
        const nextList = has
          ? prev.mealCombos.map((c) => (c.id === combo.id ? combo : c))
          : [combo, ...prev.mealCombos];
        return {
          ...prev,
          mealCombos: nextList.slice(0, 40),
        };
      });

      return combo;
    },
    [],
  );

  const deleteMealCombo = useCallback((comboId: string) => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    setState((prev) => ({
      ...prev,
      mealCombos: prev.mealCombos.filter((c) => c.id !== comboId),
    }));
  }, []);

  const logMealCombo = useCallback(
    (comboId: string, targetTotalGrams?: number, hydrationMlOverride?: number): boolean => {
      const combo = stateRef.current.mealCombos.find((c) => c.id === comboId);
      if (!combo) return false;
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);

      const safeTargetGrams =
        typeof targetTotalGrams === 'number' &&
        Number.isFinite(targetTotalGrams) &&
        targetTotalGrams >= 10
          ? Math.min(4000, Math.round(targetTotalGrams))
          : combo.totalGrams;
      const ratio = safeTargetGrams / Math.max(1, combo.totalGrams);
      const nowIso = new Date().toISOString();

      const scaledItems = combo.items.map((it) => ({
        name: it.name,
        grams: Math.max(1, Math.round(it.grams * ratio)),
        isLiquid: it.isLiquid,
        kcal: Math.round(it.kcal * ratio),
      }));
      const autoHydrationMl = computeFoodItemsHydration(scaledItems).hydrationMl;
      // Уважаем явное отключение DrinkHydrationPill (hydrationMlOverride === 0)
      const resolvedHydrationMl =
        typeof hydrationMlOverride === 'number' && Number.isFinite(hydrationMlOverride)
          ? Math.max(0, Math.min(3000, Math.round(hydrationMlOverride)))
          : autoHydrationMl;

      const entry: FreeFoodEntry = {
        id: `ff-combo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: combo.name,
        grams: safeTargetGrams,
        unitSummary: `${safeTargetGrams} г`,
        kcal: Math.round(combo.kcal * ratio),
        protein: Math.round(combo.protein * ratio),
        fat: Math.round(combo.fat * ratio),
        carbs: Math.round(combo.carbs * ratio),
        hydrationMl: resolvedHydrationMl > 0 ? resolvedHydrationMl : undefined,
        source: 'combo',
        components: scaledItems.map((it) => `${it.name} ${it.grams}${it.isLiquid ? ' мл' : ' г'}`),
      };

      const currentDayKey = toDateKey();
      setState((prev) => {
        const current = prev.dailyLogs[currentDayKey] ?? createEmptyDailyLog();
        return {
          ...prev,
          mealCombos: prev.mealCombos.map((c) =>
            c.id === comboId ? { ...c, lastUsedAt: nowIso } : c,
          ),
          dailyLogs: {
            ...prev.dailyLogs,
            [currentDayKey]: {
              ...current,
              waterMl:
                resolvedHydrationMl > 0
                  ? Math.max(0, Math.min(4500, current.waterMl + resolvedHydrationMl))
                  : current.waterMl,
              freeFoodEntries: [...current.freeFoodEntries, entry],
            },
          },
        };
      });
      return true;
    },
    [],
  );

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
    (workoutId: WorkoutId, forceRampUp?: boolean, forceBaseline = false) => {
      setState((prev) => {
        if (
          prev.activeSession &&
          isActiveSessionFromToday(prev.activeSession, todayKey) &&
          prev.activeSession.workoutId === workoutId &&
          !prev.activeSession.customWorkoutId
        ) {
          return prev;
        }
        const adaptation = computeAdaptationStatus(prev, todayKey);
        const isDeload = !forceBaseline && Boolean(prev.deloadActive) && workoutId !== 'planB';
        const isRampUp = forceBaseline
          ? false
          : forceRampUp !== undefined
            ? forceRampUp
            : !isDeload && adaptation.autoSoftReturn && workoutId !== 'planB';

        const exercises = resolveWorkoutExercises(
          workoutId,
          prev.workoutOverrides,
          prev.customExercises,
        );
        const initialPlan = makeInitialPlanForExercises(exercises, prev, workoutId, {
          isRampUp,
          isDeload,
          forceBaseline,
        });

        const session: ActiveWorkoutSession = {
          dateKey: todayKey,
          workoutId,
          warmupDone: [],
          exerciseIds: exercises.map((ex) => ex.id),
          sets: initialPlan.sets,
          plannedTargets: initialPlan.plannedTargets,
          exerciseEffort: {},
          useBaselinePlan: forceBaseline,
          startedAt: new Date().toISOString(),
          isRampUp,
          isDeload,
        };
        return { ...prev, activeSession: session };
      });
    },
    [todayKey],
  );

  const startCustomWorkout = useCallback(
    (templateId: string, forceBaseline = false) => {
      setState((prev) => {
        const tpl = prev.customWorkouts.find((w) => w.id === templateId);
        if (!tpl) return prev;
        if (
          prev.activeSession &&
          isActiveSessionFromToday(prev.activeSession, todayKey) &&
          prev.activeSession.customWorkoutId === templateId
        ) {
          return prev;
        }

        const adaptation = computeAdaptationStatus(prev, todayKey);
        const isDeload = !forceBaseline && Boolean(prev.deloadActive);
        const isRampUp = !forceBaseline && !isDeload && adaptation.autoSoftReturn;
        const exercises: Exercise[] = [];
        for (const exId of tpl.exerciseIds) {
          const ex = getExerciseById(exId, prev.customExercises);
          if (ex) exercises.push(ex);
        }
        if (exercises.length === 0) return prev;

        const initialPlan = makeInitialPlanForExercises(exercises, prev, 'bonus', {
          customWorkoutId: tpl.id,
          isRampUp,
          isDeload,
          forceBaseline,
        });

        const session: ActiveWorkoutSession = {
          dateKey: todayKey,
          workoutId: 'bonus',
          customWorkoutId: tpl.id,
          customTitle: tpl.title,
          warmupDone: [],
          exerciseIds: exercises.map((e) => e.id),
          sets: initialPlan.sets,
          plannedTargets: initialPlan.plannedTargets,
          exerciseEffort: {},
          useBaselinePlan: forceBaseline,
          startedAt: new Date().toISOString(),
          isRampUp,
          isDeload,
        };
        return { ...prev, activeSession: session };
      });
    },
    [todayKey],
  );

  const toggleSessionBaselinePlan = useCallback((useBaseline: boolean) => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    setState((prev) => {
      const session = prev.activeSession;
      if (!session) return prev;

      const exercises = session.customWorkoutId
        ? (session.exerciseIds ?? [])
            .map((id) => getExerciseById(id, prev.customExercises))
            .filter((x): x is Exercise => Boolean(x))
        : resolveWorkoutExercises(
            session.workoutId,
            prev.workoutOverrides,
            prev.customExercises,
            session.exerciseIds,
          );

      const nextPlan = makeInitialPlanForExercises(exercises, prev, session.workoutId, {
        customWorkoutId: session.customWorkoutId,
        isRampUp: useBaseline ? false : Boolean(session.isRampUp),
        isDeload: useBaseline ? false : Boolean(session.isDeload),
        forceBaseline: useBaseline,
      });

      // Сохраняем уже выполненные подходы нетронутыми, обновляя только ещё не начатые упражнения
      const mergedSets: Record<string, SetLog[]> = { ...session.sets };
      for (const ex of exercises) {
        const current = session.sets[ex.id] ?? [];
        const hasAnyCompleted = current.some((s) => s.completed);
        if (!hasAnyCompleted && nextPlan.sets[ex.id]) {
          mergedSets[ex.id] = nextPlan.sets[ex.id];
        }
      }

      return {
        ...prev,
        activeSession: {
          ...session,
          useBaselinePlan: useBaseline,
          sets: mergedSets,
          plannedTargets: nextPlan.plannedTargets,
        },
      };
    });
  }, []);

  const setCompletedWorkoutEffort = useCallback((logId: string, effort: SessionEffortRating) => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    setState((prev) => ({
      ...prev,
      workoutHistory: prev.workoutHistory.map((log) =>
        log.id === logId ? { ...log, sessionEffort: effort } : log,
      ),
    }));
  }, []);

  const acceptTemporaryStepDown = useCallback(
    (
      workoutId: WorkoutId,
      slotIndex: number,
      easierExerciseId: string,
      customWorkoutId?: string,
    ) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      setState((prev) => {
        const easierEx = getExerciseById(easierExerciseId, prev.customExercises);
        if (!easierEx) return prev;

        // Если тренировка ещё не запущена — запускаем её сразу с временно упрощённым слотом (не перезаписывая базовый план навсегда)
        let session = prev.activeSession;
        const matchesSession =
          session &&
          (customWorkoutId
            ? session.customWorkoutId === customWorkoutId
            : session.workoutId === workoutId && !session.customWorkoutId);

        if (!matchesSession) {
          const tpl = customWorkoutId
            ? prev.customWorkouts.find((w) => w.id === customWorkoutId)
            : null;
          const baseExercises = tpl
            ? tpl.exerciseIds
                .map((id) => getExerciseById(id, prev.customExercises))
                .filter((x): x is Exercise => Boolean(x))
            : resolveWorkoutExercises(workoutId, prev.workoutOverrides, prev.customExercises);
          if (baseExercises.length === 0) return prev;

          const updatedExercises = baseExercises.map((ex, i) => (i === slotIndex ? easierEx : ex));
          const initialPlan = makeInitialPlanForExercises(updatedExercises, prev, workoutId, {
            customWorkoutId,
          });
          session = {
            dateKey: todayKey,
            workoutId: tpl ? 'bonus' : workoutId,
            customWorkoutId: tpl?.id,
            customTitle: tpl?.title,
            warmupDone: [],
            exerciseIds: updatedExercises.map((e) => e.id),
            sets: initialPlan.sets,
            plannedTargets: initialPlan.plannedTargets,
            exerciseEffort: {},
            startedAt: new Date().toISOString(),
            isRampUp: false,
            isDeload: Boolean(prev.deloadActive),
          };
          return { ...prev, activeSession: session };
        }

        if (!session) return prev;
        const currentIds =
          session.exerciseIds ??
          resolveWorkoutExercises(workoutId, prev.workoutOverrides, prev.customExercises).map(
            (e) => e.id,
          );
        const updatedIds = [...currentIds];
        updatedIds[slotIndex] = easierExerciseId;

        const nextSets = { ...session.sets };
        const generated = makeInitialSetsForExercises(
          [easierEx],
          prev,
          Boolean(session.isRampUp),
          Boolean(session.isDeload),
          workoutId,
          Boolean(session.useBaselinePlan),
        );
        nextSets[easierExerciseId] = generated[easierExerciseId];

        return {
          ...prev,
          activeSession: {
            ...session,
            exerciseIds: updatedIds,
            sets: nextSets,
          },
        };
      });
    },
    [todayKey],
  );

  const saveCustomWorkout = useCallback(
    (
      draft: Omit<CustomWorkoutTemplate, 'id' | 'createdAt'> & { id?: string },
    ): CustomWorkoutTemplate => {
      const saved: CustomWorkoutTemplate = {
        id: draft.id ?? `cw-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title: draft.title.trim().slice(0, 48) || 'Своя тренировка',
        subtitle: draft.subtitle.trim().slice(0, 72) || 'Собранный шаблон',
        warmupType: draft.warmupType,
        exerciseIds: draft.exerciseIds,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => {
        const exists = prev.customWorkouts.some((w) => w.id === saved.id);
        return {
          ...prev,
          customWorkouts: exists
            ? prev.customWorkouts.map((w) =>
                w.id === saved.id ? { ...saved, createdAt: w.createdAt } : w,
              )
            : [saved, ...prev.customWorkouts],
        };
      });
      return saved;
    },
    [],
  );

  const deleteCustomWorkout = useCallback((templateId: string) => {
    setState((prev) => ({
      ...prev,
      customWorkouts: prev.customWorkouts.filter((w) => w.id !== templateId),
      activeSession: prev.activeSession?.customWorkoutId === templateId ? null : prev.activeSession,
    }));
  }, []);

  const swapExerciseInCustomWorkout = useCallback(
    (templateId: string, slotIndex: number, newExerciseId: string, saveForFuture: boolean) => {
      setState((prev) => {
        const newEx = getExerciseById(newExerciseId, prev.customExercises);
        if (!newEx) return prev;

        const nextCustomWorkouts = saveForFuture
          ? prev.customWorkouts.map((tpl) => {
              if (tpl.id !== templateId) return tpl;
              const nextIds = [...tpl.exerciseIds];
              nextIds[slotIndex] = newExerciseId;
              return { ...tpl, exerciseIds: nextIds };
            })
          : prev.customWorkouts;

        let nextSession = prev.activeSession;
        if (nextSession && nextSession.customWorkoutId === templateId && nextSession.exerciseIds) {
          const updatedIds = [...nextSession.exerciseIds];
          updatedIds[slotIndex] = newExerciseId;
          const nextSets = { ...nextSession.sets };
          if (!nextSets[newExerciseId]) {
            const generated = makeInitialSetsForExercises(
              [newEx],
              prev,
              Boolean(nextSession.isRampUp),
              Boolean(nextSession.isDeload),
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
          customWorkouts: nextCustomWorkouts,
          activeSession: nextSession,
        };
      });
    },
    [],
  );

  const updateRestTimerSettings = useCallback((patch: Partial<RestTimerSettings>) => {
    setState((prev) => ({
      ...prev,
      restTimerSettings: {
        ...prev.restTimerSettings,
        ...patch,
      },
    }));
  }, []);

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
              prev,
              Boolean(nextSession.isRampUp),
              Boolean(nextSession.isDeload),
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
            prev,
            Boolean(nextSession.isRampUp),
            Boolean(nextSession.isDeload),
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

  const toggleWarmupSetDone = useCallback((exerciseId: string) => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    setState((prev) => {
      if (!prev.activeSession) return prev;
      const currentMap = prev.activeSession.warmupSetsDone ?? {};
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          warmupSetsDone: {
            ...currentMap,
            [exerciseId]: !currentMap[exerciseId],
          },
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

  const setExerciseEffort = useCallback((exerciseId: string, effort: EffortRating) => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    setState((prev) => {
      if (!prev.activeSession) return prev;
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          exerciseEffort: {
            ...(prev.activeSession.exerciseEffort ?? {}),
            [exerciseId]: effort,
          },
        },
      };
    });
  }, []);

  const setDeloadActive = useCallback((active: boolean) => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    setState((prev) => {
      let nextSession = prev.activeSession;
      if (nextSession && !nextSession.customWorkoutId && nextSession.workoutId !== 'planB') {
        const exercises = resolveWorkoutExercises(
          nextSession.workoutId,
          prev.workoutOverrides,
          prev.customExercises,
          nextSession.exerciseIds,
        );
        const hasDoneAny = Object.values(nextSession.sets).some((list) =>
          list.some((s) => s.completed),
        );
        nextSession = {
          ...nextSession,
          isDeload: active,
          sets: hasDoneAny
            ? nextSession.sets
            : makeInitialSetsForExercises(exercises, prev, Boolean(nextSession.isRampUp), active),
        };
      }
      return {
        ...prev,
        deloadActive: active,
        deloadDismissedDateKey: active ? null : prev.deloadDismissedDateKey,
        activeSession: nextSession,
      };
    });
  }, []);

  const dismissDeloadSuggestion = useCallback(() => {
    setState((prev) => ({
      ...prev,
      deloadDismissedDateKey: todayKey,
    }));
  }, [todayKey]);

  const acceptExerciseLevelUp = useCallback(
    (
      workoutId: WorkoutId,
      slotIndex: number,
      fromExerciseId: string,
      toExerciseId: string,
      customWorkoutId?: string,
    ) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playMilestoneFeedback(soundEnabled, vibrationEnabled);

      setState((prev) => {
        const fromEx = getExerciseById(fromExerciseId, prev.customExercises);
        const toEx = getExerciseById(toExerciseId, prev.customExercises);
        if (!toEx) return prev;

        const nextOverrides = { ...prev.workoutOverrides };
        let nextCustomWorkouts = prev.customWorkouts;

        if (customWorkoutId) {
          nextCustomWorkouts = prev.customWorkouts.map((tpl) => {
            if (tpl.id !== customWorkoutId) return tpl;
            const ids = [...tpl.exerciseIds];
            ids[slotIndex] = toExerciseId;
            return { ...tpl, exerciseIds: ids };
          });
        } else {
          const plan = WORKOUT_PLANS[workoutId];
          const baseId = plan?.exerciseIds[slotIndex];
          if (baseId) {
            const planOverrides = { ...(nextOverrides[workoutId] ?? {}) };
            if (toExerciseId === baseId) {
              delete planOverrides[baseId];
            } else {
              planOverrides[baseId] = toExerciseId;
            }
            nextOverrides[workoutId] = planOverrides;
          }
        }

        let nextSession = prev.activeSession;
        const matchesSession =
          nextSession &&
          (customWorkoutId
            ? nextSession.customWorkoutId === customWorkoutId
            : nextSession.workoutId === workoutId && !nextSession.customWorkoutId);

        if (matchesSession && nextSession) {
          const currentIds =
            nextSession.exerciseIds ??
            resolveWorkoutExercises(workoutId, prev.workoutOverrides, prev.customExercises).map(
              (e) => e.id,
            );
          const updatedIds = [...currentIds];
          updatedIds[slotIndex] = toExerciseId;

          const nextSets = { ...nextSession.sets };
          const generated = makeInitialSetsForExercises(
            [toEx],
            prev,
            Boolean(nextSession.isRampUp),
            Boolean(nextSession.isDeload),
          );
          nextSets[toExerciseId] = generated[toExerciseId];

          nextSession = {
            ...nextSession,
            exerciseIds: updatedIds,
            sets: nextSets,
          };
        }

        const record: LevelUpRecord = {
          id: `lu-${todayKey}-${fromExerciseId}-${toExerciseId}-${Date.now()}`,
          dateKey: todayKey,
          workoutId,
          slotIndex,
          fromExerciseId,
          fromName: fromEx?.name ?? fromExerciseId,
          toExerciseId,
          toName: toEx.name,
        };

        return {
          ...prev,
          workoutOverrides: nextOverrides,
          customWorkouts: nextCustomWorkouts,
          activeSession: nextSession,
          levelUpHistory: [record, ...prev.levelUpHistory].slice(0, 60),
        };
      });
    },
    [todayKey],
  );

  const revertExerciseLevelUp = useCallback(
    (
      workoutId: WorkoutId,
      slotIndex: number,
      toPrevExerciseId: string,
      customWorkoutId?: string,
    ) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);

      setState((prev) => {
        const prevEx = getExerciseById(toPrevExerciseId, prev.customExercises);
        if (!prevEx) return prev;

        const nextOverrides = { ...prev.workoutOverrides };
        let nextCustomWorkouts = prev.customWorkouts;

        if (customWorkoutId) {
          nextCustomWorkouts = prev.customWorkouts.map((tpl) => {
            if (tpl.id !== customWorkoutId) return tpl;
            const ids = [...tpl.exerciseIds];
            ids[slotIndex] = toPrevExerciseId;
            return { ...tpl, exerciseIds: ids };
          });
        } else {
          const plan = WORKOUT_PLANS[workoutId];
          const baseId = plan?.exerciseIds[slotIndex];
          if (baseId) {
            const planOverrides = { ...(nextOverrides[workoutId] ?? {}) };
            if (toPrevExerciseId === baseId) {
              delete planOverrides[baseId];
            } else {
              planOverrides[baseId] = toPrevExerciseId;
            }
            nextOverrides[workoutId] = planOverrides;
          }
        }

        let nextSession = prev.activeSession;
        const matchesSession =
          nextSession &&
          (customWorkoutId
            ? nextSession.customWorkoutId === customWorkoutId
            : nextSession.workoutId === workoutId && !nextSession.customWorkoutId);

        if (matchesSession && nextSession) {
          const currentIds =
            nextSession.exerciseIds ??
            resolveWorkoutExercises(workoutId, prev.workoutOverrides, prev.customExercises).map(
              (e) => e.id,
            );
          const updatedIds = [...currentIds];
          updatedIds[slotIndex] = toPrevExerciseId;

          const nextSets = { ...nextSession.sets };
          if (!nextSets[toPrevExerciseId]) {
            const generated = makeInitialSetsForExercises(
              [prevEx],
              prev,
              Boolean(nextSession.isRampUp),
              Boolean(nextSession.isDeload),
            );
            nextSets[toPrevExerciseId] = generated[toPrevExerciseId];
          }
          nextSession = {
            ...nextSession,
            exerciseIds: updatedIds,
            sets: nextSets,
          };
        }

        const idxToDrop = prev.levelUpHistory.findIndex(
          (r) => r.dateKey === todayKey && r.fromExerciseId === toPrevExerciseId,
        );
        const nextHistory =
          idxToDrop >= 0
            ? prev.levelUpHistory.filter((_, i) => i !== idxToDrop)
            : prev.levelUpHistory;

        return {
          ...prev,
          workoutOverrides: nextOverrides,
          customWorkouts: nextCustomWorkouts,
          activeSession: nextSession,
          levelUpHistory: nextHistory,
        };
      });
    },
    [todayKey],
  );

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

    const basePlan = WORKOUT_PLANS[session.workoutId];
    const effectivePlan = session.customTitle
      ? { ...basePlan, title: session.customTitle }
      : basePlan;
    const exercises = resolveWorkoutExercises(
      session.workoutId,
      snap.workoutOverrides,
      snap.customExercises,
      session.exerciseIds,
    );
    const logId = `${session.dateKey}-${session.customWorkoutId ?? session.workoutId}-${Date.now()}`;
    const initialSessionEffort = inferSessionEffortFromExercises(session.exerciseEffort);
    const summary = buildWorkoutSummary(
      session,
      effectivePlan,
      exercises,
      snap.workoutHistory,
      logId,
      initialSessionEffort,
    );

    const log: CompletedWorkoutLog = {
      id: logId,
      dateKey: session.dateKey,
      workoutId: session.workoutId,
      customWorkoutId: session.customWorkoutId,
      customTitle: session.customTitle,
      isPlanB: session.workoutId === 'planB' && !session.customWorkoutId,
      isRampUp: Boolean(session.isRampUp),
      isDeload: Boolean(session.isDeload),
      durationMinutes: summary.durationMinutes,
      completedAt: new Date().toISOString(),
      totalSetsDone,
      exerciseIds: exercises.map((ex) => ex.id),
      exercises: session.sets,
      exerciseEffort:
        session.exerciseEffort && Object.keys(session.exerciseEffort).length > 0
          ? session.exerciseEffort
          : undefined,
      sessionEffort: initialSessionEffort,
      plannedTargets: session.plannedTargets,
    };

    playMilestoneFeedback(snap.soundEnabled, snap.vibrationEnabled);

    setState((prev) => {
      const nextRampUp =
        session.isRampUp && prev.sickMode.rampUpRemaining > 0
          ? prev.sickMode.rampUpRemaining - 1
          : prev.sickMode.rampUpRemaining;

      return {
        ...prev,
        deloadActive: session.isDeload ? false : prev.deloadActive,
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

        const latestW = getLatestWeightKg(nextEntries, prev.profile.startWeightKg);
        const prevW = getLatestWeightKg(prev.weightEntries, prev.profile.startWeightKg);
        const significantShift = Math.abs(latestW - prevW) >= 0.5;
        const nextCreatine = computeAutoCreatineGrams(latestW);
        const nextWater = computeAutoWaterNorm(latestW, false).baseLiters;
        const nextProfile = significantShift
          ? applyAutoNormsToProfile(prev.profile, latestW)
          : { ...prev.profile, waterLiters: nextWater, creatineGrams: nextCreatine };
        const nextSupplements = prev.supplements.map((s) =>
          s.id === 'creatine' ? { ...s, dose: `${nextCreatine} г` } : s,
        );

        return {
          ...prev,
          weightEntries: nextEntries,
          profile: nextProfile,
          supplements: nextSupplements,
        };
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
    setState((prev) => {
      const merged: UserProfile = {
        ...prev.profile,
        ...patch,
      };
      const goalChanged = patch.goal !== undefined && patch.goal !== prev.profile.goal;
      const biometricChanged =
        goalChanged ||
        patch.age !== undefined ||
        patch.heightCm !== undefined ||
        patch.workoutsPerWeek !== undefined ||
        patch.startWeightKg !== undefined ||
        patch.athleticBackground !== undefined;
      const explicitManualMacros =
        patch.kcalMin !== undefined ||
        patch.kcalMax !== undefined ||
        patch.proteinMin !== undefined ||
        patch.proteinMax !== undefined ||
        patch.fatMin !== undefined ||
        patch.carbsMin !== undefined;

      const latestW = getLatestWeightKg(prev.weightEntries, merged.startWeightKg);
      let nextProfile = merged;
      if (biometricChanged && !explicitManualMacros) {
        nextProfile = applyAutoNormsToProfile(merged, latestW, {
          updateGoalLabels: goalChanged,
          updateTargetWeights: goalChanged,
        });
      } else {
        nextProfile = {
          ...merged,
          waterLiters: computeAutoWaterNorm(latestW, false).baseLiters,
          creatineGrams: computeAutoCreatineGrams(latestW),
        };
      }

      const nextSupplements = prev.supplements.map((s) =>
        s.id === 'creatine' ? { ...s, dose: `${nextProfile.creatineGrams} г` } : s,
      );

      return {
        ...prev,
        profile: nextProfile,
        supplements: nextSupplements,
      };
    });
  }, []);

  const resetProfile = useCallback(() => {
    setState((prev) => ({
      ...prev,
      profile: createDefaultProfile(prev.profile.startDateKey || todayKey),
    }));
  }, [todayKey]);

  const applyCalorieCoachAdjustment = useCallback(
    (deltaKcal: number, deltaProtein: number, reason: string) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playMilestoneFeedback(soundEnabled, vibrationEnabled);
      setState((prev) => {
        const nextKcalMin = Math.max(1500, Math.min(4500, prev.profile.kcalMin + deltaKcal));
        const nextKcalMax = Math.max(
          nextKcalMin + 100,
          Math.min(4700, prev.profile.kcalMax + deltaKcal),
        );
        const nextProtMin = Math.max(60, Math.min(240, prev.profile.proteinMin + deltaProtein));
        const nextProtMax = Math.max(
          nextProtMin + 10,
          Math.min(260, prev.profile.proteinMax + deltaProtein),
        );
        const carbDelta = Math.round((deltaKcal - deltaProtein * 4) / 4);
        const nextCarbsMin = Math.max(100, Math.min(700, prev.profile.carbsMin + carbDelta));
        const nextCarbsMax = Math.max(
          nextCarbsMin + 25,
          Math.min(750, prev.profile.carbsMax + carbDelta),
        );

        return {
          ...prev,
          profile: {
            ...prev.profile,
            kcalMin: nextKcalMin,
            kcalMax: nextKcalMax,
            proteinMin: nextProtMin,
            proteinMax: nextProtMax,
            carbsMin: nextCarbsMin,
            carbsMax: nextCarbsMax,
          },
          calorieCoachDismissedDateKey: todayKey,
          calorieCoachHistory: [
            {
              id: `cc-${todayKey}-${Date.now()}`,
              dateKey: todayKey,
              deltaKcal,
              deltaProtein,
              reason: reason.slice(0, 120),
            },
            ...prev.calorieCoachHistory,
          ].slice(0, 20),
        };
      });
    },
    [todayKey],
  );

  const dismissCalorieCoach = useCallback(() => {
    setState((prev) => ({
      ...prev,
      calorieCoachDismissedDateKey: todayKey,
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

  const addEquipmentItem = useCallback((draft: Omit<EquipmentItem, 'id'>): EquipmentItem | null => {
    const cleanName = draft.name.trim().slice(0, 64);
    if (!cleanName) return null;
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    const created: EquipmentItem = {
      ...draft,
      id: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      quantity: draft.quantity === 2 ? 2 : 1,
    };
    setState((prev) => ({
      ...prev,
      equipmentInventory: [created, ...prev.equipmentInventory].slice(0, 30),
    }));
    return created;
  }, []);

  const updateEquipmentItem = useCallback(
    (id: string, patch: Partial<Omit<EquipmentItem, 'id'>>) => {
      const { soundEnabled, vibrationEnabled } = stateRef.current;
      playSoftTick(soundEnabled, vibrationEnabled);
      const normKg = (v: unknown) =>
        typeof v === 'number' && Number.isFinite(v) && v >= 0.5 && v <= 300
          ? Math.round(v * 10) / 10
          : undefined;

      setState((prev) => ({
        ...prev,
        equipmentInventory: prev.equipmentInventory.map((item) => {
          if (item.id !== id) return item;
          const nextName =
            typeof patch.name === 'string' && patch.name.trim()
              ? patch.name.trim().slice(0, 64)
              : item.name;
          const nextAdjustable =
            patch.isAdjustable !== undefined ? Boolean(patch.isAdjustable) : item.isAdjustable;
          const nextQuantity: 1 | 2 =
            patch.quantity !== undefined ? (patch.quantity === 2 ? 2 : 1) : item.quantity;
          const nextWeightKg = 'weightKg' in patch ? normKg(patch.weightKg) : item.weightKg;
          const nextMinWeightKg = nextAdjustable
            ? 'minWeightKg' in patch
              ? normKg(patch.minWeightKg)
              : item.minWeightKg
            : undefined;
          const nextMaxWeightKg = nextAdjustable
            ? 'maxWeightKg' in patch
              ? normKg(patch.maxWeightKg)
              : item.maxWeightKg
            : undefined;
          return {
            ...item,
            ...patch,
            name: nextName,
            quantity: nextQuantity,
            isAdjustable: nextAdjustable,
            weightKg: nextAdjustable ? (nextMaxWeightKg ?? nextWeightKg) : nextWeightKg,
            minWeightKg: nextMinWeightKg,
            maxWeightKg: nextMaxWeightKg,
          };
        }),
      }));
    },
    [],
  );

  const removeEquipmentItem = useCallback((id: string) => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playSoftTick(soundEnabled, vibrationEnabled);
    setState((prev) => ({
      ...prev,
      equipmentInventory: prev.equipmentInventory.filter((item) => item.id !== id),
    }));
  }, []);

  const applyGeneratedProgram = useCallback((program: GeneratedProgram) => {
    const { soundEnabled, vibrationEnabled } = stateRef.current;
    playMilestoneFeedback(soundEnabled, vibrationEnabled);
    setState((prev) => {
      const nextOverrides: Partial<Record<WorkoutId, Record<string, string>>> = {
        ...prev.workoutOverrides,
      };
      for (const day of program.days) {
        const basePlan = WORKOUT_PLANS[day.workoutId];
        if (!basePlan) continue;
        const slotMap: Record<string, string> = {};
        basePlan.exerciseIds.forEach((origId, idx) => {
          const nextId = day.exerciseIds[idx];
          if (nextId && nextId !== origId) {
            slotMap[origId] = nextId;
          }
        });
        if (Object.keys(slotMap).length > 0) {
          nextOverrides[day.workoutId] = slotMap;
        } else {
          delete nextOverrides[day.workoutId];
        }
      }
      return {
        ...prev,
        generatedProgram: program,
        workoutOverrides: nextOverrides,
        profile: {
          ...prev.profile,
          goal: program.goal,
          workoutsPerWeek: program.workoutsPerWeek,
        },
      };
    });
  }, []);

  const markWeeklyReviewViewed = useCallback((weekKey: string) => {
    setState((prev) => ({
      ...prev,
      lastViewedWeeklyReviewKey: weekKey,
    }));
  }, []);

  const setTheme = useCallback((theme: ThemeId) => {
    startTransition(() => {
      setState((prev) => {
        if (prev.appearance.theme === theme) return prev;
        return {
          ...prev,
          appearance: { ...prev.appearance, theme },
        };
      });
    });
  }, []);

  const setAccent = useCallback((accent: AccentId) => {
    startTransition(() => {
      setState((prev) => {
        if (prev.appearance.accent === accent && prev.appearance.customAccentHex === null) {
          return prev;
        }
        return {
          ...prev,
          appearance: { ...prev.appearance, accent, customAccentHex: null },
        };
      });
    });
  }, []);

  const setCustomAccentHex = useCallback((hex: string | null) => {
    const valid = normalizeHex(hex);
    startTransition(() => {
      setState((prev) => {
        if (prev.appearance.customAccentHex === valid) return prev;
        return {
          ...prev,
          appearance: { ...prev.appearance, customAccentHex: valid },
        };
      });
    });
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
      syncTodayKey,
      toggleCreatine,
      toggleSupplementDone,
      toggleSupplementEnabled,
      addCustomSupplement,
      removeCustomSupplement,
      addWater,
      setWater,
      resetWater,
      toggleSleep,
      setTodaySleep,
      addTodaySleepNap,
      updateTodaySleepNap,
      removeTodaySleepNap,
      clearTodaySleep,
      togglePlanB,
      setDayNote,
      toggleSickMode,
      setRampUpRemaining,
      setMealPlan,
      toggleMealDone,
      addFreeFoodEntries,
      updateFreeFoodEntryGrams,
      removeFreeFoodEntry,
      clearTodayFreeFood,
      toggleFavoriteRecipe,
      toggleFavoriteFood,
      saveMealCombo,
      deleteMealCombo,
      logMealCombo,
      addDislikedFood,
      removeDislikedFood,
      resetDislikedFoods,
      startWorkout,
      startCustomWorkout,
      toggleSessionBaselinePlan,
      setCompletedWorkoutEffort,
      saveCustomWorkout,
      deleteCustomWorkout,
      swapExerciseInWorkout,
      swapExerciseInCustomWorkout,
      resetWorkoutOverrides,
      addCustomExercise,
      updateRestTimerSettings,
      toggleWarmupItem,
      toggleWarmupSetDone,
      updateSet,
      toggleSetComplete,
      setExerciseEffort,
      setDeloadActive,
      dismissDeloadSuggestion,
      acceptExerciseLevelUp,
      revertExerciseLevelUp,
      acceptTemporaryStepDown,
      copyLastWorkoutForExercise,
      finishWorkout,
      cancelActiveWorkout,
      setProgressionStage,
      addWeightEntry,
      removeWeightEntry,
      updateProfile,
      resetProfile,
      applyCalorieCoachAdjustment,
      dismissCalorieCoach,
      addBodyMeasurement,
      removeBodyMeasurement,
      addEquipmentItem,
      updateEquipmentItem,
      removeEquipmentItem,
      applyGeneratedProgram,
      markWeeklyReviewViewed,
      setTheme,
      setAccent,
      setCustomAccentHex,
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
      syncTodayKey,
      toggleCreatine,
      toggleSupplementDone,
      toggleSupplementEnabled,
      addCustomSupplement,
      removeCustomSupplement,
      addWater,
      setWater,
      resetWater,
      toggleSleep,
      setTodaySleep,
      addTodaySleepNap,
      updateTodaySleepNap,
      removeTodaySleepNap,
      clearTodaySleep,
      togglePlanB,
      setDayNote,
      toggleSickMode,
      setRampUpRemaining,
      setMealPlan,
      toggleMealDone,
      addFreeFoodEntries,
      updateFreeFoodEntryGrams,
      removeFreeFoodEntry,
      clearTodayFreeFood,
      toggleFavoriteRecipe,
      toggleFavoriteFood,
      saveMealCombo,
      deleteMealCombo,
      logMealCombo,
      addDislikedFood,
      removeDislikedFood,
      resetDislikedFoods,
      startWorkout,
      startCustomWorkout,
      toggleSessionBaselinePlan,
      setCompletedWorkoutEffort,
      saveCustomWorkout,
      deleteCustomWorkout,
      swapExerciseInWorkout,
      swapExerciseInCustomWorkout,
      resetWorkoutOverrides,
      addCustomExercise,
      updateRestTimerSettings,
      toggleWarmupItem,
      toggleWarmupSetDone,
      updateSet,
      toggleSetComplete,
      setExerciseEffort,
      setDeloadActive,
      dismissDeloadSuggestion,
      acceptExerciseLevelUp,
      revertExerciseLevelUp,
      acceptTemporaryStepDown,
      copyLastWorkoutForExercise,
      finishWorkout,
      cancelActiveWorkout,
      setProgressionStage,
      addWeightEntry,
      removeWeightEntry,
      updateProfile,
      resetProfile,
      applyCalorieCoachAdjustment,
      dismissCalorieCoach,
      addBodyMeasurement,
      removeBodyMeasurement,
      addEquipmentItem,
      updateEquipmentItem,
      removeEquipmentItem,
      applyGeneratedProgram,
      markWeeklyReviewViewed,
      setTheme,
      setAccent,
      setCustomAccentHex,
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
