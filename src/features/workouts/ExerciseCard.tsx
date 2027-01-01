import {
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  Award,
  Check,
  ChevronDown,
  Copy,
  Eye,
  Flame,
  Gauge,
  History,
  Minus,
  Plus,
  RotateCcw,
  Timer,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { memo, useState } from 'react';
import type { EffortRating, Exercise, SetLog } from '../../types/app';
import { formatShortDate } from '../../utils/dates';
import type { ExerciseProgressionAdvice } from '../../utils/progressionEngine';
import {
  advanceUnilateralSetPhase,
  createInitialUnilateralState,
  getActiveUnilateralSide,
  getNextUnilateralSide,
  getUnilateralLabels,
  hasPerSideLabelHint,
  resolveExerciseUnilateral,
  toggleUnilateralStartSide,
  type UnilateralSetState,
} from '../../utils/unilateral';
import type { ExerciseHistoryEntry } from '../../utils/workoutStats';
import { ExerciseTechniqueSchematic } from './ExerciseTechniqueSchematic';
import { StaticHoldTimer, TempoMetronome } from './TempoStaticTimer';

interface ExerciseCardProps {
  exercise: Exercise;
  index: number;
  totalExercises: number;
  isReplaced: boolean;
  isSessionActive: boolean;
  isCurrentActive: boolean;
  isRampUp: boolean;
  sets: SetLog[];
  historyEntries: ExerciseHistoryEntry[];
  bestTotal: number;
  progression: ExerciseProgressionAdvice;
  effort?: EffortRating;
  canRevertLevelUp?: { fromExerciseId: string; fromExerciseName: string } | null;
  showProgressionHints: boolean;
  showEyeSafetyHint: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  onOpenSwap: () => void;
  getQuickSwapAlternatives?: () => Exercise[];
  onQuickSwapToday?: (newExId: string) => void;
  showWarmupSet?: boolean;
  warmupSetDone?: boolean;
  onToggleWarmupSet?: () => void;
  onOpenHistory: (exercise: Exercise) => void;
  onUpdateSet: (exerciseId: string, setIndex: number, patch: Partial<SetLog>) => void;
  onToggleSetComplete: (
    exerciseId: string,
    setIndex: number,
    restSeconds: number,
    event: React.MouseEvent<HTMLButtonElement>,
    meta: { willCompleteExercise: boolean; willBeatPr: boolean },
  ) => void;
  onSetEffort: (exerciseId: string, effort: EffortRating) => void;
  onAcceptLevelUp?: (nextExerciseId: string) => void;
  onRevertLevelUp?: (prevExerciseId: string) => void;
  onAcceptStepDown?: (prevExerciseId: string) => void;
  onCopyLast: (exerciseId: string) => void;
  onStartRestTimer?: (seconds: number) => void;
  onJumpNext: () => void;
}

const EFFORT_OPTIONS: { id: EffortRating; label: string; activeCls: string }[] = [
  { id: 'easy', label: 'Легко', activeCls: 'bg-sage-soft text-sage' },
  { id: 'normal', label: 'Норм', activeCls: 'bg-accent-soft text-accent-bright' },
  { id: 'hard', label: 'Тяжело', activeCls: 'bg-terracotta-soft text-terracotta' },
  { id: 'limit', label: 'Предел', activeCls: 'bg-terracotta text-white' },
];

const EFFORT_SHORT_LABEL: Record<EffortRating, string> = {
  easy: 'Легко',
  normal: 'Норм',
  hard: 'Тяжело',
  limit: 'Предел',
};

function getProgressionBadgeCls(action: ExerciseProgressionAdvice['action']): string {
  if (action === 'level-up') return 'bg-accent text-accent-on';
  if (action === 'reps-up' || action === 'sets-up' || action === 'load-up') {
    return 'bg-accent-soft text-accent-bright';
  }
  if (
    action === 'reps-down' ||
    action === 'sets-down' ||
    action === 'load-down' ||
    action === 'level-down' ||
    action === 'deload'
  ) {
    return 'bg-water-soft text-water-bright';
  }
  if (action === 'soft-return') return 'bg-pause-soft text-pause-bright';
  return 'bg-surface-raised text-ink-muted';
}

function isDownwardAction(action: ExerciseProgressionAdvice['action']): boolean {
  return (
    action === 'reps-down' ||
    action === 'sets-down' ||
    action === 'load-down' ||
    action === 'level-down' ||
    action === 'deload' ||
    action === 'soft-return'
  );
}

function isUpwardAction(action: ExerciseProgressionAdvice['action']): boolean {
  return (
    action === 'reps-up' || action === 'sets-up' || action === 'load-up' || action === 'level-up'
  );
}

/**
 * Табличный логгер упражнения v4.3 (Hevy / Fitbod):
 * — живой бейдж 4-ступенчатой прогрессии с раскрытием причины в 1 строку;
 * — 1-тап переход на следующий уровень вариации (и 1-тап откат);
 * — 4-кнопочная шкала ощущения тяжести (RPE: Легко · Норм · Тяжело · Предел).
 */
export const ExerciseCard = memo(function ExerciseCard({
  exercise,
  index,
  totalExercises,
  isReplaced,
  isSessionActive,
  isCurrentActive,
  isRampUp,
  sets,
  historyEntries,
  bestTotal,
  progression,
  effort,
  canRevertLevelUp,
  showProgressionHints,
  showEyeSafetyHint,
  soundEnabled,
  vibrationEnabled,
  onOpenSwap,
  getQuickSwapAlternatives,
  onQuickSwapToday,
  showWarmupSet = false,
  warmupSetDone = false,
  onToggleWarmupSet,
  onOpenHistory,
  onUpdateSet,
  onToggleSetComplete,
  onSetEffort,
  onAcceptLevelUp,
  onRevertLevelUp,
  onAcceptStepDown,
  onCopyLast,
  onStartRestTimer,
  onJumpNext,
}: ExerciseCardProps) {
  const [techOpen, setTechOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [quickSwapOpen, setQuickSwapOpen] = useState(false);
  const [quickSwapList, setQuickSwapList] = useState<Exercise[]>([]);
  const [expandedDone, setExpandedDone] = useState(false);
  const hasTempoCue = /темп|пауза/i.test(
    `${progression.targetLoad} ${sets[0]?.load ?? ''} ${exercise.shortCue}`,
  );
  const [tempoOpen, setTempoOpen] = useState(false);

  const completedCount = sets.filter((s) => s.completed).length;
  const allDone = sets.length > 0 && completedCount === sets.length;
  const currentActiveSetIdx = isSessionActive ? sets.findIndex((s) => !s.completed) : -1;

  const unilateralLimb = resolveExerciseUnilateral(exercise);
  const [unilateralState, setUnilateralState] = useState<UnilateralSetState>(() =>
    createInitialUnilateralState('right'),
  );
  const [unilateralAnchorSetIdx, setUnilateralAnchorSetIdx] = useState<number>(currentActiveSetIdx);
  const effectiveUnilateralState =
    currentActiveSetIdx === unilateralAnchorSetIdx
      ? unilateralState
      : createInitialUnilateralState(unilateralState.startSide);
  const unilateralPerLimbPhrase = unilateralLimb
    ? getUnilateralLabels(unilateralLimb, 'right').perLimbPhrase
    : null;

  const currentSum = sets.reduce((acc, s) => (s.completed ? acc + s.reps : acc), 0);
  const isNewPrLive = isSessionActive && bestTotal > 0 && currentSum > bestTotal;
  const lastEntry = historyEntries[0] ?? null;
  const lastRepsLine = lastEntry
    ? lastEntry.sets.map((s) => `${s.reps}${exercise.isTimed ? 'с' : ''}`).join(' / ')
    : null;

  const activeEffort: EffortRating = effort ?? 'normal';
  const effectiveRestSeconds = progression.targetRestSeconds || exercise.restSeconds;
  const restDelta = effectiveRestSeconds - exercise.restSeconds;
  const isAdaptedTarget =
    showProgressionHints && progression.action !== 'baseline' && progression.deltaSummary !== null;
  const isDown = isDownwardAction(progression.action);
  const isUp = isUpwardAction(progression.action);

  // Завершённые упражнения во время активной сессии компактно сворачиваются в чистую зелёную строку
  if (isSessionActive && allDone && !expandedDone) {
    return (
      <article
        id={`exercise-card-${exercise.id}`}
        className="card-contain flex items-center justify-between gap-3 rounded-2xl bg-sage-soft/55 px-3.5 py-3"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sage text-sage-on">
            <Check className="h-4 w-4 stroke-[3]" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{exercise.name}</p>
            <p className="metric-inline text-[11px] font-bold text-sage">
              {sets.map((s) => `${s.reps}${exercise.isTimed ? 'с' : ''}`).join(' / ')}
              {effort && effort !== 'normal' ? ` · ${EFFORT_SHORT_LABEL[effort]}` : ''}
              {isNewPrLive ? ' · Новый PR!' : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpandedDone(true)}
          className="btn-subtle shrink-0 rounded-full bg-surface px-3 py-1.5 text-[11px] font-bold text-ink-muted hover:text-ink"
        >
          Открыть
        </button>
      </article>
    );
  }

  return (
    <article
      id={`exercise-card-${exercise.id}`}
      className={`card-contain scroll-mt-16 ${
        isCurrentActive
          ? 'surface-card -mx-1 rounded-[22px] border-l-[3px] border-l-accent px-4 py-4'
          : index > 0
            ? 'border-t border-line pt-5'
            : ''
      }`}
    >
      {/* Шапка упражнения — спортивная типографика Oswald + живой бейдж прогрессии */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`font-display text-[14px] font-bold ${
                allDone ? 'text-sage' : isCurrentActive ? 'text-accent-bright' : 'text-ink-subtle'
              }`}
            >
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="font-medium text-ink-muted">{exercise.equipment}</span>
            {isCurrentActive && !allDone && (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10.5px] font-semibold text-accent-bright">
                Сейчас
              </span>
            )}
            {isReplaced && <span className="text-[11px] font-semibold text-steel">· заменено</span>}
            {isNewPrLive && (
              <span className="pr-shimmer animate-pr-pop inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[10.5px] font-semibold text-accent-on">
                <Award className="h-3 w-3" /> Новый PR
              </span>
            )}
          </div>

          <h3 className="font-display mt-1 text-[21px] leading-[1.08] font-bold tracking-[-0.01em] text-ink uppercase">
            <button
              type="button"
              onClick={() => onOpenHistory(exercise)}
              className="group inline-flex max-w-full items-center gap-1.5 text-left hover:text-accent-bright active:opacity-80"
              title="Открыть историю и рекорды упражнения"
            >
              <span>{exercise.name}</span>
              <History className="h-3.5 w-3.5 shrink-0 text-ink-subtle transition-colors group-hover:text-accent-bright" />
            </button>
          </h3>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 metric-inline text-xs font-semibold text-ink-muted">
            <span>
              {sets.length} ×{' '}
              {isAdaptedTarget
                ? `${progression.targetReps}${exercise.isTimed ? 'с' : ''}`
                : exercise.repsLabel}
            </span>
            {unilateralPerLimbPhrase &&
              !hasPerSideLabelHint(
                isAdaptedTarget
                  ? `${progression.targetReps}${exercise.isTimed ? 'с' : ''}`
                  : exercise.repsLabel,
              ) && (
                <>
                  <span className="text-ink-subtle">·</span>
                  <span className="text-accent-bright">{unilateralPerLimbPhrase}</span>
                </>
              )}
            <span className="text-ink-subtle">·</span>
            <span
              className={
                restDelta > 0 ? 'text-water-bright' : restDelta < 0 ? 'text-sage' : undefined
              }
            >
              отдых {effectiveRestSeconds}с
              {restDelta > 0 ? ` (+${restDelta})` : restDelta < 0 ? ` (${restDelta})` : ''}
            </span>

            {showProgressionHints && progression.action !== 'baseline' && (
              <button
                type="button"
                onClick={() => setReasonOpen((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-sans text-[10.5px] font-semibold transition-transform duration-100 active:scale-[0.95] ${getProgressionBadgeCls(
                  progression.action,
                )}`}
                aria-expanded={reasonOpen}
                title="Показать причину адаптации"
              >
                {progression.badge}
              </button>
            )}
          </div>

          {showProgressionHints && progression.deltaSummary && (
            <p
              className={`mt-1.5 metric-inline text-[11.5px] leading-snug font-bold ${
                isDown ? 'text-water-bright' : isUp ? 'text-sage' : 'text-ink-muted'
              }`}
            >
              {progression.deltaSummary}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isSessionActive && !exercise.isTimed && (
            <button
              type="button"
              onClick={() => setTempoOpen((v) => !v)}
              aria-pressed={tempoOpen}
              aria-label="Метроном темпа"
              className={`btn-subtle flex h-9 w-9 items-center justify-center rounded-full ${
                tempoOpen || hasTempoCue
                  ? 'bg-accent-soft text-accent-bright'
                  : 'bg-surface-raised text-ink-muted hover:text-ink'
              }`}
              title="Метроном темпа (Вниз · Пауза · Вверх)"
            >
              <Gauge className="h-3.5 w-3.5" />
            </button>
          )}
          {isSessionActive && onStartRestTimer && (
            <button
              type="button"
              onClick={() => onStartRestTimer(effectiveRestSeconds)}
              className="btn-subtle flex h-9 w-9 items-center justify-center rounded-full bg-surface-raised text-accent-bright"
              aria-label={`Запустить отдых ${effectiveRestSeconds} сек`}
              title={`Отдых ${effectiveRestSeconds}с`}
            >
              <Timer className="h-3.5 w-3.5" />
            </button>
          )}
          {isSessionActive && allDone && expandedDone && (
            <button
              type="button"
              onClick={() => setExpandedDone(false)}
              className="btn-subtle flex h-9 items-center rounded-full bg-sage-soft px-2.5 text-[11px] font-bold text-sage"
            >
              Свернуть
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (getQuickSwapAlternatives && onQuickSwapToday) {
                if (!quickSwapOpen) {
                  const alts = getQuickSwapAlternatives();
                  if (alts.length > 0) {
                    setQuickSwapList(alts);
                    setQuickSwapOpen(true);
                  } else {
                    onOpenSwap();
                  }
                } else {
                  setQuickSwapOpen(false);
                }
              } else {
                onOpenSwap();
              }
            }}
            aria-expanded={quickSwapOpen}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-full text-[11.5px] font-semibold ${
              quickSwapOpen
                ? 'btn-primary bg-accent-soft text-accent-bright'
                : 'btn-outline text-ink-muted hover:text-ink'
            } ${isSessionActive ? 'w-9' : 'px-3.5'}`}
            aria-label={`Заменить упражнение ${exercise.name}`}
            title="Заменить на сегодня"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            {!isSessionActive && <span className="hidden min-[360px]:inline">Заменить</span>}
          </button>
        </div>
      </div>

      {/* Быстрая 1-тап замена упражнения на сегодня (3 аналога из текущего инвентаря) */}
      {quickSwapOpen && quickSwapList.length > 0 && onQuickSwapToday && (
        <div className="animate-reveal mt-2.5 rounded-2xl bg-surface-raised/85 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-ink">Заменить сегодня</span>
            <button
              type="button"
              onClick={() => {
                setQuickSwapOpen(false);
                onOpenSwap();
              }}
              className="text-[11px] font-bold text-accent-bright hover:underline"
            >
              Каталог
            </button>
          </div>
          <div className="mt-2 space-y-1.5">
            {quickSwapList.map((alt) => (
              <button
                key={alt.id}
                type="button"
                onClick={() => {
                  onQuickSwapToday(alt.id);
                  setQuickSwapOpen(false);
                }}
                className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl bg-surface px-2.5 py-1.5 text-left transition-transform duration-100 active:scale-[0.98]"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ink">{alt.name}</p>
                  <p className="truncate text-[10.5px] text-ink-muted">
                    {alt.equipment} · {alt.sets}×{alt.repsLabel}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-bright">
                  Выбрать
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Раскрывающаяся в 1 строку причина адаптации (по тапу на бейдж) */}
      {reasonOpen && (
        <p className="animate-reveal mt-2 rounded-xl bg-surface-raised/75 px-3 py-1.5 text-[11.5px] leading-snug font-medium text-ink">
          {progression.reason}
        </p>
      )}

      {/* 1-тап переход на следующий уровень упражнения (Ступень 4) */}
      {showProgressionHints &&
        progression.action === 'level-up' &&
        progression.nextExerciseId &&
        progression.nextExerciseName &&
        onAcceptLevelUp &&
        !isRampUp && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-accent-soft px-3 py-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <TrendingUp className="h-4 w-4 shrink-0 text-accent-bright" />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ink">
                  {progression.nextExerciseName}
                </p>
                <p className="text-[10.5px] text-ink-muted">
                  Старт с {progression.nextExerciseStartReps ?? 8} повт.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onAcceptLevelUp(progression.nextExerciseId as string)}
              className="btn-primary shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-semibold"
            >
              Уровень выше
            </button>
          </div>
        )}

      {/* 1-тап временное упрощение вариации при 2× «Предел» подряд */}
      {showProgressionHints &&
        progression.action === 'level-down' &&
        progression.prevExerciseId &&
        progression.prevExerciseName &&
        onAcceptStepDown &&
        !isRampUp && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-water-soft px-3 py-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <TrendingDown className="h-4 w-4 shrink-0 text-water-bright" />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ink">
                  {progression.prevExerciseName}
                </p>
                <p className="text-[10.5px] text-ink-muted">
                  Проще · с {progression.prevExerciseStartReps ?? 8} повт.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onAcceptStepDown(progression.prevExerciseId as string)}
              className="btn-subtle shrink-0 rounded-xl bg-surface px-3 py-1.5 text-[11px] font-semibold text-water-bright"
            >
              Упростить
            </button>
          </div>
        )}

      {/* Мягкий 1-тап откат, если только что перешли на новый уровень */}
      {canRevertLevelUp && onRevertLevelUp && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-surface-raised/70 px-3 py-1.5 text-[11px]">
          <span className="min-w-0 truncate text-ink-muted">
            Апгрейд с «{canRevertLevelUp.fromExerciseName}»
          </span>
          <button
            type="button"
            onClick={() => onRevertLevelUp(canRevertLevelUp.fromExerciseId)}
            className="inline-flex shrink-0 items-center gap-1 font-bold text-accent-bright hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            Откатить
          </button>
        </div>
      )}

      {/* Прошлый результат + кнопка 1-тап копирования */}
      {lastRepsLine && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <span className="text-ink-subtle">Прошлый раз: </span>
            <span className="metric-inline font-bold text-ink">{lastRepsLine}</span>
            {lastEntry?.load && <span className="text-ink-muted"> · {lastEntry.load}</span>}
          </div>
          {isSessionActive && (
            <button
              type="button"
              onClick={() => onCopyLast(exercise.id)}
              className="btn-subtle inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-raised px-3 py-1 text-[11px] font-bold text-ink"
            >
              <Copy className="h-3 w-3 text-accent-bright" />
              Повторить
            </button>
          )}
        </div>
      )}

      {/* ТАБЛИЧНАЯ МАТРИЦА ПОДХОДОВ (Hevy style) */}
      {isSessionActive ? (
        <div className="mt-3">
          {exercise.isTimed && (
            <StaticHoldTimer
              targetSeconds={
                sets[Math.max(currentActiveSetIdx, 0)]?.reps ??
                progression.targetReps ??
                exercise.defaultReps
              }
              soundEnabled={soundEnabled}
              vibrationEnabled={vibrationEnabled}
              onApplySeconds={(actualSec) => {
                const targetIdx = Math.max(currentActiveSetIdx, 0);
                onUpdateSet(exercise.id, targetIdx, { reps: actualSec });
              }}
            />
          )}

          {!exercise.isTimed && tempoOpen && (
            <TempoMetronome
              defaultPreset={/пауза\s*2|2с/i.test(progression.targetLoad) ? '3-2-1' : '3-1-1'}
              soundEnabled={soundEnabled}
              vibrationEnabled={vibrationEnabled}
              onApplyReps={(reps) => {
                const targetIdx = Math.max(currentActiveSetIdx, 0);
                onUpdateSet(exercise.id, targetIdx, { reps });
              }}
            />
          )}

          {/* Заголовок таблицы подходов */}
          <div className="grid grid-cols-[2rem_1fr_3.4rem] items-center gap-2 border-b border-line pb-1.5 text-[11px] font-semibold text-ink-subtle">
            <span className="text-center">Сет</span>
            <span>{exercise.isTimed ? 'Секунды' : 'Повторы'}</span>
            <span className="text-center">Готово</span>
          </div>

          {/* Умный разминочный подход перед первым тяжёлым движением (не идёт в зачёт рабочих подходов) */}
          {showWarmupSet && !exercise.isTimed && onToggleWarmupSet && (
            <div
              className={`mt-1.5 mb-1 grid grid-cols-[2rem_1fr_3.4rem] items-center gap-2 rounded-2xl px-2 py-2 ${
                warmupSetDone ? 'bg-sage-soft/50' : 'bg-surface-raised/65'
              }`}
            >
              <span
                className={`flex items-center justify-center metric-inline text-[11px] font-semibold ${
                  warmupSetDone ? 'text-sage' : 'text-accent-bright'
                }`}
                title="Разминочный подход"
              >
                <Flame className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p
                  className={`truncate text-xs font-semibold ${
                    warmupSetDone ? 'text-ink-subtle line-through' : 'text-ink'
                  }`}
                >
                  Разминка · 1×10
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleWarmupSet}
                aria-pressed={warmupSetDone}
                aria-label={
                  warmupSetDone
                    ? 'Снять отметку разминочного подхода'
                    : 'Отметить разминочный подход выполненным'
                }
                className={`flex h-9 w-full items-center justify-center rounded-xl transition-transform duration-100 active:scale-[0.9] ${
                  warmupSetDone
                    ? 'bg-sage text-sage-on'
                    : 'bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                <Check className="h-4 w-4 stroke-[2.75]" />
              </button>
            </div>
          )}

          <div className="divide-y divide-line">
            {sets.map((set, setIdx) => {
              const isNextSet = setIdx === currentActiveSetIdx;
              const prevSetReps = lastEntry?.sets[setIdx]?.reps;
              const isActiveUnilateral = Boolean(unilateralLimb && isNextSet && !set.completed);
              const activeSide = getActiveUnilateralSide(effectiveUnilateralState);
              const nextSide = getNextUnilateralSide(effectiveUnilateralState);
              const activeLabels = unilateralLimb
                ? getUnilateralLabels(unilateralLimb, activeSide)
                : null;
              const nextLabels = unilateralLimb
                ? getUnilateralLabels(unilateralLimb, nextSide)
                : null;
              const startLabels = unilateralLimb
                ? getUnilateralLabels(unilateralLimb, effectiveUnilateralState.startSide)
                : null;
              const unitWord = exercise.isTimed ? 'с' : ' повт.';

              const completeSetNow = (e: React.MouseEvent<HTMLButtonElement>) => {
                const remainingAfter = sets.filter((s, i) => !s.completed && i !== setIdx).length;
                const nextSum = set.completed ? currentSum - set.reps : currentSum + set.reps;
                const willBeatPr =
                  !set.completed && bestTotal > 0 && currentSum <= bestTotal && nextSum > bestTotal;
                onToggleSetComplete(exercise.id, setIdx, effectiveRestSeconds, e, {
                  willCompleteExercise: !set.completed && remainingAfter === 0,
                  willBeatPr,
                });
              };

              return (
                <div
                  key={`${exercise.id}-set-${setIdx + 1}`}
                  className={`relative py-2.5 ${
                    set.completed
                      ? '-mx-2 rounded-2xl bg-sage-soft/65 px-2'
                      : isNextSet
                        ? '-mx-2 rounded-2xl bg-surface-raised/55 px-2'
                        : ''
                  }`}
                >
                  {isNextSet && !set.completed && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2.5 bottom-2.5 left-0 w-1 rounded-full bg-accent"
                    />
                  )}

                  <div className="grid grid-cols-[2rem_1fr_3.4rem] items-center gap-2">
                    <span
                      className={`text-center metric-inline text-xs font-semibold ${
                        set.completed
                          ? 'text-sage'
                          : isNextSet
                            ? 'text-accent-bright'
                            : 'text-ink-subtle'
                      }`}
                    >
                      {setIdx + 1}
                    </span>

                    <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSet(exercise.id, setIdx, {
                              reps: Math.max(1, set.reps - (exercise.isTimed ? 5 : 1)),
                            })
                          }
                          className="btn-outline flex h-9 w-9 items-center justify-center rounded-full text-ink"
                          aria-label="Уменьшить повторения"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="metric-display min-w-[3.1rem] text-center text-[24px] leading-none font-bold text-ink">
                          {set.reps}
                          {exercise.isTimed && (
                            <span className="ml-0.5 font-sans text-[11px] font-medium text-ink-muted">
                              с
                            </span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSet(exercise.id, setIdx, {
                              reps: Math.min(180, set.reps + (exercise.isTimed ? 5 : 1)),
                            })
                          }
                          className="btn-outline flex h-9 w-9 items-center justify-center rounded-full text-ink"
                          aria-label="Увеличить повторения"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {prevSetReps !== undefined && (
                        <span className="metric-inline text-[11px] text-ink-subtle">
                          было {prevSetReps}
                          {exercise.isTimed ? 'с' : ''}
                        </span>
                      )}
                    </div>

                    {isActiveUnilateral ? (
                      <span
                        data-unilateral-step={`${effectiveUnilateralState.phase}/2`}
                        className={`mx-auto inline-flex h-8 min-w-[2.6rem] items-center justify-center rounded-full px-2 metric-inline text-[11px] font-bold ${
                          effectiveUnilateralState.phase === 2
                            ? 'bg-sage-soft text-sage'
                            : 'bg-accent-soft text-accent-bright'
                        }`}
                      >
                        {effectiveUnilateralState.phase}/2
                      </span>
                    ) : (
                      <button
                        key={`${exercise.id}-chk-${setIdx}-${set.completed ? '1' : '0'}`}
                        type="button"
                        onClick={completeSetNow}
                        className={`pressable mx-auto flex h-10 w-10 items-center justify-center rounded-full ${
                          set.completed
                            ? 'animate-check-pop bg-sage text-sage-on'
                            : isNextSet
                              ? 'border-[1.5px] border-accent bg-accent-soft text-accent-bright'
                              : 'btn-outline text-ink-muted hover:text-ink'
                        }`}
                        aria-label={
                          set.completed ? 'Снять отметку подхода' : 'Отметить подход выполненным'
                        }
                      >
                        <svg viewBox="0 0 18 18" className="h-5 w-5" fill="none" aria-hidden="true">
                          <path
                            d="M3.8 9.3 L7.4 12.9 L14.4 5.5"
                            stroke="currentColor"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className={set.completed ? 'check-draw-path animate-check-draw' : ''}
                          />
                        </svg>
                      </button>
                    )}
                  </div>

                  {/* 2-фазный гид по сторонам (Правая → Левая) для односторонних упражнений */}
                  {isActiveUnilateral && activeLabels && nextLabels && startLabels && (
                    <div
                      data-unilateral-panel="true"
                      data-unilateral-side={activeSide}
                      data-unilateral-phase={effectiveUnilateralState.phase}
                      className="mt-2.5 space-y-2 border-t border-line/70 pt-2.5 pl-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            data-unilateral-badge="true"
                            onClick={() => {
                              if (effectiveUnilateralState.phase === 1) {
                                setUnilateralAnchorSetIdx(setIdx);
                                setUnilateralState(
                                  toggleUnilateralStartSide(effectiveUnilateralState),
                                );
                              }
                            }}
                            title={
                              effectiveUnilateralState.phase === 1
                                ? 'Нажми, чтобы начать с другой стороны'
                                : 'Сейчас выполняется вторая сторона'
                            }
                            className={`pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-display text-[13px] font-bold tracking-[0.03em] uppercase ${
                              effectiveUnilateralState.phase === 2
                                ? 'bg-sage text-sage-on'
                                : 'bg-accent text-accent-on'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-current opacity-90"
                            />
                            {activeLabels.full}
                          </button>

                          {effectiveUnilateralState.phase === 2 && (
                            <button
                              type="button"
                              onClick={() => {
                                setUnilateralAnchorSetIdx(setIdx);
                                setUnilateralState(
                                  createInitialUnilateralState(effectiveUnilateralState.startSide),
                                );
                              }}
                              className="pressable inline-flex items-center gap-1 rounded-full bg-sage-soft px-2.5 py-1 text-[11px] font-semibold text-sage"
                              title="Вернуться к первой стороне"
                            >
                              <Check className="h-3 w-3 stroke-[2.75]" />
                              {startLabels.short}
                            </button>
                          )}
                        </div>

                        {effectiveUnilateralState.phase === 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setUnilateralAnchorSetIdx(setIdx);
                              setUnilateralState(
                                toggleUnilateralStartSide(effectiveUnilateralState),
                              );
                            }}
                            className="text-[11px] font-semibold text-ink-muted hover:text-ink"
                          >
                            Начать с {nextLabels.instrumental}
                          </button>
                        )}
                      </div>

                      <p className="text-[11.5px] leading-snug text-ink-muted">
                        {effectiveUnilateralState.phase === 1
                          ? `Сделай ${set.reps}${unitWord} ${activeLabels.instrumental}, затем ${set.reps}${unitWord} ${nextLabels.instrumental}`
                          : `${startLabels.short} готова — доделай ${set.reps}${unitWord} ${activeLabels.instrumental}`}
                      </p>

                      {effectiveUnilateralState.phase === 1 ? (
                        <button
                          type="button"
                          data-unilateral-action="next-side"
                          onClick={() => {
                            const { nextState } =
                              advanceUnilateralSetPhase(effectiveUnilateralState);
                            setUnilateralAnchorSetIdx(setIdx);
                            setUnilateralState(nextState);
                            if (
                              vibrationEnabled &&
                              typeof navigator !== 'undefined' &&
                              typeof navigator.vibrate === 'function'
                            ) {
                              try {
                                navigator.vibrate(10);
                              } catch {
                                // ignore
                              }
                            }
                          }}
                          className="pressable flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-accent/55 bg-surface px-4 font-display text-[14px] font-bold tracking-[0.02em] text-ink uppercase"
                        >
                          <span>Готово</span>
                          <ArrowRight className="h-4 w-4 text-accent-bright" />
                          <span className="text-accent-bright">{nextLabels.full}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-unilateral-action="complete-set"
                          onClick={(e) => {
                            const { nextState } =
                              advanceUnilateralSetPhase(effectiveUnilateralState);
                            setUnilateralState(nextState);
                            completeSetNow(e);
                          }}
                          className="btn-primary flex min-h-10 w-full items-center justify-center gap-2 rounded-full px-4 font-display text-[14px] font-bold tracking-[0.02em] uppercase"
                        >
                          <Check className="h-4 w-4 stroke-[2.75]" />
                          Завершить подход
                        </button>
                      )}
                    </div>
                  )}

                  {exercise.loadOptions.length > 1 && (
                    <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pl-10">
                      {exercise.loadOptions.map((opt) => {
                        const active = set.load === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => onUpdateSet(exercise.id, setIdx, { load: opt })}
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-transform duration-100 active:scale-[0.95] ${
                              active
                                ? 'bg-accent-soft text-accent-bright'
                                : 'bg-surface-raised/80 text-ink-muted'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Редакционная 4-позиционная шкала тяжести (RPE) из Концепта B */}
          {(completedCount > 0 || isCurrentActive) && (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
              <span className="text-[11.5px] font-medium text-ink-subtle">Ощущение</span>
              <fieldset
                className="flex items-center gap-3.5 border-0 p-0"
                aria-label="Тяжесть упражнения"
              >
                {EFFORT_OPTIONS.map((opt) => {
                  const selected = activeEffort === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onSetEffort(exercise.id, opt.id)}
                      className={`pressable border-b-2 pb-0.5 font-display text-[13.5px] tracking-[0.02em] uppercase ${
                        selected
                          ? 'border-accent font-bold text-ink'
                          : 'border-transparent font-medium text-ink-muted hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </fieldset>
            </div>
          )}

          {allDone && index < totalExercises - 1 && (
            <button
              type="button"
              onClick={onJumpNext}
              className="pressable mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-sage-soft px-3 py-2 text-xs font-semibold text-sage"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              Дальше
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ) : null}

      {/* Раскрывающиеся техника и история — тихо и чисто */}
      <div className="mt-3 space-y-1 border-t border-line pt-2">
        <details
          className="disclosure"
          onToggle={(e) => setTechOpen((e.currentTarget as HTMLDetailsElement).open)}
        >
          <summary className="flex min-h-9 items-center justify-between gap-2 text-xs font-semibold text-ink-muted hover:text-ink">
            <span>Техника</span>
            <ChevronDown className="disclosure-chevron h-4 w-4 shrink-0 text-ink-subtle" />
          </summary>

          {techOpen && (
            <div className="mt-2.5 space-y-3 pb-1">
              <p className="text-xs leading-relaxed text-ink-muted">{exercise.shortCue}</p>
              <ExerciseTechniqueSchematic exercise={exercise} />

              <div>
                <p className="text-xs font-semibold text-ink">Как выполнять</p>
                <ol className="mt-1.5 space-y-1.5">
                  {exercise.technique.steps.map((step, i) => (
                    <li key={step} className="flex gap-2 text-xs leading-relaxed text-ink">
                      <span className="metric-inline text-[11px] font-bold text-accent-bright">
                        {i + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div>
                <p className="text-xs font-semibold text-terracotta">Частые ошибки</p>
                <ul className="mt-1 space-y-1">
                  {exercise.technique.mistakes.map((mistake) => (
                    <li key={mistake} className="flex gap-2 text-xs leading-snug text-ink-muted">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-terracotta" />
                      <span>{mistake}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl bg-surface-raised p-3 text-xs">
                <p className="font-bold text-ink">Дыхание</p>
                <p className="mt-0.5 leading-snug text-ink-muted">{exercise.technique.breathing}</p>
              </div>

              {showEyeSafetyHint && (
                <div className="flex items-start gap-2 rounded-2xl bg-steel-soft p-3 text-xs">
                  <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 text-steel" />
                  <p className="leading-snug text-ink-muted">{exercise.technique.eyeSafety}</p>
                </div>
              )}
            </div>
          )}
        </details>

        {historyEntries.length > 0 && (
          <details
            className="disclosure"
            onToggle={(e) => setHistoryOpen((e.currentTarget as HTMLDetailsElement).open)}
          >
            <summary className="flex min-h-9 items-center justify-between gap-2 text-xs font-semibold text-ink-muted hover:text-ink">
              <span className="inline-flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-ink-subtle" />
                История ({historyEntries.length}) · рекорд {bestTotal}
                {exercise.isTimed ? 'с' : ''}
              </span>
              <ChevronDown className="disclosure-chevron h-4 w-4 shrink-0 text-ink-subtle" />
            </summary>

            {historyOpen && (
              <ul className="mt-1.5 divide-y divide-line">
                {historyEntries.map((entry) => {
                  const isRecord = bestTotal > 0 && entry.totalReps === bestTotal;
                  return (
                    <li
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="metric-inline text-ink-subtle">
                          {formatShortDate(entry.dateKey)}
                        </span>
                        {entry.isRampUp && (
                          <span className="text-[11px] font-bold text-steel">вкат.</span>
                        )}
                        {isRecord && (
                          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-bright">
                            PR
                          </span>
                        )}
                      </div>
                      <span className="metric-inline font-bold text-ink">
                        {entry.sets
                          .map((s) => `${s.reps}${exercise.isTimed ? 'с' : ''}`)
                          .join(' / ')}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </details>
        )}
      </div>
    </article>
  );
});
