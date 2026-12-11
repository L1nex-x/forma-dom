import { CheckCircle2, Clock, Flame, PenLine, Repeat, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { RollingNumber } from '../../design-system/RollingNumber';
import type { WorkoutSummaryData } from '../../types/app';

interface WorkoutSummaryModalProps {
  summary: WorkoutSummaryData | null;
  onClose: () => void;
}

/**
 * Экран итогов завершённой тренировки v3.0:
 * живой одометр цифр, шиммер новых PR, тактильная 3D-кнопка и заметка дня.
 * Основной 2-волновой салют-конфетти рендерится на 120 Гц Canvas (ParticleLayer).
 */
export function WorkoutSummaryModal({ summary, onClose }: WorkoutSummaryModalProps) {
  const { todayKey, todayLog, setDayNote } = useApp();
  const [note, setNote] = useState(todayLog.note);

  const lastSummaryRef = useRef<WorkoutSummaryData | null>(summary);
  if (summary) lastSummaryRef.current = summary;
  const shown = summary ?? lastSummaryRef.current;

  useEffect(() => {
    if (summary) {
      setNote(todayLog.note);
    }
  }, [summary, todayLog.note]);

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
                {shown.isRampUp
                  ? 'Мягкое вкатывание'
                  : shown.isPlanB
                    ? 'План Б закрыт'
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
