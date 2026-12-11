import {
  Check,
  CheckCircle2,
  ChevronDown,
  Flame,
  Play,
  RotateCcw,
  TrendingUp,
  X,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useTimerActions } from '../../context/TimerContext';
import { WARMUPS, WORKOUT_ORDER, WORKOUT_PLANS } from '../../data/workouts';
import { emitCelebrationBurst, emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { RollingNumber } from '../../design-system/RollingNumber';
import type { Exercise, SetLog, WorkoutId, WorkoutSummaryData } from '../../types/app';
import {
  getEffectiveSetCount,
  getExerciseBestTotal,
  getExerciseHistory,
  resolveWorkoutExercises,
  shouldSuggestProgression,
} from '../../utils/workoutStats';
import { ExerciseCard } from './ExerciseCard';
import { ExercisePickerModal } from './ExercisePickerModal';
import { ProgressionModal } from './ProgressionModal';
import { WorkoutSummaryModal } from './WorkoutSummaryModal';

interface WorkoutPageProps {
  selectedWorkoutId: WorkoutId;
  onSelectWorkoutId: (id: WorkoutId) => void;
}

export function WorkoutPage({ selectedWorkoutId, onSelectWorkoutId }: WorkoutPageProps) {
  const {
    state,
    startWorkout,
    swapExerciseInWorkout,
    resetWorkoutOverrides,
    toggleWarmupItem,
    updateSet,
    toggleSetComplete,
    copyLastWorkoutForExercise,
    finishWorkout,
    cancelActiveWorkout,
  } = useApp();
  const { startTimer, stopTimer } = useTimerActions();

  const [progressionOpen, setProgressionOpen] = useState(false);
  const [summaryData, setSummaryData] = useState<WorkoutSummaryData | null>(null);
  const [warmupOpen, setWarmupOpen] = useState(false);
  const [swapSlotIndex, setSwapSlotIndex] = useState<number | null>(null);

  const activeSession = state.activeSession;
  const plan = WORKOUT_PLANS[selectedWorkoutId];
  const isCurrentPlanActive = activeSession?.workoutId === selectedWorkoutId;
  const isRampUpView = isCurrentPlanActive
    ? Boolean(activeSession?.isRampUp)
    : state.sickMode.rampUpRemaining > 0 && selectedWorkoutId !== 'planB';

  const exercises = useMemo(
    () =>
      resolveWorkoutExercises(
        selectedWorkoutId,
        state.workoutOverrides,
        state.customExercises,
        isCurrentPlanActive ? activeSession?.exerciseIds : undefined,
      ),
    [
      selectedWorkoutId,
      state.workoutOverrides,
      state.customExercises,
      isCurrentPlanActive,
      activeSession?.exerciseIds,
    ],
  );

  const planOverrides = state.workoutOverrides[selectedWorkoutId];
  const hasAnyOverride = Boolean(planOverrides && Object.keys(planOverrides).length > 0);

  const warmup = WARMUPS[plan.warmupType];
  const warmupDoneCount = isCurrentPlanActive
    ? warmup.items.filter((i) => activeSession?.warmupDone.includes(i.id)).length
    : 0;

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
      return sum + getEffectiveSetCount(ex.sets, isRampUpView);
    }, 0);
  }, [exercises, isCurrentPlanActive, activeSession, isRampUpView]);

  const activeExerciseIndex = useMemo(() => {
    if (!isCurrentPlanActive || !activeSession) return -1;
    return exercises.findIndex((ex) => {
      const list = activeSession.sets[ex.id] ?? [];
      return list.length === 0 || list.some((s) => !s.completed);
    });
  }, [isCurrentPlanActive, activeSession, exercises]);

  const handleToggleSet = useCallback(
    (
      exerciseId: string,
      setIndex: number,
      restSeconds: number,
      event: React.MouseEvent<HTMLButtonElement>,
      meta: { willCompleteExercise: boolean; willBeatPr: boolean },
    ) => {
      const completedNow = toggleSetComplete(exerciseId, setIndex);
      if (completedNow) {
        startTimer('rest', 'Отдых между подходами', restSeconds);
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
    [toggleSetComplete, startTimer],
  );

  const handleStartPlankTimer = useCallback(
    (seconds: number, label: string) => {
      startTimer('plank', label, seconds);
    },
    [startTimer],
  );

  const handleFinish = () => {
    const result = finishWorkout();
    if (result) {
      stopTimer();
      setSummaryData(result);
      emitCelebrationBurst('workoutFinish');
    }
  };

  const handleJumpNext = useCallback((nextExId: string) => {
    const el = document.getElementById(`exercise-card-${nextExId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const swapCurrentExercise: Exercise | null =
    swapSlotIndex !== null ? (exercises[swapSlotIndex] ?? null) : null;
  const swapDefaultId: string | null =
    swapSlotIndex !== null ? (plan.exerciseIds[swapSlotIndex] ?? null) : null;

  return (
    <div className="pb-6">
      {/* ==================== 1. FULL-BLEED ШАПКА ТРЕНИРОВКИ (Hevy + Runna) ==================== */}
      <section
        className={`-mx-4 -mt-2 px-4 pt-2 pb-5 ${
          isCurrentPlanActive ? 'hero-aura-sage' : 'hero-aura-accent'
        }`}
      >
        {/* Горизонтальный выбор дня */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {WORKOUT_ORDER.map((id) => {
            const item = WORKOUT_PLANS[id];
            const selected = id === selectedWorkoutId;
            const isRunning = activeSession?.workoutId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectWorkoutId(id)}
                className={`relative flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-100 active:scale-[0.94] ${
                  selected ? 'bg-accent text-accent-on' : 'bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                <span>{item.shortTitle}</span>
                {isRunning && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-accent-on' : 'bg-sage'}`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Заголовок + крупный счётчик подходов */}
        <div className="mt-4 flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink-muted">
              <span className="font-mono text-accent-bright tabular-nums">
                {plan.durationLabel}
              </span>
              <span className="text-ink-subtle">·</span>
              <button
                type="button"
                onClick={() => setProgressionOpen(true)}
                className="inline-flex items-center gap-1 font-bold text-ink active:scale-[0.95]"
              >
                <TrendingUp className="h-3.5 w-3.5 text-accent-bright" />
                Ступень {state.progressionStage}
              </button>
              {isRampUpView && (
                <>
                  <span className="text-ink-subtle">·</span>
                  <span className="font-bold text-steel">Вкатывание</span>
                </>
              )}
            </div>
            <h1 className="font-display mt-1.5 text-[28px] leading-[1.08] font-extrabold tracking-[-0.03em] text-ink">
              {plan.title}
            </h1>
            <p className="mt-1 text-[13px] text-ink-muted">{plan.subtitle}</p>
          </div>

          <div className="shrink-0 text-right">
            <div className="flex items-baseline justify-end gap-0.5 font-mono leading-none tabular-nums">
              <RollingNumber
                value={totalSetsCompleted}
                className={`text-[34px] font-extrabold ${
                  totalSetsCompleted > 0 ? 'text-sage' : 'text-ink'
                }`}
              />
              <span className="text-sm font-bold text-ink-subtle">/{totalSetsPlanned}</span>
            </div>
            <p className="mt-1 text-[11px] font-semibold text-ink-subtle">подходов</p>
          </div>
        </div>

        {/* Сегментированная полоса структуры тренировки (в духе Runna) */}
        <div
          className="mt-4 flex h-2.5 w-full gap-1"
          role="img"
          aria-label={`Выполнено ${totalSetsCompleted} из ${totalSetsPlanned} подходов`}
        >
          {exercises.map((ex, idx) => {
            const list = isCurrentPlanActive ? (activeSession?.sets[ex.id] ?? []) : [];
            const planned =
              list.length > 0 ? list.length : getEffectiveSetCount(ex.sets, isRampUpView);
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

        {plan.note && <p className="mt-3 text-xs leading-relaxed text-ink-muted">{plan.note}</p>}

        {/* Главная 3D-кнопка старта / завершения */}
        <div className="mt-4">
          {isCurrentPlanActive ? (
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={handleFinish}
                disabled={totalSetsCompleted === 0}
                className="btn-tactile btn-tactile-sage flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl bg-sage px-4 text-sm font-extrabold text-sage-on disabled:opacity-45"
              >
                <CheckCircle2 className="h-4.5 w-4.5" />
                Завершить тренировку ({totalSetsCompleted})
              </button>
              <button
                type="button"
                onClick={() => {
                  stopTimer();
                  cancelActiveWorkout();
                }}
                className="flex min-h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-surface text-ink-muted hover:text-ink active:scale-[0.93]"
                aria-label="Отменить текущую тренировку"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => startWorkout(selectedWorkoutId)}
                className="btn-tactile btn-tactile-accent flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl bg-accent px-5 text-[15px] font-extrabold text-accent-on"
              >
                <Play className="h-4 w-4 fill-current" />
                {isRampUpView ? 'Начать вкатывание' : 'Начать тренировку'}
              </button>
              {hasAnyOverride && (
                <button
                  type="button"
                  onClick={() => resetWorkoutOverrides(selectedWorkoutId)}
                  className="flex min-h-13 shrink-0 items-center gap-1.5 rounded-2xl bg-surface px-3.5 text-xs font-bold text-ink-muted hover:text-ink active:scale-[0.95]"
                  title="Вернуть стандартный набор упражнений"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Сброс
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ==================== 2. БЕСШОВНАЯ РАЗМИНКА (через hairline) ==================== */}
      <section className="border-y border-line py-3">
        <details
          className="disclosure"
          open={warmupOpen}
          onToggle={(e) => setWarmupOpen((e.currentTarget as HTMLDetailsElement).open)}
        >
          <summary className="flex min-h-9 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <Flame className="h-4.5 w-4.5 shrink-0 text-accent-bright" />
              <span className="truncate text-sm font-extrabold text-ink">{warmup.title}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {isCurrentPlanActive && (
                <span className="font-mono text-xs font-extrabold text-sage tabular-nums">
                  {warmupDoneCount}/{warmup.items.length}
                </span>
              )}
              <ChevronDown className="disclosure-chevron h-4 w-4 text-ink-subtle" />
            </div>
          </summary>

          {warmupOpen && (
            <ul className="mt-2.5 divide-y divide-line">
              {warmup.items.map((item) => {
                const checked = isCurrentPlanActive && activeSession.warmupDone.includes(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={(e) => {
                        if (!isCurrentPlanActive) startWorkout(selectedWorkoutId);
                        toggleWarmupItem(item.id);
                        if (!checked) emitParticlesFromEvent(e, 'setDone');
                      }}
                      className="flex min-h-11 w-full items-center justify-between gap-2.5 py-2 text-left text-[13px]"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                            checked
                              ? 'animate-check-pop bg-sage text-sage-on'
                              : 'border border-line-strong bg-surface'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <span
                          className={`min-w-0 leading-snug font-medium ${
                            checked ? 'text-ink-subtle line-through' : 'text-ink'
                          }`}
                        >
                          {item.label}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-ink-subtle">
                        {item.reps}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </details>
      </section>

      {/* ==================== 3. СПИСОК УПРАЖНЕНИЙ (табличная матрица Hevy) ==================== */}
      <section className="mt-4 space-y-6">
        {exercises.map((exercise, idx) => {
          const defaultId = plan.exerciseIds[idx];
          const isReplaced = Boolean(defaultId && defaultId !== exercise.id);

          const sets: SetLog[] =
            isCurrentPlanActive && activeSession.sets[exercise.id]
              ? activeSession.sets[exercise.id]
              : Array.from({ length: getEffectiveSetCount(exercise.sets, isRampUpView) }, () => ({
                  reps: exercise.defaultReps,
                  load: exercise.defaultLoad,
                  completed: false,
                }));

          const historyEntries = getExerciseHistory(state.workoutHistory, exercise.id, 5);
          const bestTotal = getExerciseBestTotal(state.workoutHistory, exercise.id);
          const suggestProgression = shouldSuggestProgression(state.workoutHistory, exercise);
          const nextEx = exercises[idx + 1];

          return (
            <ExerciseCard
              key={`${selectedWorkoutId}-${idx}-${exercise.id}`}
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
              suggestProgression={suggestProgression}
              showProgressionHints={state.tips.showProgressionHints}
              showEyeSafetyHint={state.tips.showEyeSafetyHint}
              onStartWorkout={() => startWorkout(selectedWorkoutId)}
              onOpenSwap={() => setSwapSlotIndex(idx)}
              onUpdateSet={updateSet}
              onToggleSetComplete={handleToggleSet}
              onCopyLast={copyLastWorkoutForExercise}
              onStartPlankTimer={handleStartPlankTimer}
              onJumpNext={() => {
                if (nextEx) handleJumpNext(nextEx.id);
              }}
            />
          );
        })}
      </section>

      {/* Шторки Bottom Sheet */}
      <ProgressionModal open={progressionOpen} onClose={() => setProgressionOpen(false)} />
      <WorkoutSummaryModal summary={summaryData} onClose={() => setSummaryData(null)} />
      <ExercisePickerModal
        open={swapSlotIndex !== null}
        currentExercise={swapCurrentExercise}
        defaultExerciseId={swapDefaultId}
        onClose={() => setSwapSlotIndex(null)}
        onSelect={(newExId, saveForFuture) => {
          if (swapSlotIndex !== null) {
            swapExerciseInWorkout(selectedWorkoutId, swapSlotIndex, newExId, saveForFuture);
          }
        }}
      />
    </div>
  );
}
