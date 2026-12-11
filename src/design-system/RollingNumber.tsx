import { memo, useEffect, useRef } from 'react';

interface RollingNumberProps {
  value: number;
  decimals?: number;
  className?: string;
  durationMs?: number;
}

function formatNumber(val: number, decimals: number): string {
  const fixed = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
  return decimals > 0 ? fixed.replace('.', ',') : fixed;
}

/**
 * Плавный 120 Гц счётчик-одометр без лишних React-ререндеров:
 * обновляет textContent напрямую через ref по requestAnimationFrame.
 */
export const RollingNumber = memo(function RollingNumber({
  value,
  decimals = 0,
  className = '',
  durationMs = 340,
}: RollingNumberProps) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const prevRef = useRef<number>(value);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    const from = prevRef.current;
    const to = value;
    prevRef.current = to;

    const isCalm =
      document.documentElement.dataset.motion === 'calm' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (isCalm || Math.abs(to - from) < 0.001) {
      el.textContent = formatNumber(to, decimals);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      // easeOutQuart — быстрый старт и мягкая доводка
      const eased = 1 - (1 - t) ** 4;
      const current = from + (to - from) * eased;
      el.textContent = formatNumber(current, decimals);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        el.textContent = formatNumber(to, decimals);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [value, decimals, durationMs]);

  return (
    <span ref={spanRef} className={`tabular-nums ${className}`}>
      {formatNumber(value, decimals)}
    </span>
  );
});
