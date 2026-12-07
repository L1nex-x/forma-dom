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
import { getScheduleForWeekday, WORKOUT_PLANS } from '../data/workouts';
import type {
  ActiveWorkoutSession,
  AppState,
  CompletedWorkoutLog,
  DailyLog,
  MealPlanId,
  SetLog,
  ShoppingCategory,
  TabId,
  WorkoutId,
} from '../types/app';
import { toDateKey } from '../utils/dates';
import { playSoftTick, playTimerDoneFeedback } from '../utils/feedback';
import {
  createDeferredSaver,
  createEmptyDailyLog,
  createInitialState,
  loadState,
  parseBackupJson,
} from '../utils/storage';
import { TimerProvider } from './TimerContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface AppContextValue {
  state: AppState;
  todayKey: string;
  todayLog: DailyLog;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  selectedWorkoutId: WorkoutId;
  setSelectedWorkoutId: (id: WorkoutId) => void;
  openWorkoutDay: (id: WorkoutId, autoStart?: boolean) => void;

  // Ежедневный чек-лист
  toggleCreatine: () => void;
  addWater: (deltaMl: number) => void;
  toggleSleepChecked: () => void;
  toggleTodayPlanB: () => void;
  selectMealPlan: (planId: MealPlanId) => void;
  toggleMealDone: (mealId: string) => void;

  // Тренировка
  startOrResumeWorkout: (workoutId: WorkoutId) => void;
  toggleWarmupItem: (itemId: string) => void;
  updateSetReps: (exerciseId: string, setIndex: number, nextReps: number) => void;
  updateSetLoad: (exerciseId: string, setIndex: number, nextLoad: string) => void;
  /** Переключает подход и синхронно возвращает true, если подход стал выполненным */
  toggleSetCompleted: (exerciseId: string, setIndex: number) => boolean;
  finishWorkout: () => CompletedWorkoutLog | null;
  discardActiveSession: () => void;
  getLastExerciseSets: (exerciseId: string) => SetLog[] | null;

  // Прогрессия, покупки, вес, настройки
  setProgressionStage: (stage: 1 | 2 | 3 | 4) => void;
  toggleShoppingItem: (id: string) => void;
  resetShoppingChecks: () => void;
  addShoppingItem: (category: ShoppingCategory, name: string, note?: string) => void;
  deleteShoppingItem: (id: string) => void;
  addWeightEntry: (kg: number, dateKey?: string, note?: string) => void;
  deleteWeightEntry: (id: string) => void;
  toggleSound: () => void;
  toggleVibration: () => void;
  exportBackupJson: () => string;
  importBackupJson: (raw: string) => { ok: boolean; error?: string };
  resetAllData: () => void;

  // PWA установка
  canInstallPwa: boolean;
  promptInstallPwa: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function buildInitialSets(
  workoutId: WorkoutId,
  history: CompletedWorkoutLog[],
): Record<string, SetLog[]> {
  const plan = WORKOUT_PLANS[workoutId];
  const setsMap: Record<string, SetLog[]> = {};

  for (const ex of plan.exercises) {
    const prevLog = history.find((item) => item.exercises[ex.id]?.length);
    const prevSets = prevLog?.exercises[ex.id];
    setsMap[ex.id] = Array.from({ length: ex.sets }, (_, idx) => ({
      reps: prevSets?.[idx]?.reps ?? ex.defaultReps,
      load: prevSets?.[idx]?.load ?? ex.defaultLoad,
      completed: false,
    }));
  }

  return setsMap;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadState());
  const [todayKey] = useState<string>(() => toDateKey());
  const [activeTab, setActiveTab] = useState<TabId>('today');

  const initialWorkoutId = useMemo<WorkoutId>(() => {
    const todaySchedule = getScheduleForWeekday(new Date().getDay());
    return todaySchedule.workoutId ?? 'upper1';
  }, []);

  const [selectedWorkoutId, setSelectedWorkoutId] = useState<WorkoutId>(
    () => state.activeSession?.workoutId ?? initialWorkoutId,
  );
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  const saverRef = useRef<ReturnType<typeof createDeferredSaver> | null>(null);
  if (!saverRef.current) {
    saverRef.current = createDeferredSaver(450);
  }

  const isFirstMountRef = useRef(true);
  const soundRef = useRef(state.soundEnabled);
  const vibrationRef = useRef(state.vibrationEnabled);
  const activeSessionRef = useRef(state.activeSession);
  soundRef.current = state.soundEnabled;
  vibrationRef.current = state.vibrationEnabled;
  activeSessionRef.current = state.activeSession;

  // Неблокирующее отложенное сохранение в localStorage (без синхронного JSON.stringify на каждый тап)
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    saverRef.current?.schedule(state);
  }, [state]);

  // Гарантированный синхронный сброс при сворачивании или закрытии приложения на телефоне
  useEffect(() => {
    const flushNow = () => saverRef.current?.flush();
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushNow();
      }
    };
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', handleVisibility);
      flushNow();
    };
  }, []);

  // Перехват beforeinstallprompt для кнопки «Установить приложение»
  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const todayLog: DailyLog = useMemo(
    () => state.dailyLogs[todayKey] ?? createEmptyDailyLog(),
    [state.dailyLogs, todayKey],
  );

  const updateTodayLog = useCallback(
    (updater: (prev: DailyLog) => DailyLog) => {
      setState((prev) => {
        const current = prev.dailyLogs[todayKey] ?? createEmptyDailyLog();
        return {
          ...prev,
          dailyLogs: {
            ...prev.dailyLogs,
            [todayKey]: updater(current),
          },
        };
      });
    },
    [todayKey],
  );

  const toggleCreatine = useCallback(() => {
    playSoftTick(soundRef.current, vibrationRef.current);
    updateTodayLog((log) => ({ ...log, creatineDone: !log.creatineDone }));
  }, [updateTodayLog]);

  const addWater = useCallback(
    (deltaMl: number) => {
      playSoftTick(soundRef.current, vibrationRef.current);
      updateTodayLog((log) => ({
        ...log,
        waterMl: Math.max(0, Math.min(5000, log.waterMl + deltaMl)),
      }));
    },
    [updateTodayLog],
  );

  const toggleSleepChecked = useCallback(() => {
    playSoftTick(soundRef.current, vibrationRef.current);
    updateTodayLog((log) => ({ ...log, sleepChecked: !log.sleepChecked }));
  }, [updateTodayLog]);

  const toggleTodayPlanB = useCallback(() => {
    playSoftTick(soundRef.current, vibrationRef.current);
    updateTodayLog((log) => ({ ...log, planBActive: !log.planBActive }));
  }, [updateTodayLog]);

  const selectMealPlan = useCallback(
    (planId: MealPlanId) => {
      updateTodayLog((log) => ({ ...log, selectedMealPlanId: planId }));
    },
    [updateTodayLog],
  );

  const toggleMealDone = useCallback(
    (mealId: string) => {
      playSoftTick(soundRef.current, vibrationRef.current);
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

  const startOrResumeWorkout = useCallback(
    (workoutId: WorkoutId) => {
      setSelectedWorkoutId(workoutId);
      setState((prev) => {
        if (prev.activeSession && prev.activeSession.workoutId === workoutId) {
          return prev;
        }
        const nextSession: ActiveWorkoutSession = {
          dateKey: todayKey,
          workoutId,
          warmupDone: [],
          sets: buildInitialSets(workoutId, prev.workoutHistory),
          startedAt: new Date().toISOString(),
        };
        return { ...prev, activeSession: nextSession };
      });
    },
    [todayKey],
  );

  const openWorkoutDay = useCallback(
    (id: WorkoutId, autoStart = false) => {
      setSelectedWorkoutId(id);
      if (autoStart) {
        startOrResumeWorkout(id);
      }
      setActiveTab('workout');
    },
    [startOrResumeWorkout],
  );

  const toggleWarmupItem = useCallback(
    (itemId: string) => {
      playSoftTick(soundRef.current, vibrationRef.current);
      setState((prev) => {
        const session =
          prev.activeSession && prev.activeSession.workoutId === selectedWorkoutId
            ? prev.activeSession
            : {
                dateKey: todayKey,
                workoutId: selectedWorkoutId,
                warmupDone: [],
                sets: buildInitialSets(selectedWorkoutId, prev.workoutHistory),
                startedAt: new Date().toISOString(),
              };

        const exists = session.warmupDone.includes(itemId);
        const warmupDone = exists
          ? session.warmupDone.filter((id) => id !== itemId)
          : [...session.warmupDone, itemId];

        return {
          ...prev,
          activeSession: { ...session, warmupDone },
        };
      });
    },
    [selectedWorkoutId, todayKey],
  );

  const updateSetReps = useCallback(
    (exerciseId: string, setIndex: number, nextReps: number) => {
      const clamped = Math.max(1, Math.min(180, Math.round(nextReps)));
      setState((prev) => {
        const session =
          prev.activeSession && prev.activeSession.workoutId === selectedWorkoutId
            ? prev.activeSession
            : {
                dateKey: todayKey,
                workoutId: selectedWorkoutId,
                warmupDone: [],
                sets: buildInitialSets(selectedWorkoutId, prev.workoutHistory),
                startedAt: new Date().toISOString(),
              };

        const currentSets = session.sets[exerciseId] ?? [];
        const updatedSets = currentSets.map((set, idx) =>
          idx === setIndex ? { ...set, reps: clamped } : set,
        );

        return {
          ...prev,
          activeSession: {
            ...session,
            sets: { ...session.sets, [exerciseId]: updatedSets },
          },
        };
      });
    },
    [selectedWorkoutId, todayKey],
  );

  const updateSetLoad = useCallback(
    (exerciseId: string, setIndex: number, nextLoad: string) => {
      setState((prev) => {
        const session =
          prev.activeSession && prev.activeSession.workoutId === selectedWorkoutId
            ? prev.activeSession
            : {
                dateKey: todayKey,
                workoutId: selectedWorkoutId,
                warmupDone: [],
                sets: buildInitialSets(selectedWorkoutId, prev.workoutHistory),
                startedAt: new Date().toISOString(),
              };

        const currentSets = session.sets[exerciseId] ?? [];
        const updatedSets = currentSets.map((set, idx) =>
          idx === setIndex ? { ...set, load: nextLoad } : set,
        );

        return {
          ...prev,
          activeSession: {
            ...session,
            sets: { ...session.sets, [exerciseId]: updatedSets },
          },
        };
      });
    },
    [selectedWorkoutId, todayKey],
  );

  const toggleSetCompleted = useCallback(
    (exerciseId: string, setIndex: number): boolean => {
      const currentSession = activeSessionRef.current;
      const wasCompleted =
        currentSession && currentSession.workoutId === selectedWorkoutId
          ? Boolean(currentSession.sets[exerciseId]?.[setIndex]?.completed)
          : false;
      const willComplete = !wasCompleted;

      setState((prev) => {
        const session =
          prev.activeSession && prev.activeSession.workoutId === selectedWorkoutId
            ? prev.activeSession
            : {
                dateKey: todayKey,
                workoutId: selectedWorkoutId,
                warmupDone: [],
                sets: buildInitialSets(selectedWorkoutId, prev.workoutHistory),
                startedAt: new Date().toISOString(),
              };

        const currentSets = session.sets[exerciseId] ?? [];
        const updatedSets = currentSets.map((set, idx) =>
          idx === setIndex ? { ...set, completed: willComplete } : set,
        );

        return {
          ...prev,
          activeSession: {
            ...session,
            sets: { ...session.sets, [exerciseId]: updatedSets },
          },
        };
      });

      playSoftTick(soundRef.current, vibrationRef.current);
      return willComplete;
    },
    [selectedWorkoutId, todayKey],
  );

  const finishWorkout = useCallback((): CompletedWorkoutLog | null => {
    const session = activeSessionRef.current;
    if (!session || session.workoutId !== selectedWorkoutId) return null;

    let totalSetsDone = 0;
    for (const sets of Object.values(session.sets)) {
      totalSetsDone += sets.filter((s) => s.completed).length;
    }

    if (totalSetsDone === 0) return null;

    const record: CompletedWorkoutLog = {
      id: `wk-${Date.now()}`,
      dateKey: todayKey,
      workoutId: session.workoutId,
      isPlanB: session.workoutId === 'planB',
      completedAt: new Date().toISOString(),
      totalSetsDone,
      exercises: session.sets,
    };

    setState((prev) => ({
      ...prev,
      activeSession: null,
      workoutHistory: [record, ...prev.workoutHistory],
    }));

    playTimerDoneFeedback(soundRef.current, vibrationRef.current);
    return record;
  }, [selectedWorkoutId, todayKey]);

  const discardActiveSession = useCallback(() => {
    setState((prev) => ({ ...prev, activeSession: null }));
  }, []);

  const getLastExerciseSets = useCallback(
    (exerciseId: string): SetLog[] | null => {
      const found = state.workoutHistory.find((entry) =>
        entry.exercises[exerciseId]?.some((s) => s.completed),
      );
      return found?.exercises[exerciseId] ?? null;
    },
    [state.workoutHistory],
  );

  const setProgressionStage = useCallback((stage: 1 | 2 | 3 | 4) => {
    playSoftTick(soundRef.current, vibrationRef.current);
    setState((prev) => ({ ...prev, progressionStage: stage }));
  }, []);

  const toggleShoppingItem = useCallback((id: string) => {
    playSoftTick(soundRef.current, vibrationRef.current);
    setState((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item,
      ),
    }));
  }, []);

  const resetShoppingChecks = useCallback(() => {
    setState((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.map((item) => ({ ...item, checked: false })),
    }));
  }, []);

  const addShoppingItem = useCallback((category: ShoppingCategory, name: string, note?: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    setState((prev) => ({
      ...prev,
      shoppingItems: [
        ...prev.shoppingItems,
        {
          id: `custom-${Date.now()}`,
          category,
          name: cleanName,
          note: note?.trim() || undefined,
          checked: false,
          isCustom: true,
        },
      ],
    }));
  }, []);

  const deleteShoppingItem = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.filter((item) => item.id !== id),
    }));
  }, []);

  const addWeightEntry = useCallback(
    (kg: number, dateKey?: string, note?: string) => {
      const rounded = Math.round(kg * 10) / 10;
      if (!Number.isFinite(rounded) || rounded < 30 || rounded > 200) return;
      const targetDate = dateKey || todayKey;

      setState((prev) => {
        const filtered = prev.weightEntries.filter((e) => e.dateKey !== targetDate);
        const nextEntries = [
          ...filtered,
          {
            id: `w-${Date.now()}`,
            dateKey: targetDate,
            kg: rounded,
            note: note?.trim() || undefined,
          },
        ].sort((a, b) => a.dateKey.localeCompare(b.dateKey));

        return { ...prev, weightEntries: nextEntries };
      });
    },
    [todayKey],
  );

  const deleteWeightEntry = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      weightEntries: prev.weightEntries.filter((e) => e.id !== id),
    }));
  }, []);

  const toggleSound = useCallback(() => {
    setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const toggleVibration = useCallback(() => {
    setState((prev) => ({ ...prev, vibrationEnabled: !prev.vibrationEnabled }));
  }, []);

  const exportBackupJson = useCallback(() => JSON.stringify(state, null, 2), [state]);

  const importBackupJson = useCallback((raw: string) => {
    const result = parseBackupJson(raw);
    if (result.error || !result.state) {
      return { ok: false, error: result.error ?? 'Ошибка импорта.' };
    }
    setState(result.state);
    return { ok: true };
  }, []);

  const resetAllData = useCallback(() => {
    const fresh = createInitialState();
    setState(fresh);
  }, []);

  const promptInstallPwa = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallEvent(null);
    }
  }, [installEvent]);

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      todayKey,
      todayLog,
      activeTab,
      setActiveTab,
      selectedWorkoutId,
      setSelectedWorkoutId,
      openWorkoutDay,
      toggleCreatine,
      addWater,
      toggleSleepChecked,
      toggleTodayPlanB,
      selectMealPlan,
      toggleMealDone,
      startOrResumeWorkout,
      toggleWarmupItem,
      updateSetReps,
      updateSetLoad,
      toggleSetCompleted,
      finishWorkout,
      discardActiveSession,
      getLastExerciseSets,
      setProgressionStage,
      toggleShoppingItem,
      resetShoppingChecks,
      addShoppingItem,
      deleteShoppingItem,
      addWeightEntry,
      deleteWeightEntry,
      toggleSound,
      toggleVibration,
      exportBackupJson,
      importBackupJson,
      resetAllData,
      canInstallPwa: Boolean(installEvent),
      promptInstallPwa,
    }),
    [
      state,
      todayKey,
      todayLog,
      activeTab,
      selectedWorkoutId,
      openWorkoutDay,
      toggleCreatine,
      addWater,
      toggleSleepChecked,
      toggleTodayPlanB,
      selectMealPlan,
      toggleMealDone,
      startOrResumeWorkout,
      toggleWarmupItem,
      updateSetReps,
      updateSetLoad,
      toggleSetCompleted,
      finishWorkout,
      discardActiveSession,
      getLastExerciseSets,
      setProgressionStage,
      toggleShoppingItem,
      resetShoppingChecks,
      addShoppingItem,
      deleteShoppingItem,
      addWeightEntry,
      deleteWeightEntry,
      toggleSound,
      toggleVibration,
      exportBackupJson,
      importBackupJson,
      resetAllData,
      installEvent,
      promptInstallPwa,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      <TimerProvider soundEnabled={state.soundEnabled} vibrationEnabled={state.vibrationEnabled}>
        {children}
      </TimerProvider>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp должен использоваться внутри AppProvider');
  }
  return ctx;
}
