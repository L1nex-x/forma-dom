import { CheckCircle2, Pause, Play, Plus, SkipForward, Timer } from 'lucide-react';
import { memo } from 'react';
import { useTimerActions, useTimerState } from '../context/TimerContext';
import { formatSeconds } from '../utils/dates';

export const ActiveTimerBar = memo(function ActiveTimerBar() {
  const { timer, timerFinishedLabel } = useTimerState();
  const { addTimerSeconds, toggleTimerPause, stopTimer, dismissTimerFinished } = useTimerActions();

  if (!timer && !timerFinishedLabel) return null;

  if (!timer && timerFinishedLabel) {
    return (
      <div className="fixed inset-x-0 bottom-[78px] z-40 mx-auto w-[min(calc(100%-1.5rem),500px)] md:bottom-[88px]">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-sage/45 bg-[#16231C] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-sage" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-sage">
                Время вышло
              </p>
              <p className="truncate text-sm font-semibold text-ink">{timerFinishedLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissTimerFinished}
            className="shrink-0 rounded-xl bg-sage px-3.5 py-2 text-xs font-bold text-[#101412] transition-transform duration-100 active:scale-95"
          >
            Понятно
          </button>
        </div>
      </div>
    );
  }

  if (!timer) return null;

  const progressRatio = Math.max(
    0,
    Math.min(1, (timer.totalSeconds - timer.remainingSeconds) / timer.totalSeconds),
  );

  const accentClass =
    timer.kind === 'plank'
      ? 'border-sage/45 bg-[#15201B]'
      : timer.kind === 'cook'
        ? 'border-steel/45 bg-[#161E26]'
        : 'border-amber/45 bg-[#1E1A14]';

  const barColor =
    timer.kind === 'plank' ? 'bg-sage' : timer.kind === 'cook' ? 'bg-steel' : 'bg-amber';

  return (
    <div className="fixed inset-x-0 bottom-[78px] z-40 mx-auto w-[min(calc(100%-1.5rem),500px)] md:bottom-[88px]">
      <div className={`relative overflow-hidden rounded-2xl border px-4 py-3 ${accentClass}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/6">
              <Timer className="h-5 w-5 text-amber-bright" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-ink-muted">{timer.label}</p>
              <p className="font-mono text-2xl font-bold leading-tight text-ink tabular-nums">
                {formatSeconds(timer.remainingSeconds)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => addTimerSeconds(15)}
              className="flex h-10 items-center gap-1 rounded-xl border border-white/12 bg-white/6 px-2.5 text-xs font-bold text-ink transition-transform duration-100 active:scale-95"
              title="Добавить 15 секунд"
            >
              <Plus className="h-3.5 w-3.5" />
              15с
            </button>
            <button
              type="button"
              onClick={toggleTimerPause}
              aria-label={timer.running ? 'Пауза' : 'Продолжить'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/6 text-ink transition-transform duration-100 active:scale-95"
            >
              {timer.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={stopTimer}
              aria-label="Пропустить таймер"
              className="flex h-10 items-center gap-1 rounded-xl bg-amber px-3 text-xs font-bold text-[#14120E] transition-transform duration-100 active:scale-95"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>Стоп</span>
            </button>
          </div>
        </div>

        <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full w-full origin-left rounded-full transition-transform duration-200 ${barColor}`}
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>
      </div>
    </div>
  );
});
