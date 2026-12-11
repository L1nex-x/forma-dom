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
  isCurrentActive: boolean;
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
  isCurrentActive,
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
      className={`card-contain card-pad rounded-[24px] ${
        allDone
          ? 'bg-surface ring-1 ring-sage/45'
          : isCurrentActive
            ? 'bg-surface ring-1 ring-accent/55'
            : 'bg-surface'
      }`}
    >
      {/* Шапка упражнения */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] font-extrabold text-ink-subtle tabular-nums">
              {String(index + 1).padStart(2, '0')}
            </span>
            {isCurrentActive && !allDone && (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-extrabold text-accent-bright">
                Сейчас
              </span>
            )}
            <span className="rounded-full bg-surface-raised px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
              {exercise.equipment}
            </span>
            {isReplaced && (
              <span className="rounded-full bg-steel-soft px-2.5 py-0.5 text-[11px] font-bold text-steel">
                Заменено
              </span>
            )}
            {isNewPrLive && (
              <span className="animate-pr-pop inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-extrabold text-accent-on">
                <Award className="h-3 w-3" /> Новый PR
              </span>
            )}
          </div>
          <h3 className="mt-2 text-[16px] leading-snug font-extrabold tracking-tight text-ink">
            {exercise.name}
          </h3>
        </div>

        <button
          type="button"
          onClick={onOpenSwap}
          className="flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-surface-raised px-3 py-1.5 text-[11px] font-bold text-ink-muted hover:text-ink active:scale-[0.95]"
          aria-label={`Заменить упражнение ${exercise.name}`}
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          <span className="hidden min-[360px]:inline">Заменить</span>
        </button>
      </div>

      {/* Целевые параметры */}
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs font-semibold text-ink-muted tabular-nums">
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

      {/* Подсказка прогрессии */}
      {showProgressionHints && suggestProgression && !isRampUp && (
        <div className="mt-2.5 flex items-start gap-2 rounded-2xl bg-accent-soft px-3.5 py-2.5 text-xs">
          <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-bright" />
          <p className="leading-snug text-ink">
            2 тренировки подряд закрыта верхняя граница — можно замедлить темп до 3 сек или
            усложнить вариант.
          </p>
        </div>
      )}

      {/* Прошлый результат + 1-тап «Как в прошлый раз» */}
      {lastRepsLine && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface-raised/70 px-3.5 py-2.5">
          <div className="min-w-0 text-xs">
            <span className="text-ink-subtle">Прошлый раз: </span>
            <span className="font-mono font-bold text-ink tabular-nums">{lastRepsLine}</span>
            {lastEntry?.load && <span className="text-ink-muted"> · {lastEntry.load}</span>}
          </div>
          {isSessionActive && (
            <button
              type="button"
              onClick={() => onCopyLast(exercise.id)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-3 py-1 text-[11px] font-bold text-ink active:scale-[0.95]"
            >
              <Copy className="h-3 w-3 text-accent-bright" />
              Как в прошлый раз
            </button>
          )}
        </div>
      )}

      {/* Подходы (интерактив во время тренировки) */}
      {isSessionActive ? (
        <div className="mt-3 space-y-2">
          {exercise.isTimed && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-sage-soft px-3.5 py-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sage">
                <Timer className="h-3.5 w-3.5" />
                Таймер подхода
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[30, 45, 60].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onStartPlankTimer(sec, `${exercise.name} · ${sec}с`)}
                    className="rounded-full bg-sage px-3 py-1 font-mono text-xs font-extrabold text-sage-on tabular-nums active:scale-[0.94]"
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
              className={`rounded-2xl p-2.5 ${
                set.completed ? 'bg-sage-soft' : 'bg-surface-raised/65'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface font-mono text-xs font-extrabold text-ink-muted tabular-nums">
                    {setIdx + 1}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSet(exercise.id, setIdx, {
                          reps: Math.max(1, set.reps - (exercise.isTimed ? 5 : 1)),
                        })
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink active:scale-[0.92]"
                      aria-label="Уменьшить повторения"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[3.2rem] text-center font-mono text-base font-extrabold text-ink tabular-nums">
                      {set.reps}
                      <span className="text-[11px] font-semibold text-ink-muted">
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
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink active:scale-[0.92]"
                      aria-label="Увеличить повторения"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Кнопка отметки подхода с пружинистым check-pop */}
                <button
                  key={`${exercise.id}-chk-${setIdx}-${set.completed ? '1' : '0'}`}
                  type="button"
                  onClick={() => onToggleSetComplete(exercise.id, setIdx, exercise.restSeconds)}
                  className={`flex h-10 min-w-12 shrink-0 items-center justify-center rounded-2xl px-3.5 text-xs font-bold transition-transform duration-100 active:scale-[0.92] ${
                    set.completed
                      ? 'animate-check-pop bg-sage text-sage-on'
                      : 'bg-surface text-ink-muted hover:text-ink'
                  }`}
                  aria-label={
                    set.completed ? 'Снять отметку подхода' : 'Отметить подход выполненным'
                  }
                >
                  <Check className="h-4.5 w-4.5 stroke-[2.75]" />
                </button>
              </div>

              {exercise.loadOptions.length > 1 && (
                <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
                  {exercise.loadOptions.map((opt) => {
                    const active = set.load === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onUpdateSet(exercise.id, setIdx, { load: opt })}
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          active ? 'bg-accent-soft text-accent-bright' : 'bg-surface text-ink-muted'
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

          {allDone && index < totalExercises - 1 && (
            <button
              type="button"
              onClick={onJumpNext}
              className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-sage-soft px-3 py-2 text-xs font-extrabold text-sage active:scale-[0.98]"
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
          className="mt-3 flex min-h-11 w-full items-center justify-center rounded-2xl bg-surface-raised px-3 py-2 text-xs font-bold text-ink active:scale-[0.98]"
        >
          Начать тренировку, чтобы отмечать подходы
        </button>
      )}

      {/* Раскрывающиеся блоки: техника и мини-история */}
      <div className="mt-3.5 space-y-1.5 border-t border-line pt-2.5">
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
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface-raised/65 px-3.5 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-ink-subtle tabular-nums">
                          {formatShortDate(entry.dateKey)}
                        </span>
                        {entry.isRampUp && (
                          <span className="rounded-full bg-steel-soft px-2 py-0.5 text-[10px] font-bold text-steel">
                            вкат.
                          </span>
                        )}
                        {isRecord && (
                          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-extrabold text-accent-bright">
                            PR
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-bold text-ink tabular-nums">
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
