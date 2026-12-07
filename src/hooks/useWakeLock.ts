import { useEffect, useRef, useState } from 'react';

/**
 * Управляет Screen Wake Lock API: удерживает экран включённым во время активной тренировки
 * или таймера, освобождает при сворачивании вкладки и безопасно деградирует при отсутствии API.
 */
export function useWakeLock(shouldLock: boolean): { isLocked: boolean; isSupported: boolean } {
  const isSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof navigator.wakeLock?.request === 'function';

  const [isLocked, setIsLocked] = useState(false);
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!isSupported) return;

    let cancelled = false;

    const releaseCurrent = async () => {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current && !current.released) {
        try {
          await current.release();
        } catch {
          // Игнорируем ошибку, если блокировка уже снята браузером
        }
      }
      if (!cancelled) setIsLocked(false);
    };

    const requestLock = async () => {
      if (cancelled || !shouldLock || document.visibilityState !== 'visible') return;
      if (sentinelRef.current && !sentinelRef.current.released) return;

      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) {
          void sentinel.release();
          return;
        }
        sentinelRef.current = sentinel;
        setIsLocked(true);

        const onRelease = () => {
          sentinelRef.current = null;
          if (!cancelled) setIsLocked(false);
        };
        sentinel.addEventListener('release', onRelease);
      } catch {
        // Например, низкий заряд батареи или политика энергосбережения
        if (!cancelled) setIsLocked(false);
      }
    };

    if (shouldLock) {
      void requestLock();
    } else {
      void releaseCurrent();
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && shouldLock) {
        void requestLock();
      } else if (document.visibilityState === 'hidden') {
        void releaseCurrent();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      void releaseCurrent();
    };
  }, [isSupported, shouldLock]);

  return { isLocked, isSupported };
}
