import { Award, CheckCircle2, Clock, Flame, NotebookPen, Repeat, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import type { WorkoutSummaryData } from '../../types/app';

interface WorkoutSummaryModalProps {
  summary: WorkoutSummaryData | null;
  onClose: () => void;
}

export function WorkoutSummaryModal({ summary, onClose }: WorkoutSummaryModalProps) {
  const { todayKey, todayLog, setDayNote } = useApp();
  const [noteDraft, setNoteDraft] = useState(todayLog.note);

  useEffect(() => {
    if (summary) {
      setNoteDraft(todayLog.note);
    }
  }, [summary, todayLog.note]);

  const handleClose = () => {
    if (noteDraft.trim() !== todayLog.note.trim()) {
      setDayNote(todayKey, noteDraft.trim());
    }
    onClose();
  };

  return (
    <ModalDialog
      open={summary !== null}
      onClose={handleClose}
      title="Тренировка сохранена"
      subtitle={summary?.workoutTitle}
    >
      {summary && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl border border-sage/35 bg-sage-soft p-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage text-sage-on">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">
                {summary.isRampUp
                  ? 'Отличное мягкое вкатывание'
                  : summary.isPlanB
                    ? 'Ритм сохранён по Плану Б'
                    : 'Сильная работа — так держать'}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Запись автоматически добавлена в календарь.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-line bg-surface-raised p-3 text-center">
              <Clock className="mx-auto h-4 w-4 text-ink-subtle" />
              <p className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">
                {summary.durationMinutes}
              </p>
              <p className="text-[11px] text-ink-muted">мин</p>
            </div>
            <div className="rounded-xl border border-line bg-surface-raised p-3 text-center">
              <Repeat className="mx-auto h-4 w-4 text-accent-bright" />
              <p className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">
                {summary.totalSetsDone}
              </p>
              <p className="text-[11px] text-ink-muted">подходов</p>
            </div>
            <div className="rounded-xl border border-line bg-surface-raised p-3 text-center">
              <Flame className="mx-auto h-4 w-4 text-sage" />
              <p className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">
                {summary.totalReps > 0 ? summary.totalReps : `${summary.totalPlankSeconds}с`}
              </p>
              <p className="text-[11px] text-ink-muted">
                {summary.totalReps > 0 ? 'повторов' : 'статики'}
              </p>
            </div>
          </div>

          {summary.newPrs.length > 0 && (
            <div className="rounded-2xl border border-accent/40 bg-accent-soft p-3.5">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-accent-bright" />
                <p className="text-xs font-bold text-accent-bright uppercase">
                  Новые личные рекорды ({summary.newPrs.length})
                </p>
              </div>
              <ul className="mt-2.5 space-y-2">
                {summary.newPrs.map((pr) => (
                  <li
                    key={pr.exerciseId}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 truncate font-semibold text-ink">
                      <Award className="h-3.5 w-3.5 shrink-0 text-accent-bright" />
                      <span className="truncate">{pr.exerciseName}</span>
                    </span>
                    <span className="shrink-0 font-mono font-bold text-accent-bright tabular-nums">
                      {pr.previousBest} → {pr.newBest} {pr.isTimed ? 'сек' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Быстрая заметка в дневник календаря */}
          <div className="rounded-2xl border border-line bg-surface-raised/60 p-3">
            <label
              htmlFor="workout-summary-note"
              className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted"
            >
              <NotebookPen className="h-3.5 w-3.5" />
              Заметка в календарь за сегодня (необязательно)
            </label>
            <textarea
              id="workout-summary-note"
              rows={2}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Например: хорошо пошло, можно добавлять темп..."
              className="mt-2 w-full resize-none rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="flex min-h-12 w-full items-center justify-center rounded-xl bg-accent px-4 py-3 text-sm font-bold text-accent-on transition-transform duration-100 active:scale-[0.98]"
          >
            Отлично, закрыть
          </button>
        </div>
      )}
    </ModalDialog>
  );
}
