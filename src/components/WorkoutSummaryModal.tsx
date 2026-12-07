import { Check, Clock, Flame, Pill, Trophy } from 'lucide-react';
import { memo } from 'react';
import { useApp } from '../context/AppContext';
import type { WorkoutSummaryData } from '../types/app';
import { ModalDialog } from './ModalDialog';

interface WorkoutSummaryModalProps {
  summary: WorkoutSummaryData | null;
  onClose: () => void;
  onGoToProgress: () => void;
}

export const WorkoutSummaryModal = memo(function WorkoutSummaryModal({
  summary,
  onClose,
  onGoToProgress,
}: WorkoutSummaryModalProps) {
  const { todayLog, toggleCreatine } = useApp();

  return (
    <ModalDialog
      open={Boolean(summary)}
      onClose={onClose}
      title="Тренировка засчитана!"
      subtitle={
        summary
          ? `${summary.workoutTitle}${summary.isRampUp ? ' · мягкое вкатывание' : ''}`
          : undefined
      }
    >
      {summary ? (
        <div className="space-y-4">
          {/* Ключевые цифры */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-white/10 bg-canvas p-3 text-center">
              <Clock className="mx-auto h-4 w-4 text-amber" />
              <p className="mt-1 font-mono text-lg font-extrabold text-ink tabular-nums">
                {summary.durationMinutes}
                <span className="ml-0.5 text-[11px] font-semibold text-ink-muted">мин</span>
              </p>
              <p className="text-[10px] font-semibold text-ink-muted">Время</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-canvas p-3 text-center">
              <Flame className="mx-auto h-4 w-4 text-sage" />
              <p className="mt-1 font-mono text-lg font-extrabold text-ink tabular-nums">
                {summary.totalSetsDone}
              </p>
              <p className="text-[10px] font-semibold text-ink-muted">Подходов</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-canvas p-3 text-center">
              <Trophy className="mx-auto h-4 w-4 text-amber-bright" />
              <p className="mt-1 font-mono text-lg font-extrabold text-ink tabular-nums">
                {summary.totalReps > 0 ? summary.totalReps : `${summary.totalPlankSeconds}с`}
              </p>
              <p className="text-[10px] font-semibold text-ink-muted">
                {summary.totalReps > 0 ? 'Повторений' : 'Планка'}
              </p>
            </div>
          </div>

          {/* Новые личные рекорды (PR) */}
          {summary.newPrs.length > 0 ? (
            <div className="space-y-2 rounded-2xl border border-amber/40 bg-amber-soft p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-bright">
                <Trophy className="h-4 w-4" />
                Новые личные рекорды ({summary.newPrs.length})
              </p>
              <ul className="space-y-1.5">
                {summary.newPrs.map((pr) => (
                  <li
                    key={pr.exerciseId}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate font-semibold text-ink">{pr.exerciseName}</span>
                    <span className="shrink-0 font-mono font-bold text-amber-bright tabular-nums">
                      {pr.previousBest}
                      {pr.isTimed ? 'с' : ''} → {pr.newBest}
                      {pr.isTimed ? 'с' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Быстрая отметка креатина после тренировки */}
          <button
            type="button"
            onClick={toggleCreatine}
            className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-transform duration-100 active:scale-[0.99] ${
              todayLog.creatineDone
                ? 'border-sage/45 bg-sage-soft'
                : 'border-white/12 bg-surface-raised'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Pill
                className={`h-4 w-4 shrink-0 ${
                  todayLog.creatineDone ? 'text-sage' : 'text-amber-bright'
                }`}
              />
              <div>
                <p className="text-xs font-bold text-ink">Ужин + 5 г креатина с водой</p>
                <p className="text-[11px] text-ink-muted">
                  {todayLog.creatineDone
                    ? 'Креатин на сегодня уже отмечен'
                    : 'Нажми, чтобы сразу отметить приём'}
                </p>
              </div>
            </div>
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                todayLog.creatineDone
                  ? 'border-sage bg-sage text-[#101712]'
                  : 'border-white/20 bg-canvas text-transparent'
              }`}
            >
              <Check className="h-4 w-4" strokeWidth={3} />
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl border border-white/15 bg-surface-raised text-sm font-bold text-ink transition-transform duration-100 active:scale-95"
            >
              Закрыть
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToProgress();
              }}
              className="min-h-[46px] rounded-xl bg-sage text-sm font-extrabold text-[#101712] transition-transform duration-100 active:scale-95"
            >
              В прогресс
            </button>
          </div>
        </div>
      ) : null}
    </ModalDialog>
  );
});
