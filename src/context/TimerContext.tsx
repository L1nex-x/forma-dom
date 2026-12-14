import { App as CapApp } from '@capacitor/app';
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
import { isNativeAndroid } from '../storage/native';
import type { ActiveTimer } from '../types/app';
import { playTimerDoneFeedback } from '../utils/feedback';
import {
  addNativeRestTimerTime,
  getNativeRestTimerState,
  type NativeRestTimerState,
  startNativeRestTimer,
  stopNativeRestTimer,
  subscribeNativeRestTimer,
} from '../utils/nativeRestTimer';

interface StartTimerMeta {
  exerciseName?: string;
  nextSetLabel?: string;
}

interface TimerStateValue {
  timer: ActiveTimer | null;
  timerFinishedLabel: string | null;
}

interface TimerActionsValue {
  startTimer: (
    kind: ActiveTimer['kind'],
    label: string,
    seconds: number,
    meta?: StartTimerMeta,
  ) => void;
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

  const restMetaRef = useRef<StartTimerMeta>({});
  const timerRef = useRef<ActiveTimer | null>(timer);
  timerRef.current = timer;

  // Применяет состояние, пришедшее из шторки уведомлений Android («+15 сек», «Сброс», завершение в фоне)
  const syncFromNativeState = useCallback((native: NativeRestTimerState) => {
    const cur = timerRef.current;

    if (native.reason === 'stopped') {
      if (cur?.kind === 'rest') {
        setTimer(null);
      }
      return;
    }

    if (native.finished) {
      if (cur?.kind === 'rest') {
        setTimerFinishedLabel(cur.label);
        setTimer(null);
      }
      return;
    }

    if (native.running && native.endTimeMs > Date.now()) {
      const remain = Math.max(1, Math.ceil((native.endTimeMs - Date.now()) / 1000));
      setTimer((prev) => {
        if (prev && prev.kind !== 'rest') return prev;
        const label =
          prev?.label ??
          (native.exerciseName ? `Отдых · ${native.exerciseName}` : 'Отдых между подходами');
        return {
          kind: 'rest',
          label,
          totalSeconds: Math.max(prev?.totalSeconds ?? 0, native.durationSec, remain),
          remainingSeconds: remain,
          running: true,
          endsAtMs: native.endTimeMs,
        };
      });
    } else if (cur?.kind === 'rest' && cur.running && !native.running && native.reason === 'poll') {
      // Нативный сервис был остановлен пользователем из шторки, пока приложение было в фоне
      setTimer(null);
    }
  }, []);

  // Подписка на живые события шторки уведомлений Android + синхронизация при возврате из фона
  useEffect(() => {
    const unsubNative = subscribeNativeRestTimer(syncFromNativeState);

    const handleResumeSync = () => {
      // 1. Мгновенно пересчитываем локальный таймер по абсолютному endsAtMs
      const cur = timerRef.current;
      if (cur?.running && cur.endsAtMs) {
        const left = Math.max(0, Math.ceil((cur.endsAtMs - Date.now()) / 1000));
        if (left <= 0) {
          setTimerFinishedLabel(cur.label);
          setTimer(null);
        } else if (left !== cur.remainingSeconds) {
          setTimer((prev) => (prev ? { ...prev, remainingSeconds: left } : null));
        }
      }
      // 2. Подтягиваем возможное изменение (+15с / Сброс) из шторки Android
      if (isNativeAndroid()) {
        void getNativeRestTimerState().then((st) => {
          if (st) syncFromNativeState(st);
        });
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleResumeSync();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    let capHandle: { remove: () => Promise<void> } | null = null;
    if (isNativeAndroid()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) handleResumeSync();
      }).then((h) => {
        capHandle = h;
      });
    }

    return () => {
      unsubNative();
      document.removeEventListener('visibilitychange', handleVisibility);
      if (capHandle) {
        void capHandle.remove();
      }
    };
  }, [syncFromNativeState]);

  // Точный отсчёт по Date.now(), устойчивый к засыпанию экрана,
  // обновляет ТОЛЬКО TimerStateContext (никаких ререндеров страниц)
  const activeEndsAt = timer?.running ? timer.endsAtMs : null;
  const activeLabel = timer?.label ?? '';
  const activeKind = timer?.kind ?? null;

  useEffect(() => {
    if (!activeEndsAt) return;

    const tick = () => {
      const left = Math.max(0, Math.ceil((activeEndsAt - Date.now()) / 1000));
      if (left <= 0) {
        playTimerDoneFeedback(soundRef.current, vibrationRef.current);
        setTimerFinishedLabel(activeLabel);
        setTimer(null);
        if (activeKind === 'rest') {
          void stopNativeRestTimer();
        }
      } else {
        setTimer((prev) =>
          prev && prev.remainingSeconds !== left ? { ...prev, remainingSeconds: left } : prev,
        );
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [activeEndsAt, activeLabel, activeKind]);

  const startTimer = useCallback(
    (kind: ActiveTimer['kind'], label: string, seconds: number, meta?: StartTimerMeta) => {
      const safeSec = Math.max(5, Math.round(seconds));
      const endTimeMs = Date.now() + safeSec * 1000;
      setTimerFinishedLabel(null);
      setTimer({
        kind,
        label,
        totalSeconds: safeSec,
        remainingSeconds: safeSec,
        running: true,
        endsAtMs: endTimeMs,
      });

      if (kind === 'rest') {
        restMetaRef.current = meta ?? {};
        void startNativeRestTimer({
          endTimeMs,
          durationSec: safeSec,
          exerciseName: meta?.exerciseName,
          nextSetLabel: meta?.nextSetLabel,
        });
      }
    },
    [],
  );

  const addTimerSeconds = useCallback((delta: number) => {
    const cur = timerRef.current;
    if (!cur) return;

    setTimer((prev) => {
      if (!prev) return null;
      const baseMs =
        prev.running && prev.endsAtMs ? Math.max(Date.now(), prev.endsAtMs) : Date.now();
      const nextRemaining = prev.running
        ? Math.max(5, Math.ceil((baseMs - Date.now()) / 1000) + delta)
        : Math.max(5, prev.remainingSeconds + delta);
      const nextTotal = Math.max(prev.totalSeconds, nextRemaining);
      return {
        ...prev,
        totalSeconds: nextTotal,
        remainingSeconds: nextRemaining,
        endsAtMs: prev.running ? Date.now() + nextRemaining * 1000 : null,
      };
    });

    if (cur.kind === 'rest' && cur.running) {
      void addNativeRestTimerTime(delta);
    }
  }, []);

  const toggleTimerPause = useCallback(() => {
    const cur = timerRef.current;
    if (!cur) return;

    if (cur.running) {
      const left = cur.endsAtMs
        ? Math.max(1, Math.ceil((cur.endsAtMs - Date.now()) / 1000))
        : cur.remainingSeconds;
      setTimer({ ...cur, running: false, remainingSeconds: left, endsAtMs: null });
      if (cur.kind === 'rest') {
        void stopNativeRestTimer();
      }
    } else {
      const endTimeMs = Date.now() + cur.remainingSeconds * 1000;
      setTimer({
        ...cur,
        running: true,
        endsAtMs: endTimeMs,
      });
      if (cur.kind === 'rest') {
        void startNativeRestTimer({
          endTimeMs,
          durationSec: cur.totalSeconds,
          exerciseName: restMetaRef.current.exerciseName,
          nextSetLabel: restMetaRef.current.nextSetLabel,
        });
      }
    }
  }, []);

  const stopTimer = useCallback(() => {
    const cur = timerRef.current;
    setTimer(null);
    setTimerFinishedLabel(null);
    if (!cur || cur.kind === 'rest') {
      void stopNativeRestTimer();
    }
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
