import { useEffect, useRef } from 'react';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const ROW_H = 40;

function safeHapticTick(enabled: boolean) {
  if (!enabled || typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(5);
  } catch {
    // ignore
  }
}

interface WheelColumnProps {
  items: number[];
  selected: number;
  ariaLabel: string;
  vibrationEnabled: boolean;
  onSelect: (val: number) => void;
}

function WheelColumn({ items, selected, ariaLabel, vibrationEnabled, onSelect }: WheelColumnProps) {
  const scrollerRef = useRef<HTMLFieldSetElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastReportedRef = useRef<number>(selected);
  const mountedRef = useRef(false);
  const programmaticUntilRef = useRef(0);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    if (!mountedRef.current || selected !== lastReportedRef.current) {
      const idx = Math.max(0, items.indexOf(selected));
      programmaticUntilRef.current = performance.now() + 180;
      el.scrollTop = idx * ROW_H;
      lastReportedRef.current = selected;
      mountedRef.current = true;
    }
  }, [items, selected]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const commitFromScrollTop = () => {
      if (performance.now() < programmaticUntilRef.current) return;
      const idx = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ROW_H)));
      const nextVal = items[idx];
      if (nextVal !== undefined && nextVal !== lastReportedRef.current) {
        lastReportedRef.current = nextVal;
        safeHapticTick(vibrationEnabled);
        onSelect(nextVal);
      }
    };

    const hasScrollSnapChange = 'onscrollsnapchange' in HTMLElement.prototype;
    const onSnapChange = (ev: Event) => {
      if (performance.now() < programmaticUntilRef.current) return;
      const snapTarget = (ev as Event & { snapTargetBlock?: Element | null }).snapTargetBlock;
      if (snapTarget instanceof HTMLElement && snapTarget.dataset.wheelValue !== undefined) {
        const parsed = Number.parseInt(snapTarget.dataset.wheelValue, 10);
        if (Number.isFinite(parsed) && parsed !== lastReportedRef.current) {
          lastReportedRef.current = parsed;
          safeHapticTick(vibrationEnabled);
          onSelect(parsed);
          return;
        }
      }
      commitFromScrollTop();
    };

    const onScroll = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        commitFromScrollTop();
      });
    };

    if (hasScrollSnapChange) {
      el.addEventListener('scrollsnapchange', onSnapChange);
    } else {
      el.addEventListener('scroll', onScroll, { passive: true });
    }

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (hasScrollSnapChange) {
        el.removeEventListener('scrollsnapchange', onSnapChange);
      } else {
        el.removeEventListener('scroll', onScroll);
      }
    };
  }, [items, onSelect, vibrationEnabled]);

  const handleRowTap = (val: number) => {
    const el = scrollerRef.current;
    const idx = items.indexOf(val);
    if (el && idx >= 0) {
      programmaticUntilRef.current = performance.now() + 260;
      el.scrollTo({ top: idx * ROW_H, behavior: 'smooth' });
    }
    lastReportedRef.current = val;
    safeHapticTick(vibrationEnabled);
    onSelect(val);
  };

  return (
    <fieldset
      ref={scrollerRef}
      aria-label={ariaLabel}
      className="no-scrollbar m-0 h-[148px] min-w-0 overflow-y-auto border-0 px-0 py-[54px]"
      style={{ scrollSnapType: 'y mandatory', overscrollBehavior: 'contain' }}
    >
      {items.map((val) => {
        const active = val === selected;
        return (
          <button
            key={val}
            type="button"
            data-wheel-value={val}
            onClick={() => handleRowTap(val)}
            className={`flex h-[40px] w-full items-center justify-center metric-display transition-opacity duration-100 ${
              active
                ? 'text-[26px] font-bold text-ink opacity-100'
                : 'text-[17px] font-medium text-ink-muted opacity-40'
            }`}
            style={{ scrollSnapAlign: 'center' }}
          >
            {String(val).padStart(2, '0')}
          </button>
        );
      })}
    </fieldset>
  );
}

interface SleepTimeWheelPickerProps {
  /** Текущее время в формате HH:MM */
  value: string;
  /** Цветовой акцент центральной фокусной полосы (Лёг = sleep, Встал = accent) */
  accentTone?: 'sleep' | 'accent';
  vibrationEnabled?: boolean;
  onChange: (hhmm: string) => void;
}

/**
 * Плавный 120 Гц встроенный барабан выбора времени (часы 00–23, минуты 00–55 с шагом 5):
 * — без нативного системного time-пикера;
 * — мгновенная фиксация через CSS scroll-snap + scrollsnapchange с rAF-фоллбэком;
 * — 0 blur, 0 layout-анимаций, чистое затухание кромок градиентом под активную тему.
 */
export function SleepTimeWheelPicker({
  value,
  accentTone = 'sleep',
  vibrationEnabled = true,
  onChange,
}: SleepTimeWheelPickerProps) {
  const [hStr, mStr] = value.split(':');
  const rawH = Math.max(0, Math.min(23, Number.parseInt(hStr ?? '23', 10) || 0));
  const rawM = Math.max(0, Math.min(59, Number.parseInt(mStr ?? '0', 10) || 0));
  const snappedM = Math.min(55, Math.round(rawM / 5) * 5);

  const emitTime = (nextH: number, nextM: number) => {
    const hh = String(((nextH % 24) + 24) % 24).padStart(2, '0');
    const mm = String(((nextM % 60) + 60) % 60).padStart(2, '0');
    onChange(`${hh}:${mm}`);
  };

  const focusBandBorder = accentTone === 'accent' ? 'border-accent/45' : 'border-sleep/45';
  const focusStripeColor = accentTone === 'accent' ? 'bg-accent' : 'bg-sleep';
  const colonColor = accentTone === 'accent' ? 'text-accent-bright' : 'text-sleep-bright';

  return (
    <div className="mx-auto max-w-[260px]">
      <div className="mb-1 grid grid-cols-[1fr_16px_1fr] text-center text-[10px] font-semibold tracking-[0.12em] text-ink-subtle uppercase">
        <span>Часы</span>
        <span aria-hidden="true" />
        <span>Минуты</span>
      </div>

      <div className="relative overflow-hidden">
        {/* Центральная фокусная полоса активного значения (чистая поверхность, 0 blur) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-1/2 h-[40px] -translate-y-1/2 overflow-hidden rounded-[14px] border bg-surface ${focusBandBorder}`}
        >
          <span
            className={`absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full ${focusStripeColor}`}
          />
          <span
            className={`absolute top-2 right-0 bottom-2 w-[3px] rounded-l-full ${focusStripeColor}`}
          />
        </div>

        <div className="relative z-10 grid grid-cols-[1fr_auto_1fr] items-center">
          <WheelColumn
            items={HOURS}
            selected={rawH}
            ariaLabel="Часы"
            vibrationEnabled={vibrationEnabled}
            onSelect={(h) => emitTime(h, snappedM)}
          />
          <span className={`metric-display px-1.5 text-[24px] font-bold ${colonColor}`}>:</span>
          <WheelColumn
            items={MINUTES}
            selected={snappedM}
            ariaLabel="Минуты"
            vibrationEnabled={vibrationEnabled}
            onSelect={(m) => emitTime(rawH, m)}
          />
        </div>

        {/* Плавное затухание верхней и нижней кромок барабана (чистый градиент, 0 blur) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-11"
          style={{
            background: 'linear-gradient(to bottom, var(--bg-canvas) 16%, transparent 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-11"
          style={{
            background: 'linear-gradient(to top, var(--bg-canvas) 16%, transparent 100%)',
          }}
        />
      </div>
    </div>
  );
}
