import {
  AlertTriangle,
  ArrowDown,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CopyCheck,
  Eye,
  Flame,
  History,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Timer,
  TrendingUp,
  Trophy,
  Wind,
} from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';
import { ExerciseDiagram } from '../components/ExerciseDiagram';
import { ProgressionModal } from '../components/ProgressionModal';
import { WorkoutSummaryModal } from '../components/WorkoutSummaryModal';
import { useApp } from '../context/AppContext';
import { useTimerActions } from '../context/TimerContext';
import { WARMUPS, WORKOUT_ORDER, WORKOUT_PLANS } from '../data/workouts';
import type { Exercise, SetLog, WorkoutSummaryData } from '../types/app';
import { formatSeconds, formatShortDate } from '../utils/dates';
import {
  type ExerciseHistoryEntry,
  getEffectiveSetCount,
  getExerciseBestTotal,
  getExerciseHistory,
  parseUpperRepBound,
  shouldSuggestProgression,
} from '../utils/workoutStats';

interface ExerciseCardProps {
  ex: Exercise;
  exIndex: number;
  hasNext: boolean;
  sets: SetLog[];
  historyEntries: ExerciseHistoryEntry[];
  bestTotal: number;
  progressionReady: boolean;
  onUpdateLoad: (exerciseId: string, setIndex: number, nextLoad: string) => void;
  onUpdateReps: (exerciseId: string, setIndex: number, nextReps: number) => void;
  onApplyLast: (exerciseId: string) => void;
  onToggleSet: (ex: Exercise, setIndex: number) => void;
  onStartPlank: (seconds: number) => void;
  onJumpNext: (nextIndex: number) => void;
}

const ExerciseCard = memo(function ExerciseCard({
  ex,
  exIndex,
  hasNext,
  sets,
  historyEntries,
  bestTotal,
  progressionReady,
  onUpdateLoad,
  onUpdateReps,
  onApplyLast,
  onToggleSet,
  onStartPlank,
  onJumpNext,
}: ExerciseCardProps) {
  // Скрытая SVG-диаграмма и мини-история монтируются в DOM только при раскрытии
  const [techOpen, setTechOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [plankPreset, setPlankPreset] = useState<number>(45);

  const lastEntry = historyEntries[0] ?? null;
  const exDoneCount = sets.filter((s) => s.completed).length;
  const allExDone = exDoneCount === sets.length && sets.length > 0;

  const currentCompletedSum = sets.reduce((acc, s) => (s.completed ? acc + s.reps : acc), 0);
  const isNewPrLive = bestTotal > 0 && currentCompletedSum > bestTotal;
  const upperRepCap = parseUpperRepBound(ex.repsLabel);

  return (
    <article
      id={`exercise-card-${exIndex}`}
      className={`card-contain scroll-mt-16 rounded-3xl border p-4 ${
        allExDone ? 'border-sage/35 bg-[#151E19]' : 'border-white/10 bg-surface'
      }`}
    >
      {/* Заголовок упражнения */}
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs font-bold text-amber-bright">0{exIndex + 1}</span>
            <span className="rounded-md border border-white/10 bg-surface-raised px-2 py-0.5 text-[11px] font-semibold text-ink-muted">
              {ex.equipment}
            </span>
            <span className="rounded-md bg-white/6 px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-muted tabular-nums">
              {sets.length} × {ex.repsLabel}
            </span>
            <span className="rounded-md bg-white/6 px-2 py-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
              отдых {formatSeconds(ex.restSeconds)}
            </span>
            {isNewPrLive ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber px-2 py-0.5 text-[10px] font-extrabold text-[#14120E]">
                <Trophy className="h-3 w-3" />
                Новый PR!
              </span>
            ) : null}
          </div>
          <h3 className="text-base font-extrabold leading-snug text-ink">{ex.name}</h3>
          <p className="text-xs text-ink-muted">{ex.shortCue}</p>
        </div>

        {allExDone ? (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sage text-[#101712]">
            <Check className="h-4 w-4" strokeWidth={3} />
          </span>
        ) : null}
      </div>

      {/* Автоматическая мягкая подсказка прогрессии (2 раза подряд закрыта верхняя граница) */}
      {progressionReady ? (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber/35 bg-amber-soft px-3 py-2 text-xs">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-bright" />
          <p className="leading-snug text-ink">
            <strong className="text-amber-bright">Готов к прогрессии:</strong> 2 тренировки подряд
            закрыта верхняя граница ({upperRepCap}
            {ex.isTimed ? 'с' : ''}). Добавь медленный темп 3с вниз или перейди на следующую
            ступень.
          </p>
        </div>
      ) : null}

      {/* Подсказка «Прошлый раз» + кнопка «Как в прошлый раз» + мини-история */}
      <div className="mt-2.5 rounded-xl border border-white/6 bg-canvas px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <History className="h-3.5 w-3.5 shrink-0 text-amber" />
            {lastEntry ? (
              <span className="truncate font-mono text-ink-muted tabular-nums">
                Прошлый раз:{' '}
                <strong className="text-ink">
                  {lastEntry.sets.map((s) => (ex.isTimed ? `${s.reps}с` : `${s.reps}`)).join(' / ')}
                </strong>
              </span>
            ) : (
              <span className="text-ink-muted">Первый раз — запиши фактические повторы</span>
            )}
          </div>

          {lastEntry ? (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => onApplyLast(ex.id)}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-amber/35 bg-amber-soft px-2 text-[11px] font-bold text-amber-bright transition-transform duration-100 active:scale-95"
              >
                <CopyCheck className="h-3 w-3" />
                <span>Как в прошлый раз</span>
              </button>
              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                aria-expanded={historyOpen}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-surface px-2 text-[11px] font-semibold text-ink-muted transition-transform duration-100 active:scale-95"
              >
                <span>История ({historyEntries.length})</span>
              </button>
            </div>
          ) : null}
        </div>

        {/* Лениво монтируемая мини-история (3–5 последних записей + PR) */}
        {historyOpen && historyEntries.length > 0 ? (
          <div className="mt-2 space-y-1 border-t border-white/8 pt-2">
            {historyEntries.map((item) => {
              const isPrRow = bestTotal > 0 && item.totalReps === bestTotal;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-[11px] text-ink-muted"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 font-mono text-ink-subtle">
                      {formatShortDate(item.dateKey)}
                    </span>
                    <span className="truncate font-mono font-semibold text-ink tabular-nums">
                      {item.sets.map((s) => (ex.isTimed ? `${s.reps}с` : `${s.reps}`)).join(' / ')}
                    </span>
                    {item.load ? (
                      <span className="hidden truncate text-ink-subtle sm:inline">
                        · {item.load}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono text-ink-subtle tabular-nums">
                      Σ {item.totalReps}
                      {ex.isTimed ? 'с' : ''}
                    </span>
                    {isPrRow ? (
                      <span className="rounded bg-amber-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-bright">
                        PR
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Ленивая памятка «Как делать правильно» + SVG-схема (рендерится только при открытии) */}
      <details
        className="disclosure mt-2.5 rounded-2xl border border-white/8 bg-canvas"
        onToggle={(e) => setTechOpen(e.currentTarget.open)}
      >
        <summary className="flex min-h-[44px] items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-bold text-amber-bright">
          <span className="flex items-center gap-2">
            <BookOpen className="h-4 w-4" />
            Как делать правильно (техника и схема)
          </span>
          <ChevronDown className="disclosure-chevron h-4 w-4 text-ink-muted" />
        </summary>

        {techOpen ? (
          <div className="space-y-3 border-t border-white/8 px-3.5 py-3 text-xs">
            <ExerciseDiagram kind={ex.diagram} />

            <div>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ink">
                Пошаговая техника
              </p>
              <ol className="space-y-1.5 text-ink-muted">
                {ex.technique.steps.map((step, i) => (
                  <li key={step} className="flex items-start gap-2 leading-relaxed">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-amber-soft font-mono text-[10px] font-bold text-amber-bright">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-terracotta">
                <AlertTriangle className="h-3.5 w-3.5" />
                Частые ошибки
              </p>
              <ul className="space-y-1 text-ink-muted">
                {ex.technique.mistakes.map((err) => (
                  <li key={err} className="flex items-start gap-2 leading-relaxed">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-terracotta" />
                    <span>{err}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-sage/25 bg-sage-soft p-2.5">
                <p className="flex items-center gap-1.5 font-bold text-sage">
                  <Wind className="h-3.5 w-3.5" />
                  Дыхание
                </p>
                <p className="mt-1 leading-relaxed text-ink">{ex.technique.breathing}</p>
              </div>
              <div className="rounded-xl border border-steel/25 bg-steel-soft p-2.5">
                <p className="flex items-center gap-1.5 font-bold text-steel">
                  <Eye className="h-3.5 w-3.5" />
                  Линзы и глаза
                </p>
                <p className="mt-1 leading-relaxed text-ink">{ex.technique.eyeSafety}</p>
              </div>
            </div>
          </div>
        ) : null}
      </details>

      {/* Встроенный таймер для Планки */}
      {ex.isTimed ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sage/30 bg-sage-soft p-3">
          <div className="flex items-center gap-1.5">
            {[40, 50, 60].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setPlankPreset(sec)}
                className={`h-9 rounded-xl px-2.5 font-mono text-xs font-bold transition-transform duration-100 active:scale-95 ${
                  plankPreset === sec
                    ? 'bg-sage text-[#101712]'
                    : 'border border-white/12 bg-surface text-ink-muted'
                }`}
              >
                {sec}с
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onStartPlank(plankPreset)}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-sage px-3.5 text-xs font-extrabold text-[#101712] transition-transform duration-100 active:scale-95"
          >
            <Timer className="h-4 w-4" />
            <span>Старт {plankPreset} сек</span>
          </button>
        </div>
      ) : null}

      {/* Интерактивные подходы */}
      <div className="mt-3 space-y-2">
        {sets
          .map((set, idx) => ({ set, setIndex: idx, setNum: idx + 1 }))
          .map(({ set, setIndex, setNum }) => (
            <div
              key={`${ex.id}-set-${setNum}`}
              className={`flex items-center justify-between gap-1.5 rounded-2xl border px-2 py-2 ${
                set.completed ? 'border-sage/40 bg-sage-soft' : 'border-white/8 bg-surface-raised'
              }`}
            >
              {/* Номер подхода + выбор веса/уровня */}
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                    set.completed ? 'bg-sage text-[#101712]' : 'bg-canvas text-ink-muted'
                  }`}
                >
                  {setNum}
                </span>
                <select
                  aria-label={`Нагрузка для подхода ${setNum}`}
                  value={set.load}
                  onChange={(e) => onUpdateLoad(ex.id, setIndex, e.target.value)}
                  className="min-w-0 flex-1 truncate rounded-lg border border-white/10 bg-canvas px-1.5 py-1.5 text-xs font-semibold text-ink focus:border-amber focus:outline-none"
                >
                  {ex.loadOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              {/* Степпер повторений / секунд */}
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  aria-label="Уменьшить повторения"
                  onClick={() => onUpdateReps(ex.id, setIndex, set.reps - (ex.isTimed ? 5 : 1))}
                  className="flex h-10 w-8 items-center justify-center rounded-xl border border-white/10 bg-canvas text-ink-muted transition-transform duration-100 active:scale-95"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-9 text-center font-mono text-sm font-extrabold text-ink tabular-nums">
                  {set.reps}
                  {ex.isTimed ? 'с' : ''}
                </span>
                <button
                  type="button"
                  aria-label="Увеличить повторения"
                  onClick={() => onUpdateReps(ex.id, setIndex, set.reps + (ex.isTimed ? 5 : 1))}
                  className="flex h-10 w-8 items-center justify-center rounded-xl border border-white/10 bg-canvas text-ink-muted transition-transform duration-100 active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Чекбокс подхода + автозапуск таймера отдыха */}
              <button
                type="button"
                aria-label={
                  set.completed
                    ? `Отменить подход ${setNum}`
                    : `Завершить подход ${setNum} и запустить отдых`
                }
                onClick={() => onToggleSet(ex, setIndex)}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform duration-100 active:scale-90 ${
                  set.completed
                    ? 'border-sage bg-sage text-[#101712]'
                    : 'border-white/20 bg-canvas text-ink-muted'
                }`}
              >
                <Check className="h-5 w-5" strokeWidth={3} />
              </button>
            </div>
          ))}
      </div>

      {/* Быстрый переход к следующему упражнению после закрытия всех подходов */}
      {allExDone && hasNext ? (
        <button
          type="button"
          onClick={() => onJumpNext(exIndex + 1)}
          className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-sage/35 bg-sage-soft text-xs font-bold text-sage transition-transform duration-100 active:scale-95"
        >
          <span>К следующему упражнению</span>
          <ArrowDown className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </article>
  );
});

export function WorkoutPage() {
  const {
    state,
    selectedWorkoutId,
    setSelectedWorkoutId,
    startOrResumeWorkout,
    toggleWarmupItem,
    updateSetReps,
    updateSetLoad,
    applyLastExerciseSets,
    toggleSetCompleted,
    finishWorkout,
    discardActiveSession,
    clearRampUp,
    setActiveTab,
  } = useApp();
  const { startTimer, stopTimer } = useTimerActions();

  const [progressionOpen, setProgressionOpen] = useState(false);
  const [summaryData, setSummaryData] = useState<WorkoutSummaryData | null>(null);

  const plan = WORKOUT_PLANS[selectedWorkoutId];
  const warmup = WARMUPS[plan.warmupType];

  const isSessionForSelected = state.activeSession?.workoutId === selectedWorkoutId;
  const activeSession = isSessionForSelected ? state.activeSession : null;
  const isRampUpActive = activeSession
    ? Boolean(activeSession.isRampUp)
    : state.sickMode.rampUpRemaining > 0 && selectedWorkoutId !== 'planB';

  const { totalSets, doneSets } = useMemo(() => {
    let total = 0;
    let done = 0;
    for (const ex of plan.exercises) {
      const logged = activeSession?.sets[ex.id];
      total += logged ? logged.length : getEffectiveSetCount(ex.sets, isRampUpActive);
      if (logged) {
        done += logged.filter((s) => s.completed).length;
      }
    }
    return { totalSets: total, doneSets: done };
  }, [activeSession, isRampUpActive, plan.exercises]);

  const warmupDoneCount = activeSession
    ? warmup.items.filter((i) => activeSession.warmupDone.includes(i.id)).length
    : 0;

  const progressRatio = totalSets > 0 ? doneSets / totalSets : 0;
  const progressPct = Math.round(progressRatio * 100);

  // Стабильные коллбэки, чтобы React.memo на ExerciseCard не сбрасывался
  const handleToggleSet = useCallback(
    (ex: Exercise, setIndex: number) => {
      const { nowCompleted } = toggleSetCompleted(ex.id, setIndex);
      if (nowCompleted && ex.restSeconds > 0) {
        startTimer('rest', `Отдых · ${ex.name}`, ex.restSeconds);
      }
    },
    [startTimer, toggleSetCompleted],
  );

  const handleStartPlank = useCallback(
    (seconds: number) => {
      startTimer('plank', `Планка · ${seconds} сек`, seconds);
    },
    [startTimer],
  );

  const handleJumpNext = useCallback((nextIndex: number) => {
    const el = document.getElementById(`exercise-card-${nextIndex}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleFinish = () => {
    const result = finishWorkout();
    if (result) {
      stopTimer();
      setSummaryData(result);
    }
  };

  const handleDiscard = () => {
    discardActiveSession();
    stopTimer();
  };

  const handleCloseProgression = useCallback(() => setProgressionOpen(false), []);
  const handleCloseSummary = useCallback(() => setSummaryData(null), []);
  const handleGoProgress = useCallback(() => setActiveTab('progress'), [setActiveTab]);

  // Мемоизированные данные истории, PR и подсказок прогрессии по упражнениям
  const exerciseMeta = useMemo(() => {
    const map: Record<
      string,
      {
        history: ExerciseHistoryEntry[];
        bestTotal: number;
        progressionReady: boolean;
      }
    > = {};
    for (const ex of plan.exercises) {
      map[ex.id] = {
        history: getExerciseHistory(state.workoutHistory, ex.id, 5),
        bestTotal: getExerciseBestTotal(state.workoutHistory, ex.id),
        progressionReady: shouldSuggestProgression(state.workoutHistory, ex),
      };
    }
    return map;
  }, [plan.exercises, state.workoutHistory]);

  const setsByExercise = useMemo(() => {
    const map: Record<string, SetLog[]> = {};
    for (const ex of plan.exercises) {
      if (activeSession?.sets[ex.id]) {
        map[ex.id] = activeSession.sets[ex.id];
      } else {
        const last = exerciseMeta[ex.id]?.history[0]?.sets;
        const count = getEffectiveSetCount(ex.sets, isRampUpActive);
        map[ex.id] = Array.from({ length: count }, (_, idx) => ({
          reps: last?.[idx]?.reps ?? ex.defaultReps,
          load: last?.[idx]?.load ?? ex.defaultLoad,
          completed: false,
        }));
      }
    }
    return map;
  }, [activeSession?.sets, exerciseMeta, isRampUpActive, plan.exercises]);

  return (
    <div className="space-y-4">
      {/* Шапка + кнопка ступеней прогрессии */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-bright">
            Домашняя программа
          </p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-ink">Тренировка</h1>
        </div>
        <button
          type="button"
          onClick={() => setProgressionOpen(true)}
          className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber/35 bg-amber-soft px-3 text-xs font-bold text-amber-bright transition-transform duration-100 active:scale-95"
        >
          <TrendingUp className="h-4 w-4" />
          <span>Ступень {state.progressionStage}/4</span>
        </button>
      </div>

      {/* Выбор дня недели / бонус / План Б */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {WORKOUT_ORDER.map((id) => {
          const item = WORKOUT_PLANS[id];
          const selected = id === selectedWorkoutId;
          const isRunningHere = state.activeSession?.workoutId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSelectedWorkoutId(id)}
              className={`relative flex min-h-[44px] shrink-0 items-center gap-2 rounded-2xl border px-3.5 text-xs font-bold transition-transform duration-100 active:scale-95 ${
                selected
                  ? 'border-amber bg-amber text-[#14120E]'
                  : 'border-white/10 bg-surface text-ink-muted'
              }`}
            >
              <span>{item.shortTitle}</span>
              {isRunningHere ? (
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${selected ? 'bg-[#14120E]' : 'bg-sage'}`}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Плашка режима вкатывания */}
      {isRampUpActive ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-sage/40 bg-sage-soft px-4 py-3 text-xs">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage" />
            <div>
              <p className="font-bold text-ink">
                Вкатывание (50–60% нагрузки) · осталось трен.: {state.sickMode.rampUpRemaining}
              </p>
              <p className="mt-0.5 text-ink-muted">
                Подходы сокращены до 2. Останавливайся с запасом 3–4 повторения, без отказа.
              </p>
            </div>
          </div>
          {!activeSession ? (
            <button
              type="button"
              onClick={clearRampUp}
              className="shrink-0 rounded-lg border border-white/15 bg-surface px-2.5 py-1.5 font-bold text-ink-muted"
            >
              Обычная
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Карточка выбранной тренировки */}
      <section className="card-contain rounded-3xl border border-white/10 bg-surface p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-ink">{plan.title}</h2>
            <p className="text-xs text-ink-muted">{plan.subtitle}</p>
          </div>
          <span className="flex shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-surface-raised px-2.5 py-1.5 font-mono text-xs font-semibold text-ink-muted">
            <Clock className="h-3.5 w-3.5 text-amber" />
            {isRampUpActive ? '~25 мин' : plan.durationLabel}
          </span>
        </div>

        {plan.note ? (
          <p className="mt-3 rounded-xl border border-white/8 bg-canvas px-3 py-2 text-xs leading-relaxed text-ink-muted">
            {plan.note}
          </p>
        ) : null}

        {/* Прогресс текущей сессии (чистый GPU transform: scaleX) */}
        <div className="mt-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-ink-muted">
              Прогресс: <strong className="font-mono text-ink">{doneSets}</strong> / {totalSets}{' '}
              подходов
            </span>
            <span className="font-mono font-bold text-amber-bright tabular-nums">
              {progressPct}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/8">
            <div
              className={`h-full w-full origin-left rounded-full transition-transform duration-150 ${
                progressPct === 100 ? 'bg-sage' : 'bg-amber'
              }`}
              style={{ transform: `scaleX(${progressRatio})` }}
            />
          </div>
        </div>

        {!activeSession ? (
          <button
            type="button"
            onClick={() => startOrResumeWorkout(selectedWorkoutId)}
            className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-amber px-4 text-sm font-extrabold text-[#14120E] transition-transform duration-100 active:scale-[0.98]"
          >
            <Flame className="h-4 w-4" />
            <span>
              {isRampUpActive ? `Начать вкатывание «${plan.title}»` : `Начать «${plan.title}»`}
            </span>
          </button>
        ) : (
          <div className="mt-3.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sage">
              <span className="h-2 w-2 rounded-full bg-sage" />
              Идёт тренировка — отмечай подходы ниже
            </span>
            <button
              type="button"
              onClick={handleDiscard}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-ink-muted"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Сбросить
            </button>
          </div>
        )}
      </section>

      {/* Блок разминки (сворачиваемый нативный <details>) */}
      <details
        className="disclosure card-contain rounded-2xl border border-white/10 bg-surface"
        open={warmupDoneCount < warmup.items.length}
      >
        <summary className="flex min-h-[54px] items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Flame className="h-4 w-4 text-amber" />
            <span className="text-sm font-bold text-ink">{warmup.title}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-lg px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                warmupDoneCount === warmup.items.length
                  ? 'bg-sage-soft text-sage'
                  : 'bg-white/6 text-ink-muted'
              }`}
            >
              {warmupDoneCount}/{warmup.items.length}
            </span>
            <ChevronDown className="disclosure-chevron h-4 w-4 text-ink-muted" />
          </div>
        </summary>

        <div className="space-y-1.5 border-t border-white/8 px-3 py-3">
          {warmup.items.map((item) => {
            const checked = activeSession?.warmupDone.includes(item.id) ?? false;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleWarmupItem(item.id)}
                className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-transform duration-100 active:scale-[0.99] ${
                  checked ? 'bg-sage-soft text-ink-muted line-through' : 'bg-surface-raised'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink">{item.label}</p>
                  <p className="text-[11px] text-ink-muted">{item.reps}</p>
                </div>
                <div
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                    checked
                      ? 'border-sage bg-sage text-[#101712]'
                      : 'border-white/20 bg-surface text-transparent'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </div>
              </button>
            );
          })}
        </div>
      </details>

      {/* Карточки упражнений */}
      <div className="space-y-3.5">
        {plan.exercises.map((ex, exIndex) => {
          const meta = exerciseMeta[ex.id];
          return (
            <ExerciseCard
              key={ex.id}
              ex={ex}
              exIndex={exIndex}
              hasNext={exIndex < plan.exercises.length - 1}
              sets={setsByExercise[ex.id] ?? []}
              historyEntries={meta?.history ?? []}
              bestTotal={meta?.bestTotal ?? 0}
              progressionReady={Boolean(meta?.progressionReady)}
              onUpdateLoad={updateSetLoad}
              onUpdateReps={updateSetReps}
              onApplyLast={applyLastExerciseSets}
              onToggleSet={handleToggleSet}
              onStartPlank={handleStartPlank}
              onJumpNext={handleJumpNext}
            />
          );
        })}
      </div>

      {/* Кнопка завершения тренировки */}
      <div className="pt-1">
        <button
          type="button"
          onClick={handleFinish}
          disabled={doneSets === 0}
          className={`flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-extrabold transition-transform duration-100 active:scale-[0.98] ${
            doneSets > 0
              ? 'bg-sage text-[#0F1712]'
              : 'cursor-not-allowed border border-white/10 bg-surface text-ink-subtle'
          }`}
        >
          <CheckCircle2 className="h-5 w-5" />
          <span>
            {doneSets > 0
              ? `Завершить и сохранить (${doneSets}/${totalSets})`
              : 'Отметь хотя бы 1 подход, чтобы сохранить'}
          </span>
        </button>
      </div>

      <ProgressionModal open={progressionOpen} onClose={handleCloseProgression} />
      <WorkoutSummaryModal
        summary={summaryData}
        onClose={handleCloseSummary}
        onGoToProgress={handleGoProgress}
      />
    </div>
  );
}
