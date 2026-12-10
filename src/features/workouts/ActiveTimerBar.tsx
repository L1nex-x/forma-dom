import { CheckCircle2, Pause, Play, Plus, Timer, X } from 'lucide-react';
import { memo } from 'react';
import { useTimerActions, useTimerState } from '../../context/TimerContext';
import { formatSeconds } from '../../utils/dates';

export const ActiveTimerBar = memo(function ActiveTimerBar() {
  const { timer, timerFinishedLabel } = useTimerState();
  const { addTimerSeconds, toggleTimerPause, stopTimer, dismissTimerFinished } = useTimerActions();

  if (!timer && !timerFinishedLabel) return null;

  if (!timer && timerFinishedLabel) {
    return (
      <div className="fixed right-0 bottom-[5.15rem] left-0 z-30 mx-auto max-w-md px-3">
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-sage/45 bg-surface px-3.5 py-2.5 shadow-sm">
          <div className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-sage" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">Время вышло</p>
              <p className="truncate text-xs text-ink-muted">{timerFinishedLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissTimerFinished}
            className="shrink-0 rounded-xl bg-sage px-3.5 py-2 text-xs font-bold text-sage-on transition-transform duration-100 active:scale-[0.96]"
          >
            Ок
          </button>
        </div>
      </div>
    );
  }

  if (!timer) return null;

  const progress = Math.max(
    0,
    Math.min(1, timer.remainingSeconds / Math.max(1, timer.totalSeconds)),
  );
  const isPlank = timer.kind === 'plank';
  const isCook = timer.kind === 'cook';

  const barBg = isPlank ? 'bg-sage' : isCook ? 'bg-steel' : 'bg-accent';
  const iconColor = isPlank ? 'text-sage' : isCook ? 'text-steel' : 'text-accent-bright';

  return (
    <div className="fixed right-0 bottom-[5.15rem] left-0 z-30 mx-auto max-w-md px-3">
      <div className="overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-sm">
        <div className="h-1 w-full bg-surface-raised">
          <div
            className={`h-full w-full origin-left ${barBg}`}
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>
        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Timer className={`h-4.5 w-4.5 shrink-0 ${iconColor}`} />
            <div className="min-w-0">
              <p className="truncate text-[11px] font-medium text-ink-muted">{timer.label}</p>
              <p className="font-mono text-xl leading-tight font-bold text-ink tabular-nums">
                {formatSeconds(timer.remainingSeconds)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => addTimerSeconds(15)}
              className="flex min-h-9 items-center gap-0.5 rounded-xl border border-line bg-surface-raised px-2.5 text-xs font-semibold text-ink tabular-nums active:scale-[0.96]"
              aria-label="Добавить 15 секунд"
            >
              <Plus className="h-3 w-3" />
              15с
            </button>
            <button
              type="button"
              onClick={toggleTimerPause}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface-raised text-ink active:scale-[0.96]"
              aria-label={timer.running ? 'Пауза таймера' : 'Продолжить таймер'}
            >
              {timer.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={stopTimer}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface-raised text-ink-muted hover:text-ink active:scale-[0.96]"
              aria-label="Пропустить таймер"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
