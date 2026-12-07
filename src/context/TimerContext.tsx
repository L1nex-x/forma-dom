import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ActiveTimer } from '../types/app';
import { playTimerDoneFeedback } from '../utils/feedback';

interface TimerStateValue {
  timer: ActiveTimer | null;
  timerFinishedLabel: string | null;
}

interface TimerActionsValue {
  startTimer: (kind: ActiveTimer['kind'], label: string, seconds: number) => void;
  addTimerSeconds: (delta: number) => void;
  toggleTimerPause: () => void;
  stopTimer: () => void;
  dismissTimerFinished: () => void;
}

const TimerStateContext = createContext<TimerStateValue | null>(null);
const TimerActionsContext = createContext<TimerActionsValue | null>(null);

interface TimerProviderProps {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  children: ReactNode;
}

export function TimerProvider({ soundEnabled, vibrationEnabled, children }: TimerProviderProps) {
  const [timer, setTimer] = useState<ActiveTimer | null>(null);
  const [timerFinishedLabel, setTimerFinishedLabel] = useState<string | null>(null);

  const soundRef = useRef(soundEnabled);
  const vibrationRef = useRef(vibrationEnabled);
  soundRef.current = soundEnabled;
  vibrationRef.current = vibrationEnabled;

  // Точный отсчёт по Date.now(), устойчивый к засыпанию экрана,
  // обновляет ТОЛЬКО TimerStateContext (никаких ререндеров страниц)
  const activeEndsAt = timer?.running ? timer.endsAtMs : null;
  const activeLabel = timer?.label ?? '';

  useEffect(() => {
    if (!activeEndsAt) return;

    const tick = () => {
      const left = Math.max(0, Math.ceil((activeEndsAt - Date.now()) / 1000));
      if (left <= 0) {
        playTimerDoneFeedback(soundRef.current, vibrationRef.current);
        setTimerFinishedLabel(activeLabel);
        setTimer(null);
      } else {
        setTimer((prev) =>
          prev && prev.remainingSeconds !== left ? { ...prev, remainingSeconds: left } : prev,
        );
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [activeEndsAt, activeLabel]);

  const startTimer = useCallback((kind: ActiveTimer['kind'], label: string, seconds: number) => {
    const safeSec = Math.max(5, Math.round(seconds));
    setTimerFinishedLabel(null);
    setTimer({
      kind,
      label,
      totalSeconds: safeSec,
      remainingSeconds: safeSec,
      running: true,
      endsAtMs: Date.now() + safeSec * 1000,
    });
  }, []);

  const addTimerSeconds = useCallback((delta: number) => {
    setTimer((prev) => {
      if (!prev) return null;
      const nextRemaining = Math.max(5, prev.remainingSeconds + delta);
      const nextTotal = Math.max(prev.totalSeconds, nextRemaining);
      return {
        ...prev,
        totalSeconds: nextTotal,
        remainingSeconds: nextRemaining,
        endsAtMs: prev.running ? Date.now() + nextRemaining * 1000 : null,
      };
    });
  }, []);

  const toggleTimerPause = useCallback(() => {
    setTimer((prev) => {
      if (!prev) return null;
      if (prev.running) {
        const left = prev.endsAtMs
          ? Math.max(1, Math.ceil((prev.endsAtMs - Date.now()) / 1000))
          : prev.remainingSeconds;
        return { ...prev, running: false, remainingSeconds: left, endsAtMs: null };
      }
      return {
        ...prev,
        running: true,
        endsAtMs: Date.now() + prev.remainingSeconds * 1000,
      };
    });
  }, []);

  const stopTimer = useCallback(() => {
    setTimer(null);
    setTimerFinishedLabel(null);
  }, []);

  const dismissTimerFinished = useCallback(() => {
    setTimerFinishedLabel(null);
  }, []);

  const stateValue = useMemo<TimerStateValue>(
    () => ({ timer, timerFinishedLabel }),
    [timer, timerFinishedLabel],
  );

  // Стабильный объект коллбэков — ссылка никогда не меняется при тиках таймера
  const actionsValue = useMemo<TimerActionsValue>(
    () => ({
      startTimer,
      addTimerSeconds,
      toggleTimerPause,
      stopTimer,
      dismissTimerFinished,
    }),
    [startTimer, addTimerSeconds, toggleTimerPause, stopTimer, dismissTimerFinished],
  );

  return (
    <TimerActionsContext.Provider value={actionsValue}>
      <TimerStateContext.Provider value={stateValue}>{children}</TimerStateContext.Provider>
    </TimerActionsContext.Provider>
  );
}

export function useTimerState(): TimerStateValue {
  const ctx = useContext(TimerStateContext);
  if (!ctx) {
    throw new Error('useTimerState должен использоваться внутри TimerProvider');
  }
  return ctx;
}

export function useTimerActions(): TimerActionsValue {
  const ctx = useContext(TimerActionsContext);
  if (!ctx) {
    throw new Error('useTimerActions должен использоваться внутри TimerProvider');
  }
  return ctx;
}
