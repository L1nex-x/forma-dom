import {
  CheckCircle2,
  Clock,
  Flame,
  PenLine,
  Repeat,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { RollingNumber } from '../../design-system/RollingNumber';
import type { SessionEffortRating, WorkoutSummaryData } from '../../types/app';
import { computeNextSessionPreview } from '../../utils/progressionEngine';

interface WorkoutSummaryModalProps {
  summary: WorkoutSummaryData | null;
  onClose: () => void;
}

const SESSION_EFFORT_OPTIONS: {
  id: SessionEffortRating;
  label: string;
  activeCls: string;
}[] = [
  { id: 'easy', label: 'Легко', activeCls: 'bg-sage text-sage-on' },
  { id: 'normal', label: 'Оптимально', activeCls: 'bg-accent text-accent-on' },
  { id: 'hard', label: 'Тяжело', activeCls: 'bg-water text-water-on' },
  { id: 'too-hard', label: 'Слишком тяжело', activeCls: 'bg-terracotta text-white' },
];

/**
 * Экран итогов завершённой тренировки:
 * — живой одометр цифр, шиммер новых PR;
 * — 1-тап оценка ощущения всей тренировки («Легко · Оптимально · Тяжело · Слишком тяжело»);
 * — живое превью «Что изменится в следующий раз» (вверх / вниз), обновляемое сразу по клику.
 */
export function WorkoutSummaryModal({ summary, onClose }: WorkoutSummaryModalProps) {
  const { state, todayKey, todayLog, setDayNote, setCompletedWorkoutEffort } = useApp();
  const [note, setNote] = useState(todayLog.note);

  const lastSummaryRef = useRef<WorkoutSummaryData | null>(summary);
  if (summary) lastSummaryRef.current = summary;
  const shown = summary ?? lastSummaryRef.current;

  useEffect(() => {
    if (summary) {
      setNote(todayLog.note);
    }
  }, [summary, todayLog.note]);

  const savedLog = useMemo(() => {
    if (!shown) return null;
    return state.workoutHistory.find((l) => l.id === shown.logId) ?? null;
  }, [shown, state.workoutHistory]);

  const currentEffort: SessionEffortRating =
    savedLog?.sessionEffort ?? shown?.initialSessionEffort ?? 'normal';

  const nextPreview = useMemo(() => {
    if (!savedLog || savedLog.isPlanB || savedLog.isDeload || savedLog.isRampUp) return null;
    return computeNextSessionPreview(savedLog, state);
  }, [savedLog, state]);

  const handleDone = () => {
    if (note.trim() !== todayLog.note.trim()) {
      setDayNote(todayKey, note.trim());
    }
    onClose();
  };

  return (
    <ModalDialog
      open={summary !== null}
      onClose={handleDone}
      title="Тренировка сохранена"
      subtitle={shown ? shown.workoutTitle : undefined}
    >
      {shown && (
        <div className="space-y-4">
          <div className="flex items-center gap-3.5 rounded-3xl bg-sage-soft p-4">
            <span className="animate-check-pop flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sage text-sage-on">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-base font-extrabold text-ink">
                {shown.isDeload
                  ? 'Разгрузка выполнена'
                  : shown.isRampUp
                    ? 'Плавный возврат выполнен'
                    : shown.isPlanB
                      ? 'План Б выполнен'
                      : 'Тренировка выполнена'}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">Добавлено в календарь</p>
            </div>
          </div>

          {/* 3 ключевые метрики с одометром через вертикальные hairlines */}
          <div className="grid grid-cols-3 divide-x divide-line rounded-3xl bg-surface-raised/70 py-3.5">
            <div className="px-2 text-center">
              <Clock className="mx-auto h-4 w-4 text-ink-subtle" />
              <p className="mt-1.5 font-mono text-2xl leading-none font-extrabold text-ink tabular-nums">
                <RollingNumber value={shown.durationMinutes} durationMs={480} />
              </p>
              <p className="mt-1 text-[11px] font-semibold text-ink-muted">мин</p>
            </div>
            <div className="px-2 text-center">
              <Repeat className="mx-auto h-4 w-4 text-accent-bright" />
              <p className="mt-1.5 font-mono text-2xl leading-none font-extrabold text-ink tabular-nums">
                <RollingNumber value={shown.totalSetsDone} durationMs={520} />
              </p>
              <p className="mt-1 text-[11px] font-semibold text-ink-muted">подходов</p>
            </div>
            <div className="px-2 text-center">
              <Flame className="mx-auto h-4 w-4 text-sage" />
              <p className="mt-1.5 font-mono text-2xl leading-none font-extrabold text-ink tabular-nums">
                {shown.totalReps > 0 ? (
                  <RollingNumber value={shown.totalReps} durationMs={620} />
                ) : (
                  <>
                    <RollingNumber value={shown.totalPlankSeconds} durationMs={620} />с
                  </>
                )}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-ink-muted">
                {shown.totalReps > 0 ? 'повторов' : 'статики'}
              </p>
            </div>
          </div>

          {/* 1-тап общая оценка тяжести всей тренировки для автоматической адаптации следующей */}
          {savedLog && !shown.isPlanB && (
            <div className="rounded-3xl bg-surface-raised/70 p-3.5">
              <p className="text-xs font-extrabold text-ink">Как далась тренировка?</p>
              <fieldset
                className="mt-2.5 grid grid-cols-2 gap-1.5 border-0 p-0"
                aria-label="Общее ощущение от тренировки"
              >
                {SESSION_EFFORT_OPTIONS.map((opt) => {
                  const active = currentEffort === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCompletedWorkoutEffort(shown.logId, opt.id)}
                      className={`min-h-10 rounded-2xl px-3 py-2 text-xs font-extrabold transition-transform duration-100 active:scale-[0.96] ${
                        active ? opt.activeCls : 'bg-surface text-ink-muted hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </fieldset>
            </div>
          )}

          {/* Живое превью изменений на следующую тренировку */}
          {nextPreview && nextPreview.items.length > 0 && (
            <div
              className={`rounded-3xl p-3.5 ${
                nextPreview.tone === 'down'
                  ? 'bg-water-soft'
                  : nextPreview.tone === 'up'
                    ? 'bg-sage-soft'
                    : 'bg-surface-raised/70'
              }`}
            >
              <div className="flex items-center gap-2">
                {nextPreview.tone === 'down' ? (
                  <TrendingDown className="h-4 w-4 shrink-0 text-water-bright" />
                ) : nextPreview.tone === 'up' ? (
                  <TrendingUp className="h-4 w-4 shrink-0 text-sage" />
                ) : (
                  <SlidersHorizontal className="h-4 w-4 shrink-0 text-ink-muted" />
                )}
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold text-ink-muted">
                    Что изменится в следующий раз
                  </p>
                  <p className="text-xs font-extrabold text-ink">{nextPreview.headline}</p>
                </div>
              </div>

              <ul className="mt-2.5 divide-y divide-line">
                {nextPreview.items.map((item) => (
                  <li key={item.exerciseId} className="py-2 first:pt-1 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-xs font-bold text-ink">
                        {item.exerciseName}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          item.direction === 'down'
                            ? 'bg-surface text-water-bright'
                            : item.direction === 'up'
                              ? 'bg-surface text-sage'
                              : 'bg-surface text-ink-muted'
                        }`}
                      >
                        {item.badge}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                        item.direction === 'down'
                          ? 'text-water-bright'
                          : item.direction === 'up'
                            ? 'text-sage'
                            : 'text-ink-muted'
                      }`}
                    >
                      {item.changeText}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {shown.newPrs.length > 0 && (
            <div className="pr-shimmer animate-pr-pop rounded-3xl bg-accent-soft p-4">
              <div className="flex items-center gap-2">
                <Trophy className="h-4.5 w-4.5 text-accent-bright" />
                <p className="text-xs font-extrabold text-accent-bright">
                  Новые рекорды ({shown.newPrs.length})
                </p>
              </div>
              <ul className="mt-2.5 divide-y divide-line">
                {shown.newPrs.map((pr) => (
                  <li
                    key={pr.exerciseId}
                    className="flex items-center justify-between gap-2 py-1.5 text-xs"
                  >
                    <span className="truncate font-semibold text-ink">{pr.exerciseName}</span>
                    <span className="shrink-0 font-mono font-extrabold text-accent-bright tabular-nums">
                      {pr.previousBest} → {pr.newBest}
                      {pr.isTimed ? 'с' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <label
              htmlFor="workout-summary-note"
              className="flex items-center gap-1.5 text-xs font-bold text-ink-muted"
            >
              <PenLine className="h-3.5 w-3.5 text-ink-subtle" />
              Заметка
            </label>
            <textarea
              id="workout-summary-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Ощущения, запас в подходах..."
              className="mt-2 w-full rounded-2xl bg-surface-raised px-3.5 py-2.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>

          <button
            type="button"
            onClick={handleDone}
            className="btn-primary flex min-h-13 w-full items-center justify-center rounded-2xl bg-accent px-5 text-sm font-extrabold text-accent-on"
          >
            Отлично
          </button>
        </div>
      )}
    </ModalDialog>
  );
}
