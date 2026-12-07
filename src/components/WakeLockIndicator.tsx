import { Sun } from 'lucide-react';
import { memo } from 'react';
import { useApp } from '../context/AppContext';
import { useTimerState } from '../context/TimerContext';
import { useWakeLock } from '../hooks/useWakeLock';

/**
 * Изолированный компонент управления Screen Wake Lock:
 * удерживает экран активным во время идущей тренировки или работающего таймера
 * и показывает компактный индикатор в шапке без ререндера остальных экранов.
 */
export const WakeLockIndicator = memo(function WakeLockIndicator() {
  const { state, activeTab } = useApp();
  const { timer } = useTimerState();

  const shouldLock =
    state.keepScreenAwake &&
    (Boolean(timer?.running) || (Boolean(state.activeSession) && activeTab === 'workout'));

  const { isLocked } = useWakeLock(shouldLock);

  if (!isLocked) return null;

  return (
    <span
      title="Экран не погаснет во время тренировки или таймера"
      className="inline-flex items-center gap-1 rounded-full border border-amber/30 bg-amber-soft px-2 py-1 text-[10px] font-bold text-amber-bright"
    >
      <Sun className="h-3 w-3" />
      <span className="hidden sm:inline">Экран</span>
    </span>
  );
});
