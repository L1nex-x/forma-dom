import { CheckCircle2, Pause, Play, Plus, X } from 'lucide-react';
import { memo } from 'react';
import { useTimerActions, useTimerState } from '../../context/TimerContext';
import { ProgressRing } from '../../design-system/ProgressRing';
import { formatSeconds } from '../../utils/dates';

/**
 * Фирменная плавающая Dynamic Pill таймера v3.0:
 * контрастная капсула с кольцевым прогрессом и управлением одним большим пальцем.
 */
export const ActiveTimerBar = memo(function ActiveTimerBar() {
  const { timer, timerFinishedLabel } = useTimerState();
  const { addTimerSeconds, toggleTimerPause, stopTimer, dismissTimerFinished } = useTimerActions();

  if (!timer && !timerFinishedLabel) return null;

  if (!timer && timerFinishedLabel) {
    return (
      <div className="pointer-events-none fixed right-0 bottom-[5.85rem] left-0 z-30 mx-auto max-w-md px-3.5">
        <div
          className="pointer-events-auto flex items-center justify-between gap-2.5 rounded-full border border-sage/45 bg-surface py-2 pr-2 pl-4"
          style={{ boxShadow: '0 8px 22px rgba(0, 0, 0, 0.24)' }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2 className="animate-check-pop h-5 w-5 shrink-0 text-sage" />
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-ink">Пора в подход</p>
              <p className="truncate text-[11px] text-ink-muted">{timerFinishedLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissTimerFinished}
            className="btn-tactile btn-tactile-sage shrink-0 rounded-full bg-sage px-4 py-2 text-xs font-extrabold text-sage-on"
          >
            Готово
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
  const ringColor = isPlank ? 'var(--sage)' : isCook ? 'var(--food)' : 'var(--accent)';

  return (
    <div className="pointer-events-none fixed right-0 bottom-[5.85rem] left-0 z-30 mx-auto max-w-md px-3.5">
      <div
        className="pointer-events-auto flex items-center justify-between gap-2 rounded-full border border-line-strong bg-surface-raised py-1.5 pr-2 pl-2.5"
        style={{ boxShadow: '0 10px 24px rgba(0, 0, 0, 0.28)' }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <ProgressRing
            progress={progress}
            size={42}
            strokeWidth={4}
            color={ringColor}
            trackColor="var(--bg-surface)"
          >
            <span className="font-mono text-[10px] font-extrabold text-ink tabular-nums">
              {Math.ceil(progress * 100)}%
            </span>
          </ProgressRing>
          <div className="min-w-0">
            <p className="truncate text-[10.5px] font-semibold text-ink-muted">{timer.label}</p>
            <p className="font-mono text-[20px] leading-none font-extrabold text-ink tabular-nums">
              {formatSeconds(timer.remainingSeconds)}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => addTimerSeconds(15)}
            className="flex h-10 items-center gap-0.5 rounded-full bg-surface px-3 font-mono text-xs font-extrabold text-ink tabular-nums active:scale-[0.93]"
            aria-label="Добавить 15 секунд"
          >
            <Plus className="h-3 w-3" />
            15с
          </button>
          <button
            type="button"
            onClick={toggleTimerPause}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-accent-on active:scale-[0.93]"
            aria-label={timer.running ? 'Пауза таймера' : 'Продолжить таймер'}
          >
            {timer.running ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
          </button>
          <button
            type="button"
            onClick={stopTimer}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-muted hover:text-ink active:scale-[0.93]"
            aria-label="Пропустить таймер"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
});
