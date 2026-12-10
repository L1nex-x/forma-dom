import { useEffect, useRef, useState } from 'react';
import { isNativeApp, setNativeKeepAwake } from '../storage/native';

/**
 * Удерживает экран включённым во время активной тренировки или таймера:
 * — на Android (Capacitor) использует нативный @capacitor-community/keep-awake;
 * — в браузере/PWA использует Screen Wake Lock API с безопасной деградацией.
 */
export function useWakeLock(shouldLock: boolean): { isLocked: boolean; isSupported: boolean } {
  const native = isNativeApp();
  const webSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof navigator.wakeLock?.request === 'function';
  const isSupported = native || webSupported;

  const [isLocked, setIsLocked] = useState(false);
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!isSupported) return;

    let cancelled = false;

    if (native) {
      void setNativeKeepAwake(shouldLock).then((active) => {
        if (!cancelled) setIsLocked(active);
      });
      return () => {
        cancelled = true;
        void setNativeKeepAwake(false);
      };
    }

    const releaseCurrent = async () => {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current && !current.released) {
        try {
          await current.release();
        } catch {
          // Блокировка уже снята браузером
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
  }, [isSupported, native, shouldLock]);

  return { isLocked, isSupported };
}
