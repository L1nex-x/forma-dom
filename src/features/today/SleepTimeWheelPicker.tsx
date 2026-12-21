import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  normalizeTimeHHMM,
  setSleepBoundaryTime,
  snapTo5Minutes,
  timeToMinutes,
} from '../../utils/sleep';

interface SleepTimeWheelPickerProps {
  label: string;
  value: string;
  edge?: 'bed' | 'wake';
  otherTime?: string;
  vibrationEnabled?: boolean;
  onConfirm: (hhmm: string) => void;
  onCancel: () => void;
}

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

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    if (!mountedRef.current || selected !== lastReportedRef.current) {
      const idx = Math.max(0, items.indexOf(selected));
      el.scrollTop = idx * ROW_H;
      lastReportedRef.current = selected;
      mountedRef.current = true;
    }
  }, [items, selected]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const commitFromScrollTop = () => {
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
      className="no-scrollbar m-0 h-[200px] min-w-0 overflow-y-auto border-0 px-0 py-[80px]"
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
                ? 'text-[22px] font-bold text-ink opacity-100'
                : 'text-[17px] text-ink-subtle opacity-55'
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

/**
 * Собственный плавный барабан выбора времени (часы 00–23, минуты 00–55 с шагом 5):
 * без системного <input type="time">, на scroll-snap + scrollsnapchange с fallback.
 */
export function SleepTimeWheelPicker({
  label,
  value,
  edge,
  otherTime,
  vibrationEnabled = true,
  onConfirm,
  onCancel,
}: SleepTimeWheelPickerProps) {
  const initialSnapped = snapTo5Minutes(timeToMinutes(normalizeTimeHHMM(value, '23:00')));
  const [hour, setHour] = useState(Math.floor(initialSnapped / 60));
  const [minute, setMinute] = useState(initialSnapped % 60);

  const formatted = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const preview =
    edge && otherTime
      ? setSleepBoundaryTime(
          edge === 'bed' ? formatted : otherTime,
          edge === 'wake' ? formatted : otherTime,
          edge,
          formatted,
        )
      : null;
  const effectiveTime = preview ? (edge === 'bed' ? preview.bedTime : preview.wakeTime) : formatted;
  const wasClamped = Boolean(preview?.wasClamped);

  return (
    <div className="surface-card animate-reveal space-y-3 rounded-[22px] p-4">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-semibold text-ink">{label}</p>
          <span className="metric-inline text-sm font-bold text-accent-bright">
            {effectiveTime}
          </span>
        </div>
        {wasClamped && (
          <p className="text-[11px] leading-snug text-ink-muted">
            Лимит сна 30 мин – 16 ч · скорректируется до {effectiveTime}
          </p>
        )}
      </div>

      <div className="relative mx-auto max-w-[210px]">
        {/* Центральная линза выбранного ряда */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 h-[40px] -translate-y-1/2 rounded-xl border-y border-line-strong bg-surface-raised/65"
        />

        <div className="relative z-10 grid grid-cols-[1fr_auto_1fr] items-center">
          <WheelColumn
            items={HOURS}
            selected={hour}
            ariaLabel="Часы"
            vibrationEnabled={vibrationEnabled}
            onSelect={setHour}
          />
          <span className="metric-display text-lg font-bold text-ink-muted">:</span>
          <WheelColumn
            items={MINUTES}
            selected={minute}
            ariaLabel="Минуты"
            vibrationEnabled={vibrationEnabled}
            onSelect={setMinute}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="btn-secondary min-h-10 rounded-xl text-xs font-semibold"
        >
          Отмена
        </button>
        <button
          type="button"
          onClick={() => onConfirm(effectiveTime)}
          className="btn-contrast flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold"
        >
          <Check className="h-3.5 w-3.5 stroke-[2.6]" />
          Готово · {effectiveTime}
        </button>
      </div>
    </div>
  );
}
