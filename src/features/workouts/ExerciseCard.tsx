import {
  ArrowDown,
  ArrowLeftRight,
  Award,
  Check,
  ChevronDown,
  Copy,
  Eye,
  History,
  Minus,
  Plus,
  Sparkles,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { memo, useState } from 'react';
import type { Exercise, SetLog } from '../../types/app';
import { formatShortDate } from '../../utils/dates';
import type { ExerciseHistoryEntry } from '../../utils/workoutStats';
import { ExerciseDiagram } from './ExerciseDiagram';

interface ExerciseCardProps {
  exercise: Exercise;
  index: number;
  totalExercises: number;
  isReplaced: boolean;
  isSessionActive: boolean;
  isRampUp: boolean;
  sets: SetLog[];
  historyEntries: ExerciseHistoryEntry[];
  bestTotal: number;
  suggestProgression: boolean;
  showProgressionHints: boolean;
  showEyeSafetyHint: boolean;
  onStartWorkout: () => void;
  onOpenSwap: () => void;
  onUpdateSet: (exerciseId: string, setIndex: number, patch: Partial<SetLog>) => void;
  onToggleSetComplete: (exerciseId: string, setIndex: number, restSeconds: number) => void;
  onCopyLast: (exerciseId: string) => void;
  onStartPlankTimer: (seconds: number, label: string) => void;
  onJumpNext: () => void;
}

export const ExerciseCard = memo(function ExerciseCard({
  exercise,
  index,
  totalExercises,
  isReplaced,
  isSessionActive,
  isRampUp,
  sets,
  historyEntries,
  bestTotal,
  suggestProgression,
  showProgressionHints,
  showEyeSafetyHint,
  onStartWorkout,
  onOpenSwap,
  onUpdateSet,
  onToggleSetComplete,
  onCopyLast,
  onStartPlankTimer,
  onJumpNext,
}: ExerciseCardProps) {
  const [techOpen, setTechOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const completedCount = sets.filter((s) => s.completed).length;
  const allDone = sets.length > 0 && completedCount === sets.length;
  const currentSum = sets.reduce((acc, s) => (s.completed ? acc + s.reps : acc), 0);
  const isNewPrLive = isSessionActive && bestTotal > 0 && currentSum > bestTotal;
  const lastEntry = historyEntries[0] ?? null;
  const lastRepsLine = lastEntry
    ? lastEntry.sets.map((s) => `${s.reps}${exercise.isTimed ? 'с' : ''}`).join(' / ')
    : null;

  return (
    <article
      id={`exercise-card-${exercise.id}`}
      className={`card-contain card-pad rounded-2xl border ${
        allDone ? 'border-sage/45 bg-surface' : 'border-line bg-surface'
      }`}
    >
      {/* Шапка упражнения */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] font-bold text-ink-subtle tabular-nums">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="rounded-md bg-surface-raised px-2 py-0.5 text-[11px] font-medium text-ink-muted">
              {exercise.equipment}
            </span>
            {isReplaced && (
              <span className="rounded-md bg-steel-soft px-2 py-0.5 text-[11px] font-semibold text-steel">
                Заменено
              </span>
            )}
            {isNewPrLive && (
              <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent-bright">
                <Award className="h-3 w-3" /> PR
              </span>
            )}
          </div>
          <h3 className="mt-1.5 text-[15px] leading-snug font-bold text-ink">{exercise.name}</h3>
        </div>

        <button
          type="button"
          onClick={onOpenSwap}
          className="flex min-h-9 shrink-0 items-center gap-1 rounded-xl border border-line bg-surface-raised px-2.5 py-1.5 text-[11px] font-semibold text-ink-muted hover:border-line-strong hover:text-ink active:scale-[0.96]"
          aria-label={`Заменить упражнение ${exercise.name}`}
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          <span className="hidden min-[360px]:inline">Заменить</span>
        </button>
      </div>

      {/* Целевые параметры */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-ink-muted tabular-nums">
        <span>
          {sets.length} × {exercise.repsLabel}
        </span>
        <span className="text-ink-subtle">·</span>
        <span>Отдых {exercise.restSeconds}с</span>
        {isRampUp && (
          <>
            <span className="text-ink-subtle">·</span>
            <span className="text-steel">Вкатывание</span>
          </>
        )}
      </div>

      <p className="mt-2 text-xs leading-relaxed text-ink-muted">{exercise.shortCue}</p>

      {/* Подсказка прогрессии (отключаема в настройках) */}
      {showProgressionHints && suggestProgression && !isRampUp && (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-accent/35 bg-accent-soft px-3 py-2 text-xs">
          <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-bright" />
          <p className="leading-snug text-ink">
            2 тренировки подряд закрыта верхняя граница — можно замедлить темп до 3 сек или
            усложнить вариант.
          </p>
        </div>
      )}

      {/* Прошлый результат + кнопка «Как в прошлый раз» */}
      {lastRepsLine && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-raised/65 px-3 py-2">
          <div className="min-w-0 text-xs">
            <span className="text-ink-subtle">Прошлый раз: </span>
            <span className="font-mono font-semibold text-ink tabular-nums">{lastRepsLine}</span>
            {lastEntry?.load && <span className="text-ink-muted"> · {lastEntry.load}</span>}
          </div>
          {isSessionActive && (
            <button
              type="button"
              onClick={() => onCopyLast(exercise.id)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink active:scale-[0.96]"
            >
              <Copy className="h-3 w-3" />
              Как в прошлый раз
            </button>
          )}
        </div>
      )}

      {/* Подходы (интерактив во время тренировки) */}
      {isSessionActive ? (
        <div className="mt-3 space-y-2">
          {/* Встроенный таймер для статики (Планка / Стульчик) */}
          {exercise.isTimed && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage/35 bg-sage-soft px-3 py-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sage">
                <Timer className="h-3.5 w-3.5" />
                Таймер подхода
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[30, 45, 60].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onStartPlankTimer(sec, `${exercise.name} · ${sec}с`)}
                    className="rounded-lg bg-sage px-2.5 py-1 font-mono text-xs font-bold text-sage-on tabular-nums active:scale-[0.96]"
                  >
                    {sec}с
                  </button>
                ))}
              </div>
            </div>
          )}

          {sets.map((set, setIdx) => (
            <div
              key={`${exercise.id}-set-${setIdx + 1}`}
              className={`rounded-xl border p-2.5 ${
                set.completed
                  ? 'border-sage/40 bg-sage-soft/75'
                  : 'border-line bg-surface-raised/55'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-surface font-mono text-xs font-bold text-ink-muted tabular-nums">
                    {setIdx + 1}
                  </span>

                  {/* Степпер повторений/секунд */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSet(exercise.id, setIdx, {
                          reps: Math.max(1, set.reps - (exercise.isTimed ? 5 : 1)),
                        })
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink active:scale-[0.94]"
                      aria-label="Уменьшить повторения"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[3.1rem] text-center font-mono text-sm font-bold text-ink tabular-nums">
                      {set.reps}
                      <span className="text-[11px] font-normal text-ink-muted">
                        {exercise.isTimed ? 'с' : ''}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSet(exercise.id, setIdx, {
                          reps: Math.min(180, set.reps + (exercise.isTimed ? 5 : 1)),
                        })
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink active:scale-[0.94]"
                      aria-label="Увеличить повторения"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Кнопка отметки подхода */}
                <button
                  type="button"
                  onClick={() => onToggleSetComplete(exercise.id, setIdx, exercise.restSeconds)}
                  className={`flex h-10 min-w-12 shrink-0 items-center justify-center gap-1 rounded-xl px-3 text-xs font-bold transition-transform duration-100 active:scale-[0.95] ${
                    set.completed
                      ? 'bg-sage text-sage-on'
                      : 'border border-line-strong bg-surface text-ink hover:border-accent'
                  }`}
                  aria-label={
                    set.completed ? 'Снять отметку подхода' : 'Отметить подход выполненным'
                  }
                >
                  <Check className="h-4 w-4 stroke-[2.5]" />
                </button>
              </div>

              {/* Выбор веса / варианта (если их больше одного) */}
              {exercise.loadOptions.length > 1 && (
                <div className="no-scrollbar mt-2 flex gap-1 overflow-x-auto">
                  {exercise.loadOptions.map((opt) => {
                    const active = set.load === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onUpdateSet(exercise.id, setIdx, { load: opt })}
                        className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                          active
                            ? 'border-accent/55 bg-accent-soft text-accent-bright'
                            : 'border-line bg-surface text-ink-muted'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

          {/* Быстрый переход к следующему упражнению после закрытия всех подходов */}
          {allDone && index < totalExercises - 1 && (
            <button
              type="button"
              onClick={onJumpNext}
              className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-sage/40 bg-sage-soft px-3 py-2 text-xs font-bold text-sage active:scale-[0.98]"
            >
              <Sparkles className="h-3.5 w-3.5" />К следующему упражнению
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={onStartWorkout}
          className="mt-3 flex min-h-10 w-full items-center justify-center rounded-xl border border-line-strong bg-surface-raised px-3 py-2 text-xs font-semibold text-ink active:scale-[0.98]"
        >
          Начать тренировку, чтобы отмечать подходы
        </button>
      )}

      {/* Раскрывающиеся блоки: техника и мини-история (ленивый рендер для 120 Гц) */}
      <div className="mt-3 space-y-2 border-t border-line pt-2.5">
        <details
          className="disclosure"
          onToggle={(e) => setTechOpen((e.currentTarget as HTMLDetailsElement).open)}
        >
          <summary className="flex min-h-9 items-center justify-between gap-2 rounded-xl px-1 text-xs font-semibold text-ink-muted hover:text-ink">
            <span>Как делать правильно и схема</span>
            <ChevronDown className="disclosure-chevron h-4 w-4 shrink-0 text-ink-subtle" />
          </summary>

          {techOpen && (
            <div className="mt-2.5 space-y-3">
              <ExerciseDiagram kind={exercise.diagram} />

              <div>
                <p className="text-[11px] font-bold tracking-wider text-ink-subtle uppercase">
                  Техника
                </p>
                <ol className="mt-1.5 space-y-1.5">
                  {exercise.technique.steps.map((step, i) => (
                    <li key={step} className="flex gap-2 text-xs leading-relaxed text-ink">
                      <span className="font-mono text-[11px] font-bold text-accent-bright">
                        {i + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div>
                <p className="text-[11px] font-bold tracking-wider text-terracotta uppercase">
                  Частые ошибки
                </p>
                <ul className="mt-1 space-y-1">
                  {exercise.technique.mistakes.map((mistake) => (
                    <li key={mistake} className="flex gap-2 text-xs leading-snug text-ink-muted">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-terracotta" />
                      <span>{mistake}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-line bg-surface-raised p-2.5 text-xs">
                <p className="font-semibold text-ink">Дыхание</p>
                <p className="mt-0.5 leading-snug text-ink-muted">{exercise.technique.breathing}</p>
              </div>

              {showEyeSafetyHint && (
                <div className="flex items-start gap-2 rounded-xl border border-steel/35 bg-steel-soft p-2.5 text-xs">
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
            <summary className="flex min-h-9 items-center justify-between gap-2 rounded-xl px-1 text-xs font-semibold text-ink-muted hover:text-ink">
              <span className="inline-flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-ink-subtle" />
                История ({historyEntries.length}) · рекорд {bestTotal}
                {exercise.isTimed ? 'с' : ''}
              </span>
              <ChevronDown className="disclosure-chevron h-4 w-4 shrink-0 text-ink-subtle" />
            </summary>

            {historyOpen && (
              <ul className="mt-2 space-y-1.5">
                {historyEntries.map((entry) => {
                  const isRecord = bestTotal > 0 && entry.totalReps === bestTotal;
                  return (
                    <li
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-raised/60 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-ink-subtle tabular-nums">
                          {formatShortDate(entry.dateKey)}
                        </span>
                        {entry.isRampUp && (
                          <span className="rounded bg-steel-soft px-1.5 py-0.5 text-[10px] font-semibold text-steel">
                            вкат.
                          </span>
                        )}
                        {isRecord && (
                          <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-accent-bright">
                            PR
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-semibold text-ink tabular-nums">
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
