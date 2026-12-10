import { Smartphone } from 'lucide-react';
import { memo } from 'react';
import { useApp } from '../context/AppContext';
import { useTimerState } from '../context/TimerContext';
import { useWakeLock } from '../hooks/useWakeLock';

/**
 * Изолированный компонент, подписанный на TimerStateContext и AppContext,
 * чтобы тики таймера не вызывали ререндер App/шапки, но экран не тух во время тренировки или таймера.
 */
export const WakeLockIndicator = memo(function WakeLockIndicator() {
  const { state } = useApp();
  const { timer } = useTimerState();

  const shouldLock = Boolean(
    state.keepScreenAwake && (state.activeSession !== null || timer?.running),
  );
  const { isLocked } = useWakeLock(shouldLock);

  if (!isLocked) return null;

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sage/35 bg-sage-soft px-2 py-1 text-[11px] font-semibold text-sage"
      title="Экран не погаснет во время тренировки и таймера"
    >
      <Smartphone className="h-3 w-3 shrink-0" />
      <span className="hidden min-[360px]:inline">Экран</span>
    </span>
  );
});
