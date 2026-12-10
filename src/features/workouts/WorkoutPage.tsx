import {
  Check,
  CheckCircle2,
  ChevronDown,
  Flame,
  Info,
  Play,
  RotateCcw,
  TrendingUp,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useTimerActions } from '../../context/TimerContext';
import { WARMUPS, WORKOUT_ORDER, WORKOUT_PLANS } from '../../data/workouts';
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

  // Если уже есть активная тренировка — мягко синхронизируем выбранный план при открытии вкладки
  const activeSession = state.activeSession;
  useEffect(() => {
    if (activeSession && activeSession.workoutId !== selectedWorkoutId) {
      // Оставляем свободу просматривать другие дни, но отображаем статус активной сессии сверху
    }
  }, [activeSession, selectedWorkoutId]);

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

  const handleToggleSet = useCallback(
    (exerciseId: string, setIndex: number, restSeconds: number) => {
      const completedNow = toggleSetComplete(exerciseId, setIndex);
      if (completedNow) {
        startTimer('rest', 'Отдых между подходами', restSeconds);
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
    <div className="app-stack pb-6">
      {/* Переключатель дней программы */}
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
              className={`relative flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-transform duration-100 active:scale-[0.97] ${
                selected
                  ? 'border-accent/60 bg-accent-soft text-accent-bright'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              <span>{item.shortTitle}</span>
              {isRunning && <span className="h-1.5 w-1.5 rounded-full bg-sage" />}
            </button>
          );
        })}
      </div>

      {/* Шапка выбранной тренировки */}
      <section className="card-contain card-pad rounded-2xl border border-line bg-surface">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent-bright">
                {plan.durationLabel}
              </span>
              {isRampUpView && (
                <span className="rounded-md bg-steel-soft px-2 py-0.5 text-[11px] font-semibold text-steel">
                  Вкатывание 50–60%
                </span>
              )}
              {isCurrentPlanActive && (
                <span className="font-mono text-xs font-bold text-sage tabular-nums">
                  {totalSetsCompleted}/{totalSetsPlanned} подх.
                </span>
              )}
            </div>
            <h1 className="mt-1.5 text-lg leading-snug font-bold text-ink">{plan.title}</h1>
            <p className="mt-0.5 text-xs text-ink-muted">{plan.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={() => setProgressionOpen(true)}
            className="flex min-h-9 shrink-0 items-center gap-1 rounded-xl border border-line-strong bg-surface-raised px-2.5 py-1.5 text-xs font-semibold text-ink active:scale-[0.97]"
          >
            <TrendingUp className="h-3.5 w-3.5 text-accent-bright" />
            <span>Ст. {state.progressionStage}</span>
          </button>
        </div>

        {plan.note && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-surface-raised/65 px-3 py-2 text-xs text-ink-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-subtle" />
            <p className="leading-snug">{plan.note}</p>
          </div>
        )}

        {/* Прогресс или старт */}
        <div className="mt-3.5">
          {isCurrentPlanActive ? (
            <div className="space-y-2.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-raised">
                <div
                  className="h-full w-full origin-left rounded-full bg-sage transition-transform duration-200"
                  style={{
                    transform: `scaleX(${Math.min(1, totalSetsCompleted / Math.max(1, totalSetsPlanned))})`,
                  }}
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleFinish}
                  disabled={totalSetsCompleted === 0}
                  className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-sage px-3.5 py-2.5 text-sm font-bold text-sage-on transition-transform duration-100 active:scale-[0.98] disabled:opacity-45"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Завершить ({totalSetsCompleted})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopTimer();
                    cancelActiveWorkout();
                  }}
                  className="flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface-raised px-3 text-ink-muted hover:text-ink active:scale-[0.96]"
                  aria-label="Отменить текущую тренировку"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => startWorkout(selectedWorkoutId)}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-accent-on transition-transform duration-100 active:scale-[0.98]"
              >
                <Play className="h-4 w-4 fill-current" />
                {isRampUpView ? 'Начать вкатывание' : 'Начать тренировку'}
              </button>
              {hasAnyOverride && (
                <button
                  type="button"
                  onClick={() => resetWorkoutOverrides(selectedWorkoutId)}
                  className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-line-strong bg-surface-raised px-3 text-xs font-semibold text-ink-muted hover:text-ink active:scale-[0.97]"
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

      {/* Блок разминки (сворачиваемый) */}
      <section className="card-contain rounded-2xl border border-line bg-surface px-4 py-3">
        <details
          className="disclosure"
          open={warmupOpen}
          onToggle={(e) => setWarmupOpen((e.currentTarget as HTMLDetailsElement).open)}
        >
          <summary className="flex min-h-9 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Flame className="h-4 w-4 shrink-0 text-accent-bright" />
              <span className="truncate text-sm font-bold text-ink">{warmup.title}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {isCurrentPlanActive && (
                <span className="font-mono text-xs font-semibold text-sage tabular-nums">
                  {warmupDoneCount}/{warmup.items.length}
                </span>
              )}
              <ChevronDown className="disclosure-chevron h-4 w-4 text-ink-subtle" />
            </div>
          </summary>

          {warmupOpen && (
            <ul className="mt-3 space-y-1.5 border-t border-line pt-3">
              {warmup.items.map((item) => {
                const checked = isCurrentPlanActive && activeSession.warmupDone.includes(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isCurrentPlanActive) startWorkout(selectedWorkoutId);
                        toggleWarmupItem(item.id);
                      }}
                      className={`flex min-h-11 w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left text-xs ${
                        checked
                          ? 'border-sage/35 bg-sage-soft text-ink-muted line-through'
                          : 'border-line bg-surface-raised/60 text-ink'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            checked
                              ? 'border-sage bg-sage text-sage-on'
                              : 'border-line-strong bg-surface'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <span className="min-w-0 leading-snug">{item.label}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-ink-subtle">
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

      {/* Список карточек упражнений */}
      <section className="space-y-3">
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

      {/* Модалки */}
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
