import { Award, CheckCircle2, Clock, Flame, NotebookPen, Repeat, Trophy } from 'lucide-react';
import { type CSSProperties, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import type { WorkoutSummaryData } from '../../types/app';

interface WorkoutSummaryModalProps {
  summary: WorkoutSummaryData | null;
  onClose: () => void;
}

const CONFETTI_PIECES: { id: string; cx: string; cy: string; cr: string; color: string }[] = [
  { id: 'c1', cx: '-96px', cy: '-38px', cr: '-45deg', color: 'var(--accent)' },
  { id: 'c2', cx: '-68px', cy: '-66px', cr: '35deg', color: 'var(--creatine)' },
  { id: 'c3', cx: '-32px', cy: '-74px', cr: '-20deg', color: 'var(--water)' },
  { id: 'c4', cx: '18px', cy: '-78px', cr: '55deg', color: 'var(--sage)' },
  { id: 'c5', cx: '62px', cy: '-62px', cr: '-40deg', color: 'var(--sleep)' },
  { id: 'c6', cx: '94px', cy: '-34px', cr: '30deg', color: 'var(--accent-bright)' },
  { id: 'c7', cx: '-82px', cy: '14px', cr: '75deg', color: 'var(--sage)' },
  { id: 'c8', cx: '84px', cy: '18px', cr: '-65deg', color: 'var(--creatine)' },
  { id: 'c9', cx: '-46px', cy: '-42px', cr: '110deg', color: 'var(--food)' },
  { id: 'c10', cx: '48px', cy: '-44px', cr: '-95deg', color: 'var(--water)' },
];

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
        <div className="relative space-y-4">
          {/* Лёгкий однократный GPU-салют при завершении тренировки */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-8 left-1/2 z-10 h-0 w-0"
          >
            {CONFETTI_PIECES.map((piece) => (
              <span
                key={piece.id}
                className="animate-confetti absolute h-2 w-2.5 rounded-xs"
                style={
                  {
                    backgroundColor: piece.color,
                    '--cx': piece.cx,
                    '--cy': piece.cy,
                    '--cr': piece.cr,
                  } as CSSProperties
                }
              />
            ))}
          </div>

          <div className="flex items-center gap-3 rounded-2xl bg-sage-soft p-3.5">
            <span className="animate-check-pop flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sage text-sage-on">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-ink">
                {summary.isRampUp
                  ? 'Отличное мягкое вкатывание'
                  : summary.isPlanB
                    ? 'Ритм сохранён по Плану Б'
                    : 'Сильная работа — так держать!'}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">Запись уже отмечена в календаре.</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-surface-raised p-3 text-center">
              <Clock className="mx-auto h-4 w-4 text-ink-subtle" />
              <p className="mt-1 font-mono text-lg font-extrabold text-ink tabular-nums">
                {summary.durationMinutes}
              </p>
              <p className="text-[11px] text-ink-muted">мин</p>
            </div>
            <div className="rounded-2xl bg-surface-raised p-3 text-center">
              <Repeat className="mx-auto h-4 w-4 text-accent-bright" />
              <p className="mt-1 font-mono text-lg font-extrabold text-ink tabular-nums">
                {summary.totalSetsDone}
              </p>
              <p className="text-[11px] text-ink-muted">подходов</p>
            </div>
            <div className="rounded-2xl bg-surface-raised p-3 text-center">
              <Flame className="mx-auto h-4 w-4 text-sage" />
              <p className="mt-1 font-mono text-lg font-extrabold text-ink tabular-nums">
                {summary.totalReps > 0 ? summary.totalReps : `${summary.totalPlankSeconds}с`}
              </p>
              <p className="text-[11px] text-ink-muted">
                {summary.totalReps > 0 ? 'повторов' : 'статики'}
              </p>
            </div>
          </div>

          {summary.newPrs.length > 0 && (
            <div className="animate-pr-pop rounded-2xl bg-accent-soft p-3.5">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-accent-bright" />
                <p className="text-xs font-extrabold text-accent-bright uppercase">
                  Новые рекорды ({summary.newPrs.length})
                </p>
              </div>
              <ul className="mt-2.5 space-y-2">
                {summary.newPrs.map((pr) => (
                  <li
                    key={pr.exerciseId}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 truncate font-bold text-ink">
                      <Award className="h-3.5 w-3.5 shrink-0 text-accent-bright" />
                      <span className="truncate">{pr.exerciseName}</span>
                    </span>
                    <span className="shrink-0 font-mono font-extrabold text-accent-bright tabular-nums">
                      {pr.previousBest} → {pr.newBest} {pr.isTimed ? 'с' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-2xl bg-surface-raised/65 p-3">
            <label
              htmlFor="workout-summary-note"
              className="flex items-center gap-1.5 text-xs font-bold text-ink-muted"
            >
              <NotebookPen className="h-3.5 w-3.5" />
              Заметка за сегодня
            </label>
            <textarea
              id="workout-summary-note"
              rows={2}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Хорошо пошло, чувствуется запас..."
              className="mt-2 w-full resize-none rounded-xl bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-accent px-4 py-3 text-sm font-extrabold text-accent-on transition-transform duration-100 active:scale-[0.98]"
          >
            Готово
          </button>
        </div>
      )}
    </ModalDialog>
  );
}
