import {
  BatteryCharging,
  BedDouble,
  Check,
  CheckCircle2,
  ChevronDown,
  Dumbbell,
  Flame,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Timer,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useTimerActions } from '../../context/TimerContext';
import { getExerciseById } from '../../data/exercises';
import { WEEKLY_SCHEDULE, WORKOUT_PLANS } from '../../data/workouts';
import { emitCelebrationBurst, emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { RollingNumber } from '../../design-system/RollingNumber';
import type {
  CustomWorkoutTemplate,
  Exercise,
  RestTimerPreset,
  SetLog,
  WorkoutId,
  WorkoutSummaryData,
} from '../../types/app';
import { analyzeAthleticBackground } from '../../utils/athleticBackgroundEngine';
import { isActiveSessionFromToday } from '../../utils/dates';
import { getBestInventorySwapAlternatives } from '../../utils/programBuilder';
import {
  computeAdaptationStatus,
  computeExerciseProgression,
  computeWorkoutSessionDirective,
} from '../../utils/progressionEngine';
import { buildSmartWarmupForExercises } from '../../utils/smartWarmup';
import { computeWeeklyMuscleVolume } from '../../utils/weeklyAnalytics';
import {
  getExerciseBestTotal,
  getExerciseHistory,
  resolveWorkoutExercises,
} from '../../utils/workoutStats';
import { CustomWorkoutModal } from './CustomWorkoutModal';
import { EquipmentInventorySheet } from './EquipmentInventorySheet';
import { ExerciseCard } from './ExerciseCard';
import { ExerciseHistorySheet } from './ExerciseHistorySheet';
import { ExercisePickerModal } from './ExercisePickerModal';
import { ProgramGeneratorSheet } from './ProgramGeneratorSheet';
import { ProgressionModal } from './ProgressionModal';
import { WorkoutSummaryModal } from './WorkoutSummaryModal';

interface WorkoutPageProps {
  selectedWorkoutId: WorkoutId;
  onSelectWorkoutId: (id: WorkoutId) => void;
  selectedRestWeekday: number | null;
  onSelectRestWeekday: (weekdayIndex: number | null) => void;
  visitNonce?: number;
}

const REST_PRESETS: RestTimerPreset[] = [45, 60, 90, 120];

function shortExerciseLabel(name: string): string {
  const words = name.split(/\s+/);
  return words.slice(0, 2).join(' ');
}

/**
 * Экран «Тренировка» v4.1 (перекомпоновка в духе Hevy / Strong / Fitbod):
 * — лента дней + пользовательские шаблоны + кнопка «+ Своя»;
 * — компактная шапка + умный бар автостарта таймера отдыха (45 / 60 / 90 / 120с);
 * — горизонтальный навигатор по упражнениям в 1 тап (без длинного скролла);
 * — чёткое зонирование активного, завершённых и предстоящих упражнений.
 */
export function WorkoutPage({
  selectedWorkoutId,
  onSelectWorkoutId,
  selectedRestWeekday,
  onSelectRestWeekday: setSelectedRestWeekday,
  visitNonce = 0,
}: WorkoutPageProps) {
  const {
    state,
    todayKey,
    startWorkout,
    startCustomWorkout,
    toggleSessionBaselinePlan,
    swapExerciseInWorkout,
    swapExerciseInCustomWorkout,
    resetWorkoutOverrides,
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
    updateRestTimerSettings,
  } = useApp();
  const { startTimer, stopTimer } = useTimerActions();

  const activeSession = isActiveSessionFromToday(state.activeSession, todayKey)
    ? state.activeSession
    : null;

  const [selectedCustomId, setSelectedCustomId] = useState<string | null>(
    () => activeSession?.customWorkoutId ?? null,
  );

  // При повторном входе на вкладку «Тренировка» или смене суток сбрасываем кастомный шаблон,
  // если он не является активной сегодняшней сессией
  useEffect(() => {
    if (visitNonce === 0) return;
    setSelectedCustomId(activeSession?.customWorkoutId ?? null);
  }, [visitNonce, activeSession?.customWorkoutId]);
  const [progressionOpen, setProgressionOpen] = useState(false);
  const [summaryData, setSummaryData] = useState<WorkoutSummaryData | null>(null);
  const [warmupOpen, setWarmupOpen] = useState(false);
  const [warmupHidden, setWarmupHidden] = useState(false);
  const [swapSlotIndex, setSwapSlotIndex] = useState<number | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<CustomWorkoutTemplate | null>(null);
  const [previewBaselinePlan, setPreviewBaselinePlan] = useState(false);
  // Ленивые флаги шторок: не монтируем закрытые модалки, пока пользователь не открыл их впервые
  const [progressionMounted, setProgressionMounted] = useState(false);
  const [swapMounted, setSwapMounted] = useState(false);
  const [builderMounted, setBuilderMounted] = useState(false);
  const [historyExercise, setHistoryExercise] = useState<Exercise | null>(null);
  const [historyMounted, setHistoryMounted] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [inventoryMounted, setInventoryMounted] = useState(false);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [generatorMounted, setGeneratorMounted] = useState(false);
  // Поэтапный рендер нижних упражнений (0 Long Tasks при 4× CPU throttling, включая выход с дня отдыха)
  const [mountStage, setMountStage] = useState(0);
  const isViewingRestDay = selectedRestWeekday !== null && !selectedCustomId;

  useEffect(() => {
    if (isViewingRestDay) {
      setMountStage(1);
      return;
    }
    setMountStage(1);
    const t2 = window.setTimeout(() => setMountStage(2), 55);
    const t3 = window.setTimeout(() => setMountStage(3), 125);
    const t4 = window.setTimeout(() => setMountStage(4), 205);
    const t5 = window.setTimeout(() => setMountStage(5), 290);
    return () => {
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
    };
  }, [isViewingRestDay]);

  useEffect(() => {
    setPreviewBaselinePlan(false);
  }, [selectedWorkoutId, selectedCustomId]);

  const activeCustomTemplate = selectedCustomId
    ? (state.customWorkouts.find((w) => w.id === selectedCustomId) ?? null)
    : null;

  const basePlan = WORKOUT_PLANS[selectedWorkoutId];
  const isCustomView = Boolean(activeCustomTemplate);

  const isCurrentPlanActive = isCustomView
    ? activeSession?.customWorkoutId === activeCustomTemplate?.id
    : activeSession?.workoutId === selectedWorkoutId && !activeSession?.customWorkoutId;

  const effectiveUseBaseline = isCurrentPlanActive
    ? Boolean(activeSession?.useBaselinePlan)
    : previewBaselinePlan;

  const statsReady = mountStage >= 1;
  const progReady = mountStage >= 2;
  const historyStatsReady = mountStage >= 3;

  const adaptation = useMemo(
    () =>
      statsReady
        ? computeAdaptationStatus(state, todayKey)
        : {
            tone: 'optimal' as const,
            shortBadge: 'Готов к росту',
            headline: '',
            avgSleep3DaysMin: null,
            lowSleepRecovery: false,
            daysSinceLastWorkout: null,
            autoSoftReturn: false,
            softReturnReason: null,
            continuousActiveWeeks: 0,
            deloadSuggested: false,
            deloadReason: null,
            deloadActive: Boolean(state.deloadActive),
          },
    [statsReady, state, todayKey],
  );

  const isDeloadView = isCurrentPlanActive
    ? Boolean(activeSession?.isDeload)
    : Boolean(state.deloadActive) && (isCustomView || selectedWorkoutId !== 'planB');

  const isRampUpView = isCurrentPlanActive
    ? Boolean(activeSession?.isRampUp)
    : !isDeloadView && adaptation.autoSoftReturn && (isCustomView || selectedWorkoutId !== 'planB');

  const naturalDirective = useMemo(
    () =>
      statsReady
        ? computeWorkoutSessionDirective(selectedWorkoutId, state, {
            customWorkoutId: activeCustomTemplate?.id,
            isRampUp: isRampUpView,
            isDeload: isDeloadView,
            forceBaseline: false,
            adaptation,
          })
        : {
            mode: 'baseline' as const,
            prevSessionFeel: null,
            bannerTitle: null,
            bannerDetail: null,
            restDeltaSec: 0,
          },
    [
      statsReady,
      selectedWorkoutId,
      state,
      activeCustomTemplate?.id,
      isRampUpView,
      isDeloadView,
      adaptation,
    ],
  );

  const sessionDirective = useMemo(
    () =>
      effectiveUseBaseline
        ? computeWorkoutSessionDirective(selectedWorkoutId, state, {
            customWorkoutId: activeCustomTemplate?.id,
            forceBaseline: true,
            adaptation,
          })
        : naturalDirective,
    [
      effectiveUseBaseline,
      selectedWorkoutId,
      state,
      activeCustomTemplate?.id,
      adaptation,
      naturalDirective,
    ],
  );

  const exercises = useMemo(() => {
    if (activeCustomTemplate) {
      const ids =
        isCurrentPlanActive && activeSession?.exerciseIds
          ? activeSession.exerciseIds
          : activeCustomTemplate.exerciseIds;
      const list: Exercise[] = [];
      for (const id of ids) {
        const ex = getExerciseById(id, state.customExercises);
        if (ex) list.push(ex);
      }
      return list;
    }
    return resolveWorkoutExercises(
      selectedWorkoutId,
      state.workoutOverrides,
      state.customExercises,
      isCurrentPlanActive ? activeSession?.exerciseIds : undefined,
    );
  }, [
    activeCustomTemplate,
    selectedWorkoutId,
    state.workoutOverrides,
    state.customExercises,
    isCurrentPlanActive,
    activeSession?.exerciseIds,
  ]);

  const planOverrides = !isCustomView ? state.workoutOverrides[selectedWorkoutId] : undefined;
  const hasAnyOverride = Boolean(planOverrides && Object.keys(planOverrides).length > 0);

  const athleticBg = useMemo(() => analyzeAthleticBackground(state.profile), [state.profile]);

  const smartWarmup = useMemo(
    () =>
      statsReady
        ? buildSmartWarmupForExercises(exercises, state.profile)
        : { totalMinutes: 2, movements: [] },
    [statsReady, exercises, state.profile],
  );
  const warmupDoneCount = isCurrentPlanActive
    ? smartWarmup.movements.filter((i) => activeSession?.warmupDone.includes(i.id)).length
    : 0;

  const weeklyMuscleMap = useMemo(() => {
    if (!progReady) return new Map();
    const rows = computeWeeklyMuscleVolume(state.workoutHistory, state.customExercises, 7);
    return new Map(rows.map((r) => [r.group, r]));
  }, [progReady, state.workoutHistory, state.customExercises]);

  const progressionMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeExerciseProgression>>();
    if (!progReady) return map;
    for (const ex of exercises) {
      const vol = weeklyMuscleMap.get(ex.muscleGroup);
      map.set(
        ex.id,
        computeExerciseProgression(ex, state, {
          isRampUp: isRampUpView,
          isDeload: isDeloadView,
          forceBaseline: effectiveUseBaseline,
          sessionDirective,
          weeklyMuscleSets: vol?.sets ?? 0,
          weeklyTargetMax: vol?.targetMax ?? 14,
          adaptation,
        }),
      );
    }
    return map;
  }, [
    progReady,
    exercises,
    state,
    isRampUpView,
    isDeloadView,
    effectiveUseBaseline,
    sessionDirective,
    weeklyMuscleMap,
    adaptation,
  ]);

  const adaptationBanner = useMemo(() => {
    if (!isCustomView && selectedWorkoutId === 'planB') return null;
    if (effectiveUseBaseline) {
      return {
        tone: 'neutral' as const,
        title: 'Включён базовый план программы',
        detail: 'Авто-адаптация временно отключена на эту тренировку',
        actionLabel: 'Включить адаптацию',
      };
    }
    if (isDeloadView) return null;
    if (naturalDirective.bannerTitle) {
      return {
        tone: naturalDirective.mode === 'push-up' ? ('up' as const) : ('down' as const),
        title: naturalDirective.bannerTitle,
        detail: naturalDirective.bannerDetail,
        actionLabel: 'Вернуть базовый план',
      };
    }
    let downCount = 0;
    let upCount = 0;
    for (const advice of progressionMap.values()) {
      if (
        advice.action === 'reps-down' ||
        advice.action === 'sets-down' ||
        advice.action === 'load-down' ||
        advice.action === 'level-down'
      ) {
        downCount += 1;
      } else if (
        advice.action === 'reps-up' ||
        advice.action === 'sets-up' ||
        advice.action === 'load-up' ||
        advice.action === 'level-up'
      ) {
        upCount += 1;
      }
    }
    if (downCount === 0 && upCount === 0) return null;
    if (downCount > 0 && upCount === 0) {
      return {
        tone: 'down' as const,
        title: `Облегчили ${downCount} упр. по прошлой тренировке`,
        detail: 'Снизили нагрузку там, где в прошлый раз было тяжело',
        actionLabel: 'Вернуть базовый план',
      };
    }
    if (upCount > 0 && downCount === 0) {
      return {
        tone: 'up' as const,
        title: `Подняли нагрузку в ${upCount} упр.`,
        detail: 'В прошлый раз был запас — сегодня шаг вперёд',
        actionLabel: 'Вернуть базовый план',
      };
    }
    return {
      tone: 'neutral' as const,
      title: 'План адаптирован под прошлую сессию',
      detail: `${upCount} упр. выше · ${downCount} упр. мягче`,
      actionLabel: 'Вернуть базовый план',
    };
  }, [
    isCustomView,
    selectedWorkoutId,
    effectiveUseBaseline,
    isDeloadView,
    naturalDirective,
    progressionMap,
  ]);

  const exerciseStatsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        historyEntries: ReturnType<typeof getExerciseHistory>;
        bestTotal: number;
      }
    >();
    if (!historyStatsReady) return map;
    for (const ex of exercises) {
      map.set(ex.id, {
        historyEntries: getExerciseHistory(state.workoutHistory, ex.id, 5),
        bestTotal: getExerciseBestTotal(state.workoutHistory, ex.id),
      });
    }
    return map;
  }, [historyStatsReady, exercises, state.workoutHistory]);

  const currentExerciseIds = useMemo(() => exercises.map((e) => e.id), [exercises]);

  const totalSetsCompleted = useMemo(() => {
    if (!isCurrentPlanActive || !activeSession) return 0;
    return exercises.reduce((sum, ex) => {
      const list = activeSession.sets[ex.id] ?? [];
      return sum + list.filter((s) => s.completed).length;
    }, 0);
  }, [isCurrentPlanActive, activeSession, exercises]);

  const totalSetsPlanned = useMemo(() => {
    return exercises.reduce((sum, ex) => {
      if (isCurrentPlanActive && activeSession?.sets[ex.id]) {
        return sum + activeSession.sets[ex.id].length;
      }
      const advice = progressionMap.get(ex.id);
      return sum + (advice?.targetSets ?? ex.sets);
    }, 0);
  }, [exercises, isCurrentPlanActive, activeSession, progressionMap]);

  const activeExerciseIndex = useMemo(() => {
    if (!isCurrentPlanActive || !activeSession) return -1;
    return exercises.findIndex((ex) => {
      const list = activeSession.sets[ex.id] ?? [];
      return list.length === 0 || list.some((s) => !s.completed);
    });
  }, [isCurrentPlanActive, activeSession, exercises]);

  const restCfg = state.restTimerSettings;

  const handleToggleSet = useCallback(
    (
      exerciseId: string,
      setIndex: number,
      exerciseRestSeconds: number,
      event: React.MouseEvent<HTMLButtonElement>,
      meta: { willCompleteExercise: boolean; willBeatPr: boolean },
    ) => {
      const completedNow = toggleSetComplete(exerciseId, setIndex);
      if (completedNow) {
        if (restCfg.autoStart) {
          const duration = restCfg.overrideExerciseRest
            ? restCfg.defaultSeconds
            : exerciseRestSeconds;
          const exObj = exercises.find((item) => item.id === exerciseId);
          const totalSetsForEx = activeSession?.sets[exerciseId]?.length ?? exObj?.sets ?? 3;
          const nextSetNum = setIndex + 2;
          const nextSetLabel =
            nextSetNum <= totalSetsForEx
              ? `Следующий подход: ${nextSetNum} из ${totalSetsForEx}`
              : 'Упражнение закрыто — переход к следующему';
          startTimer('rest', exObj ? `Отдых · ${exObj.name}` : 'Отдых между подходами', duration, {
            exerciseName: exObj?.name,
            nextSetLabel,
          });
        }
        if (meta.willBeatPr) {
          emitParticlesFromEvent(event, 'pr');
          emitCelebrationBurst('pr');
        } else if (meta.willCompleteExercise) {
          emitParticlesFromEvent(event, 'exerciseDone');
        } else {
          emitParticlesFromEvent(event, 'setDone');
        }
      }
    },
    [toggleSetComplete, startTimer, restCfg, exercises, activeSession?.sets],
  );

  const handleStartPlankTimer = useCallback(
    (seconds: number, label: string) => {
      startTimer('plank', label, seconds);
    },
    [startTimer],
  );

  const handleQuickRestTimer = useCallback(
    (seconds: number) => {
      startTimer('rest', `Отдых · ${seconds}с`, seconds);
    },
    [startTimer],
  );

  const handleStartCurrent = () => {
    startTransition(() => {
      if (activeCustomTemplate) {
        startCustomWorkout(activeCustomTemplate.id, effectiveUseBaseline);
      } else {
        startWorkout(selectedWorkoutId, undefined, effectiveUseBaseline);
      }
    });
  };

  const handleToggleBaselinePlan = () => {
    const nextBaseline = !effectiveUseBaseline;
    if (isCurrentPlanActive) {
      toggleSessionBaselinePlan(nextBaseline);
    } else {
      setPreviewBaselinePlan(nextBaseline);
    }
  };

  const handleFinish = () => {
    const result = finishWorkout();
    if (result) {
      stopTimer();
      setSummaryData(result);
      emitCelebrationBurst('workoutFinish');
    }
  };

  const handleJumpToExercise = useCallback((exId: string) => {
    const el = document.getElementById(`exercise-card-${exId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const swapCurrentExercise: Exercise | null =
    swapSlotIndex !== null ? (exercises[swapSlotIndex] ?? null) : null;
  const swapDefaultId: string | null =
    swapSlotIndex !== null
      ? activeCustomTemplate
        ? (activeCustomTemplate.exerciseIds[swapSlotIndex] ?? null)
        : (basePlan.exerciseIds[swapSlotIndex] ?? null)
      : null;

  const restDayItem =
    selectedRestWeekday !== null
      ? (WEEKLY_SCHEDULE.find((item) => item.weekdayIndex === selectedRestWeekday) ?? null)
      : null;

  const displayTitle = activeCustomTemplate ? activeCustomTemplate.title : basePlan.title;
  const displaySubtitle = activeCustomTemplate ? activeCustomTemplate.subtitle : basePlan.subtitle;
  const displayDuration = activeCustomTemplate
    ? `${exercises.length} упр. · ~${Math.max(15, exercises.length * 6)} мин`
    : basePlan.durationLabel;

  return (
    <div className="pb-6">
      {/* ==================== 1. КОМПАКТНАЯ ШАПКА + ЧИСТЫЕ ДНИ НЕДЕЛИ (Пн–Вс) ==================== */}
      <section
        className={`-mx-4 -mt-2 px-4 pt-2 pb-4 ${
          restDayItem
            ? 'hero-aura-accent'
            : isCurrentPlanActive
              ? 'hero-aura-done'
              : 'hero-aura-accent'
        }`}
      >
        {/* 7-дневный селектор дней недели: только Пн, Вт, Ср, Чт, Пт, Сб, Вс */}
        <div className="grid grid-cols-7 gap-1.5" role="tablist" aria-label="Дни недели">
          {WEEKLY_SCHEDULE.map((day) => {
            const isRestDay = day.workoutId === null;
            const selected = isRestDay
              ? selectedRestWeekday === day.weekdayIndex && !isCustomView
              : selectedRestWeekday === null &&
                !isCustomView &&
                selectedWorkoutId === day.workoutId;
            const isRunning =
              !isRestDay &&
              activeSession?.workoutId === day.workoutId &&
              !activeSession?.customWorkoutId;

            return (
              <button
                key={day.weekdayIndex}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={day.fullDay}
                onClick={() => {
                  startTransition(() => {
                    setSelectedCustomId(null);
                    if (day.workoutId) {
                      setSelectedRestWeekday(null);
                      onSelectWorkoutId(day.workoutId);
                    } else {
                      setSelectedRestWeekday(day.weekdayIndex);
                    }
                  });
                }}
                className={`flex min-h-11 flex-col items-center justify-center rounded-2xl py-1.5 transition-transform duration-100 active:scale-[0.94] ${
                  selected
                    ? 'btn-primary bg-accent text-accent-on'
                    : 'btn-subtle bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                <span className="text-[12.5px] leading-none font-semibold">{day.shortDay}</span>
                <span className="mt-1 flex h-1.5 w-1.5 items-center justify-center">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isRunning
                        ? selected
                          ? 'bg-accent-on'
                          : 'bg-sage'
                        : isRestDay
                          ? selected
                            ? 'bg-accent-on/55'
                            : 'bg-ink-subtle/35'
                          : selected
                            ? 'bg-accent-on'
                            : 'bg-accent'
                    }`}
                  />
                </span>
              </button>
            );
          })}
        </div>

        {/* Вторая компактная строка: План Б · Пользовательские шаблоны · + Своя */}
        <div className="no-scrollbar mt-2 flex snap-x snap-proximity gap-1.5 overflow-x-auto pb-0.5">
          {(() => {
            const selected =
              selectedRestWeekday === null && !isCustomView && selectedWorkoutId === 'planB';
            const isRunning =
              activeSession?.workoutId === 'planB' && !activeSession?.customWorkoutId;
            return (
              <button
                type="button"
                onClick={() => {
                  setSelectedCustomId(null);
                  setSelectedRestWeekday(null);
                  onSelectWorkoutId('planB');
                }}
                className={`relative flex min-h-8 shrink-0 snap-start items-center gap-1.5 rounded-full px-3 text-[11.5px] font-bold ${
                  selected
                    ? 'btn-primary bg-accent text-accent-on'
                    : 'btn-subtle bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                <Zap className="h-3 w-3" />
                <span>План Б · 15 мин</span>
                {isRunning && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-accent-on' : 'bg-sage'}`}
                  />
                )}
              </button>
            );
          })()}

          {state.customWorkouts.map((tpl) => {
            const selected = selectedCustomId === tpl.id;
            const isRunning = activeSession?.customWorkoutId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSelectedRestWeekday(null);
                  setSelectedCustomId(tpl.id);
                }}
                className={`relative flex min-h-8 shrink-0 snap-start items-center gap-1.5 rounded-full px-3 text-[11.5px] font-bold ${
                  selected
                    ? 'btn-primary bg-accent text-accent-on'
                    : 'btn-subtle bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                <span className="max-w-[9rem] truncate">{tpl.title}</span>
                {isRunning && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-accent-on' : 'bg-sage'}`}
                  />
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setEditingTemplate(null);
              setBuilderMounted(true);
              setBuilderOpen(true);
            }}
            className="btn-subtle flex min-h-8 shrink-0 snap-start items-center gap-1 rounded-full bg-accent-soft px-3 text-[11.5px] font-semibold text-accent-bright"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
            Своя
          </button>

          <button
            type="button"
            onClick={() => {
              setInventoryMounted(true);
              setInventoryOpen(true);
            }}
            className="btn-subtle flex min-h-8 shrink-0 snap-start items-center gap-1.5 rounded-full bg-surface px-3 text-[11.5px] font-bold text-ink-muted hover:text-ink"
          >
            <Dumbbell className="h-3 w-3 text-accent-bright" />
            <span>Инвентарь ({state.equipmentInventory.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setGeneratorMounted(true);
              setGeneratorOpen(true);
            }}
            className="btn-subtle flex min-h-8 shrink-0 snap-start items-center gap-1.5 rounded-full bg-surface px-3 text-[11.5px] font-bold text-ink-muted hover:text-ink"
          >
            <Sparkles className="h-3 w-3 text-accent-bright" />
            <span>Подобрать план</span>
          </button>
        </div>

        {restDayItem ? (
          <div className="animate-reveal mt-4 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sage">
                  <BedDouble className="h-3.5 w-3.5" />
                  День восстановления
                </span>
                <h1 className="font-display mt-1 text-[30px] leading-[1.06] font-bold tracking-[-0.03em] text-ink">
                  {restDayItem.fullDay}
                </h1>
                <p className="mt-1 text-[13px] leading-snug text-ink-muted">
                  {restDayItem.sublabel}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedRestWeekday(null);
                  onSelectWorkoutId('planB');
                  startWorkout('planB');
                }}
                className="btn-primary flex min-h-12 items-center justify-center gap-1.5 rounded-2xl bg-accent px-3 text-xs font-semibold text-accent-on"
              >
                <Zap className="h-3.5 w-3.5" />
                План Б · 15 мин
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingTemplate(null);
                  setBuilderMounted(true);
                  setBuilderOpen(true);
                }}
                className="btn-subtle flex min-h-12 items-center justify-center gap-1.5 rounded-2xl bg-surface px-3 text-xs font-semibold text-ink"
              >
                <Plus className="h-3.5 w-3.5 text-accent-bright" />
                Собрать свою
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Компактный заголовок дня недели + счётчик подходов */}
            <div className="mt-3.5 flex items-end justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold text-ink-muted">
                  <span className="metric-inline text-accent-bright">{displayDuration}</span>
                  <span className="text-ink-subtle">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setProgressionMounted(true);
                      setProgressionOpen(true);
                    }}
                    className="inline-flex items-center gap-1 font-bold text-ink active:scale-[0.95]"
                  >
                    <TrendingUp className="h-3 w-3 text-accent-bright" />
                    Ступень {state.progressionStage}
                  </button>
                  {activeCustomTemplate && (
                    <>
                      <span className="text-ink-subtle">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTemplate(activeCustomTemplate);
                          setBuilderMounted(true);
                          setBuilderOpen(true);
                        }}
                        className="inline-flex items-center gap-1 font-bold text-accent-bright"
                      >
                        <Pencil className="h-3 w-3" />
                        Изм.
                      </button>
                    </>
                  )}
                  {isDeloadView && (
                    <>
                      <span className="text-ink-subtle">·</span>
                      <span className="font-bold text-water-bright">Разгрузка −30%</span>
                    </>
                  )}
                  {!isDeloadView && isRampUpView && (
                    <>
                      <span className="text-ink-subtle">·</span>
                      <span className="font-bold text-pause-bright">Мягкий вход</span>
                    </>
                  )}
                  {!isDeloadView && !isRampUpView && adaptation.lowSleepRecovery && (
                    <>
                      <span className="text-ink-subtle">·</span>
                      <span className="font-bold text-accent-bright">Сон &lt; 6ч</span>
                    </>
                  )}
                </div>
                <h1 className="font-display mt-1 text-[30px] leading-[1.06] font-bold tracking-[-0.03em] text-ink">
                  {displayTitle}
                </h1>
                {displaySubtitle && (
                  <p className="mt-1 text-[13px] leading-snug text-ink-muted">{displaySubtitle}</p>
                )}
              </div>

              <div className="shrink-0 text-right">
                <div className="metric-display flex items-baseline justify-end gap-0.5 leading-none">
                  <RollingNumber
                    value={totalSetsCompleted}
                    className={`text-[32px] font-bold ${
                      totalSetsCompleted > 0 ? 'text-sage' : 'text-ink'
                    }`}
                  />
                  <span className="metric-inline text-[12.5px] font-medium text-ink-subtle">
                    /{totalSetsPlanned}
                  </span>
                </div>
                <p className="mt-1 text-[11px] font-medium text-ink-subtle">подходов</p>
              </div>
            </div>

            {/* Сегментированная полоса прогресса */}
            <div
              className="mt-3 flex h-2 w-full gap-1"
              role="img"
              aria-label={`Выполнено ${totalSetsCompleted} из ${totalSetsPlanned} подходов`}
            >
              {exercises.map((ex, idx) => {
                const list = isCurrentPlanActive ? (activeSession?.sets[ex.id] ?? []) : [];
                const planned =
                  list.length > 0
                    ? list.length
                    : (progressionMap.get(ex.id)?.targetSets ?? ex.sets);
                const done = list.filter((s) => s.completed).length;
                const ratio = planned > 0 ? Math.min(1, done / planned) : 0;
                const isActiveSlot = isCurrentPlanActive && idx === activeExerciseIndex;

                return (
                  <div
                    key={`seg-${ex.id}-${idx}`}
                    className="relative h-full overflow-hidden rounded-full bg-surface-raised"
                    style={{ flexGrow: planned }}
                  >
                    <div
                      className={`bar-scale-smooth h-full w-full rounded-full ${
                        ratio >= 1 ? 'bg-sage' : isActiveSlot ? 'bg-accent' : 'bg-accent-bright'
                      }`}
                      style={{ transform: `scaleX(${ratio})` }}
                    />
                  </div>
                );
              })}
            </div>

            {/* Главная кнопка старта / завершения */}
            <div className="mt-3.5">
              {isCurrentPlanActive ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleFinish}
                    disabled={totalSetsCompleted === 0}
                    className="btn-primary flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-sage px-4 text-sm font-semibold text-sage-on disabled:opacity-45"
                  >
                    <CheckCircle2 className="h-4.5 w-4.5" />
                    Завершить ({totalSetsCompleted})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopTimer();
                      cancelActiveWorkout();
                    }}
                    className="btn-subtle flex min-h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-ink-muted hover:text-ink"
                    aria-label="Отменить текущую тренировку"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleStartCurrent}
                    className="btn-primary flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-accent px-5 text-sm font-semibold text-accent-on"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {isDeloadView
                      ? 'Начать разгрузку'
                      : isRampUpView
                        ? 'Начать мягкий вход'
                        : 'Начать тренировку'}
                  </button>
                  {hasAnyOverride && (
                    <button
                      type="button"
                      onClick={() => resetWorkoutOverrides(selectedWorkoutId)}
                      className="btn-subtle flex min-h-12 shrink-0 items-center gap-1.5 rounded-2xl bg-surface px-3.5 text-xs font-bold text-ink-muted hover:text-ink"
                      title="Вернуть стандартный набор упражнений"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Сброс
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Верхний баннер реальной двусторонней адаптации плана с откатом к базовому в 1 тап */}
            {adaptationBanner && (
              <div
                className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs ${
                  adaptationBanner.tone === 'down'
                    ? 'bg-water-soft'
                    : adaptationBanner.tone === 'up'
                      ? 'bg-sage-soft'
                      : 'bg-surface'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  {adaptationBanner.tone === 'down' ? (
                    <TrendingDown className="mt-0.5 h-4 w-4 shrink-0 text-water-bright" />
                  ) : adaptationBanner.tone === 'up' ? (
                    <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-sage" />
                  ) : (
                    <SlidersHorizontal className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
                  )}
                  <div className="min-w-0">
                    <p className="leading-snug font-semibold text-ink">{adaptationBanner.title}</p>
                    {adaptationBanner.detail && (
                      <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                        {adaptationBanner.detail}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleBaselinePlan}
                  className="btn-subtle shrink-0 rounded-full bg-surface-raised px-3 py-1.5 text-[11px] font-semibold text-ink active:scale-[0.95]"
                >
                  {adaptationBanner.actionLabel}
                </button>
              </div>
            )}

            {/* Компактная плашка авто-разгрузки (появляется только при усталости / 5+ нед. подряд или когда активна) */}
            {(adaptation.deloadSuggested || state.deloadActive) &&
              selectedWorkoutId !== 'planB' && (
                <div
                  className={`mt-2.5 flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs ${
                    state.deloadActive ? 'bg-water-soft' : 'bg-accent-soft'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <BatteryCharging
                      className={`h-4 w-4 shrink-0 ${
                        state.deloadActive ? 'text-water-bright' : 'text-accent-bright'
                      }`}
                    />
                    <span className="truncate font-bold text-ink">
                      {state.deloadActive
                        ? 'Разгрузочная сессия (−30%)'
                        : 'Пора разгрузиться (−30%)'}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDeloadActive(!state.deloadActive)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        state.deloadActive ? 'bg-surface text-ink' : 'bg-accent text-accent-on'
                      }`}
                    >
                      {state.deloadActive ? 'Обычная' : 'Включить'}
                    </button>
                    {!state.deloadActive && (
                      <button
                        type="button"
                        onClick={dismissDeloadSuggestion}
                        className="flex h-7 w-7 items-center justify-center rounded-full text-ink-subtle hover:text-ink"
                        aria-label="Скрыть разгрузку"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

            {/* Умный бар автостарта таймера отдыха + быстрые пресеты (45с / 60с / 90с / 120с) */}
            {statsReady && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface/85 px-3 py-2">
                <button
                  type="button"
                  onClick={() => updateRestTimerSettings({ autoStart: !restCfg.autoStart })}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold"
                  aria-pressed={restCfg.autoStart}
                >
                  <Timer
                    className={`h-3.5 w-3.5 ${restCfg.autoStart ? 'text-accent-bright' : 'text-ink-subtle'}`}
                  />
                  <span className={restCfg.autoStart ? 'text-ink' : 'text-ink-subtle'}>
                    Автоотдых {restCfg.autoStart ? 'вкл' : 'выкл'}
                  </span>
                </button>

                <div className="flex items-center gap-1">
                  {REST_PRESETS.map((sec) => {
                    const active = restCfg.overrideExerciseRest && restCfg.defaultSeconds === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => {
                          if (active) {
                            updateRestTimerSettings({ overrideExerciseRest: false });
                          } else {
                            updateRestTimerSettings({
                              defaultSeconds: sec,
                              overrideExerciseRest: true,
                              autoStart: true,
                            });
                          }
                          if (isCurrentPlanActive) {
                            handleQuickRestTimer(sec);
                          }
                        }}
                        className={`rounded-full px-2.5 py-1 metric-inline text-[11px] font-semibold transition-transform duration-100 active:scale-[0.93] ${
                          active
                            ? 'bg-accent text-accent-on'
                            : 'bg-surface-raised text-ink-muted hover:text-ink'
                        }`}
                        title={
                          isCurrentPlanActive
                            ? `Запустить отдых ${sec}с и выбрать как пресет`
                            : `Фиксировать отдых ${sec}с`
                        }
                      >
                        {sec}с
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {!restDayItem && (
        <>
          {/* ==================== 2. БЫСТРЫЙ ГОРИЗОНТАЛЬНЫЙ НАВИГАТОР ПО УПРАЖНЕНИЯМ ==================== */}
          {statsReady && (
            <nav
              aria-label="Навигатор упражнений"
              className="no-scrollbar -mx-4 flex snap-x snap-proximity gap-1.5 overflow-x-auto border-y border-line bg-canvas px-4 py-2.5"
            >
              {exercises.map((ex, idx) => {
                const list = isCurrentPlanActive ? (activeSession?.sets[ex.id] ?? []) : [];
                const planned =
                  list.length > 0
                    ? list.length
                    : (progressionMap.get(ex.id)?.targetSets ?? ex.sets);
                const done = list.filter((s) => s.completed).length;
                const isFinished = isCurrentPlanActive && planned > 0 && done >= planned;
                const isCurrent = isCurrentPlanActive && idx === activeExerciseIndex;

                return (
                  <button
                    key={`nav-${ex.id}-${idx}`}
                    type="button"
                    onClick={() => handleJumpToExercise(ex.id)}
                    className={`inline-flex shrink-0 snap-start items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-bold transition-transform duration-100 active:scale-[0.95] ${
                      isFinished
                        ? 'bg-sage-soft text-sage'
                        : isCurrent
                          ? 'btn-primary bg-accent text-accent-on'
                          : 'bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    {isFinished ? (
                      <Check className="h-3 w-3 shrink-0 stroke-[3]" />
                    ) : (
                      <span className="metric-inline text-[10.5px] opacity-80">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    )}
                    <span className="max-w-[7.5rem] truncate">{shortExerciseLabel(ex.name)}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* ==================== 3. УМНАЯ РАЗМИНКА ПОД ГРУППЫ МЫШЦ (2–3 мин) ==================== */}
          {!warmupHidden && mountStage >= 1 && (
            <section className="border-b border-line py-2.5">
              <details
                className="disclosure"
                open={warmupOpen}
                onToggle={(e) => setWarmupOpen((e.currentTarget as HTMLDetailsElement).open)}
              >
                <summary className="flex min-h-9 items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Flame className="h-4 w-4 shrink-0 text-accent-bright" />
                    <span className="truncate text-[13px] font-semibold text-ink">
                      Умная разминка · {smartWarmup.totalMinutes} мин
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {isCurrentPlanActive && (
                      <span className="metric-inline text-xs font-semibold text-sage">
                        {warmupDoneCount}/{smartWarmup.movements.length}
                      </span>
                    )}
                    <ChevronDown className="disclosure-chevron h-4 w-4 text-ink-subtle" />
                  </div>
                </summary>

                {warmupOpen && (
                  <div className="mt-2 space-y-1.5">
                    <ul className="divide-y divide-line">
                      {smartWarmup.movements.map((item) => {
                        const checked = Boolean(
                          isCurrentPlanActive && activeSession?.warmupDone.includes(item.id),
                        );
                        return (
                          <li
                            key={item.id}
                            className="flex min-h-12 items-center justify-between gap-2 py-2"
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                if (!isCurrentPlanActive) handleStartCurrent();
                                toggleWarmupItem(item.id);
                                if (!checked) emitParticlesFromEvent(e, 'setDone');
                              }}
                              className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                            >
                              <span
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                                  checked
                                    ? 'animate-check-pop bg-sage text-sage-on'
                                    : 'border border-line-strong bg-surface'
                                }`}
                              >
                                {checked && <Check className="h-3 w-3 stroke-[3]" />}
                              </span>
                              <span className="min-w-0">
                                <span
                                  className={`block text-[13px] leading-snug font-bold ${
                                    checked ? 'text-ink-subtle line-through' : 'text-ink'
                                  }`}
                                >
                                  {item.title}
                                </span>
                                <span className="block text-[11px] text-ink-muted">{item.cue}</span>
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleStartPlankTimer(item.durationSec, item.title)}
                              className="btn-subtle inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-surface-raised px-2.5 metric-inline text-[11px] font-semibold text-accent-bright"
                              aria-label={`Таймер ${item.durationSec} сек для ${item.title}`}
                            >
                              <Timer className="h-3 w-3" />
                              {item.durationSec}с
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => setWarmupHidden(true)}
                        className="text-[11px] font-bold text-ink-subtle hover:text-ink"
                      >
                        Скрыть разминку
                      </button>
                    </div>
                  </div>
                )}
              </details>
            </section>
          )}

          {/* ==================== 4. СПИСОК УПРАЖНЕНИЙ (чёткое зонирование: сейчас / готово / дальше) ==================== */}
          <section className="mt-4 space-y-5">
            {(mountStage >= 5
              ? exercises
              : mountStage >= 4
                ? exercises.slice(0, 4)
                : mountStage >= 3
                  ? exercises.slice(0, 2)
                  : mountStage >= 1
                    ? exercises.slice(0, 1)
                    : []
            ).map((exercise, idx) => {
              const defaultId = activeCustomTemplate
                ? activeCustomTemplate.exerciseIds[idx]
                : basePlan.exerciseIds[idx];
              const isReplaced = Boolean(defaultId && defaultId !== exercise.id);
              const advice = progressionMap.get(exercise.id) ?? {
                exerciseId: exercise.id,
                action: 'baseline' as const,
                badge: 'Старт',
                deltaSummary: null,
                reason: '',
                targetSets: exercise.sets,
                targetReps: exercise.defaultReps,
                targetLoad: exercise.defaultLoad,
                targetRestSeconds: exercise.restSeconds,
                readinessPct: 15,
                tierLevel: 1,
                tierTotal: 1,
              };

              const sets: SetLog[] =
                isCurrentPlanActive && activeSession?.sets[exercise.id]
                  ? activeSession.sets[exercise.id]
                  : Array.from({ length: advice.targetSets }, () => ({
                      reps: advice.targetReps,
                      load: advice.targetLoad || exercise.defaultLoad,
                      completed: false,
                    }));

              const stats = exerciseStatsMap.get(exercise.id);
              const historyEntries = stats?.historyEntries ?? [];
              const bestTotal = stats?.bestTotal ?? 0;
              const nextEx = exercises[idx + 1];
              const recentLevelUp = state.levelUpHistory.find(
                (r) =>
                  r.dateKey === todayKey &&
                  r.toExerciseId === exercise.id &&
                  r.slotIndex === idx &&
                  r.workoutId === selectedWorkoutId,
              );

              return (
                <ExerciseCard
                  key={`${activeCustomTemplate?.id ?? selectedWorkoutId}-${idx}-${exercise.id}`}
                  exercise={exercise}
                  index={idx}
                  totalExercises={exercises.length}
                  isReplaced={isReplaced}
                  isSessionActive={isCurrentPlanActive}
                  isCurrentActive={isCurrentPlanActive && idx === activeExerciseIndex}
                  isRampUp={isRampUpView}
                  sets={sets}
                  historyEntries={historyEntries}
                  bestTotal={bestTotal}
                  progression={advice}
                  effort={
                    isCurrentPlanActive ? activeSession?.exerciseEffort?.[exercise.id] : undefined
                  }
                  canRevertLevelUp={
                    recentLevelUp
                      ? {
                          fromExerciseId: recentLevelUp.fromExerciseId,
                          fromExerciseName: recentLevelUp.fromName,
                        }
                      : null
                  }
                  showProgressionHints={state.tips.showProgressionHints}
                  showEyeSafetyHint={state.tips.showEyeSafetyHint}
                  soundEnabled={state.soundEnabled}
                  vibrationEnabled={state.vibrationEnabled}
                  onStartWorkout={handleStartCurrent}
                  onOpenSwap={() => {
                    setSwapMounted(true);
                    setSwapSlotIndex(idx);
                  }}
                  getQuickSwapAlternatives={() =>
                    getBestInventorySwapAlternatives(
                      exercise,
                      state.equipmentInventory,
                      state.customExercises,
                      currentExerciseIds,
                      3,
                      athleticBg.sensitiveJoints,
                    )
                  }
                  onQuickSwapToday={(newExId) => {
                    if (activeCustomTemplate) {
                      swapExerciseInCustomWorkout(activeCustomTemplate.id, idx, newExId, false);
                    } else {
                      swapExerciseInWorkout(selectedWorkoutId, idx, newExId, false);
                    }
                  }}
                  showWarmupSet={
                    idx === 0 &&
                    !exercise.isTimed &&
                    (isCustomView || selectedWorkoutId !== 'planB')
                  }
                  warmupSetDone={Boolean(activeSession?.warmupSetsDone?.[exercise.id])}
                  onToggleWarmupSet={() => toggleWarmupSetDone(exercise.id)}
                  onOpenHistory={(ex) => {
                    setHistoryMounted(true);
                    setHistoryExercise(ex);
                  }}
                  onUpdateSet={updateSet}
                  onToggleSetComplete={handleToggleSet}
                  onSetEffort={setExerciseEffort}
                  onAcceptLevelUp={(nextExerciseId) =>
                    acceptExerciseLevelUp(
                      selectedWorkoutId,
                      idx,
                      exercise.id,
                      nextExerciseId,
                      activeCustomTemplate?.id,
                    )
                  }
                  onRevertLevelUp={(prevExerciseId) =>
                    revertExerciseLevelUp(
                      selectedWorkoutId,
                      idx,
                      prevExerciseId,
                      activeCustomTemplate?.id,
                    )
                  }
                  onAcceptStepDown={(easierExerciseId) =>
                    acceptTemporaryStepDown(
                      selectedWorkoutId,
                      idx,
                      easierExerciseId,
                      activeCustomTemplate?.id,
                    )
                  }
                  onCopyLast={copyLastWorkoutForExercise}
                  onStartRestTimer={handleQuickRestTimer}
                  onJumpNext={() => {
                    if (nextEx) handleJumpToExercise(nextEx.id);
                  }}
                />
              );
            })}
          </section>
        </>
      )}

      {/* Шторки Bottom Sheet (монтируются только при первом открытии — 0 нагрузки на переключение вкладки) */}
      {progressionMounted && (
        <ProgressionModal open={progressionOpen} onClose={() => setProgressionOpen(false)} />
      )}
      {historyMounted && (
        <ExerciseHistorySheet exercise={historyExercise} onClose={() => setHistoryExercise(null)} />
      )}
      {summaryData !== null && (
        <WorkoutSummaryModal summary={summaryData} onClose={() => setSummaryData(null)} />
      )}
      {swapMounted && (
        <ExercisePickerModal
          open={swapSlotIndex !== null}
          currentExercise={swapCurrentExercise}
          defaultExerciseId={swapDefaultId}
          onClose={() => setSwapSlotIndex(null)}
          onSelect={(newExId, saveForFuture) => {
            if (swapSlotIndex !== null) {
              if (activeCustomTemplate) {
                swapExerciseInCustomWorkout(
                  activeCustomTemplate.id,
                  swapSlotIndex,
                  newExId,
                  saveForFuture,
                );
              } else {
                swapExerciseInWorkout(selectedWorkoutId, swapSlotIndex, newExId, saveForFuture);
              }
            }
          }}
        />
      )}
      {builderMounted && (
        <CustomWorkoutModal
          open={builderOpen}
          editingTemplate={editingTemplate}
          onClose={() => setBuilderOpen(false)}
          onSaved={(tpl, startNow) => {
            setSelectedRestWeekday(null);
            setSelectedCustomId(tpl.id);
            if (startNow) {
              startCustomWorkout(tpl.id);
            }
          }}
          onDeleted={(deletedId) => {
            if (selectedCustomId === deletedId) {
              setSelectedCustomId(null);
            }
          }}
        />
      )}
      {inventoryMounted && (
        <EquipmentInventorySheet
          open={inventoryOpen}
          onClose={() => setInventoryOpen(false)}
          onOpenProgramGenerator={() => {
            setInventoryOpen(false);
            setGeneratorMounted(true);
            setGeneratorOpen(true);
          }}
        />
      )}
      {generatorMounted && (
        <ProgramGeneratorSheet open={generatorOpen} onClose={() => setGeneratorOpen(false)} />
      )}
    </div>
  );
}
