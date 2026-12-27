import { useCallback, useEffect, useRef } from 'react';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const ROW_H = 40;
/** Задержка фолбэка после последнего scroll-события для браузеров/WebView без scrollend */
const SETTLE_FALLBACK_MS = 120;
/** Максимальное время ожидания плавного scrollTo при тапе по соседнему числу */
const TAP_SCROLL_GUARD_MS = 340;

function safeHapticTick(enabled: boolean) {
  if (!enabled || typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(5);
  } catch {
    // ignore
  }
}

function getCenteredIndex(scrollTop: number, count: number): number {
  if (count <= 1) return 0;
  return Math.max(0, Math.min(count - 1, Math.round(scrollTop / ROW_H)));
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
  const itemsRef = useRef(items);
  const selectedRef = useRef(selected);
  const onSelectRef = useRef(onSelect);
  const vibrationRef = useRef(vibrationEnabled);

  itemsRef.current = items;
  selectedRef.current = selected;
  onSelectRef.current = onSelect;
  vibrationRef.current = vibrationEnabled;

  const rafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const tapGuardTimerRef = useRef<number | null>(null);
  const lastCommittedRef = useRef<number>(selected);
  const mountedRef = useRef(false);
  const isPointerDownRef = useRef(false);
  /** Точный scrollTop последней мгновенной синхронизации из пропса (чтобы не глушить реальный скролл) */
  const expectedInstantTopRef = useRef<number | null>(null);
  /** Целевой scrollTop плавного scrollTo по тапу, чтобы промежуточные кадры не перебивали выбор */
  const smoothTargetTopRef = useRef<number | null>(null);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    if (!mountedRef.current || selected !== lastCommittedRef.current) {
      const idx = Math.max(0, items.indexOf(selected));
      const targetTop = idx * ROW_H;
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      if (tapGuardTimerRef.current !== null) {
        window.clearTimeout(tapGuardTimerRef.current);
        tapGuardTimerRef.current = null;
      }
      smoothTargetTopRef.current = null;
      lastCommittedRef.current = selected;
      mountedRef.current = true;
      if (Math.abs(el.scrollTop - targetTop) > 0.5) {
        expectedInstantTopRef.current = targetTop;
        el.scrollTop = targetTop;
      } else {
        expectedInstantTopRef.current = null;
      }
    }
  }, [items, selected]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const clearSettleTimer = () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };

    const clearSmoothGuard = () => {
      smoothTargetTopRef.current = null;
      if (tapGuardTimerRef.current !== null) {
        window.clearTimeout(tapGuardTimerRef.current);
        tapGuardTimerRef.current = null;
      }
    };

    const commitValue = (nextVal: number): boolean => {
      if (nextVal !== lastCommittedRef.current) {
        lastCommittedRef.current = nextVal;
        safeHapticTick(vibrationRef.current);
        onSelectRef.current(nextVal);
        return true;
      }
      return false;
    };

    const commitFromScrollTop = (): { idx: number; emitted: boolean } => {
      const list = itemsRef.current;
      const idx = getCenteredIndex(el.scrollTop, list.length);
      const nextVal = list[idx];
      const emitted = nextVal !== undefined ? commitValue(nextVal) : false;
      return { idx, emitted };
    };

    const finalizeSnap = () => {
      clearSettleTimer();
      if (isPointerDownRef.current) return;

      // Если завершился плавный переход по тапу — снимаем защиту и фиксируем цель
      if (smoothTargetTopRef.current !== null) {
        const target = smoothTargetTopRef.current;
        clearSmoothGuard();
        if (Math.abs(el.scrollTop - target) <= 2) return;
      }

      const list = itemsRef.current;
      const { idx, emitted } = commitFromScrollTop();
      const settledVal = list[idx];

      // Если значение уже отправлялось ранее, но родитель заклэмпил его (диапазон 30 мин – 16 ч) — мягко возвращаем колесо к допустимому
      const clampedVal = selectedRef.current;
      if (!emitted && settledVal !== undefined && clampedVal !== settledVal) {
        const clampedIdx = list.indexOf(clampedVal);
        if (clampedIdx >= 0) {
          lastCommittedRef.current = clampedVal;
          const targetTop = clampedIdx * ROW_H;
          if (Math.abs(el.scrollTop - targetTop) > 1) {
            smoothTargetTopRef.current = targetTop;
            el.scrollTo({ top: targetTop, behavior: 'smooth' });
            tapGuardTimerRef.current = window.setTimeout(clearSmoothGuard, TAP_SCROLL_GUARD_MS);
          }
        }
        return;
      }

      // Если после инерции/колеса мыши позиция не дошла ровно до центра строки — дотягиваем без рывка
      const exactTop = idx * ROW_H;
      if (Math.abs(el.scrollTop - exactTop) > 1) {
        smoothTargetTopRef.current = exactTop;
        el.scrollTo({ top: exactTop, behavior: 'smooth' });
        tapGuardTimerRef.current = window.setTimeout(clearSmoothGuard, TAP_SCROLL_GUARD_MS);
      }
    };

    const scheduleSettleFallback = () => {
      clearSettleTimer();
      settleTimerRef.current = window.setTimeout(finalizeSnap, SETTLE_FALLBACK_MS);
    };

    const onScroll = () => {
      // Игнорируем только одиночное эхо от мгновенного el.scrollTop = targetTop
      if (expectedInstantTopRef.current !== null) {
        const expected = expectedInstantTopRef.current;
        expectedInstantTopRef.current = null;
        if (Math.abs(el.scrollTop - expected) <= 1) return;
      }

      // Во время плавного scrollTo по тапу не перезаписываем выбор промежуточными строками
      if (smoothTargetTopRef.current !== null) {
        if (Math.abs(el.scrollTop - smoothTargetTopRef.current) <= 1) {
          clearSmoothGuard();
        }
        scheduleSettleFallback();
        return;
      }

      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          commitFromScrollTop();
        });
      }
      scheduleSettleFallback();
    };

    const onScrollEnd = () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      finalizeSnap();
    };

    const onSnapChange = (ev: Event) => {
      if (smoothTargetTopRef.current !== null) return;
      const snapTarget = (ev as Event & { snapTargetBlock?: Element | null }).snapTargetBlock;
      if (snapTarget instanceof HTMLElement && snapTarget.dataset.wheelValue !== undefined) {
        const parsed = Number.parseInt(snapTarget.dataset.wheelValue, 10);
        if (Number.isFinite(parsed)) {
          commitValue(parsed);
          return;
        }
      }
      commitFromScrollTop();
    };

    const onUserInteractStart = () => {
      isPointerDownRef.current = true;
      expectedInstantTopRef.current = null;
      clearSmoothGuard();
      clearSettleTimer();
    };

    const onUserInteractEnd = () => {
      if (!isPointerDownRef.current) return;
      isPointerDownRef.current = false;
      scheduleSettleFallback();
    };

    const onWheel = () => {
      expectedInstantTopRef.current = null;
      clearSmoothGuard();
    };

    // Всегда слушаем scroll + scrollend (если есть) + scrollsnapchange (как доп. подтверждение)
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('scrollend', onScrollEnd, { passive: true });
    el.addEventListener('scrollsnapchange', onSnapChange);
    el.addEventListener('pointerdown', onUserInteractStart, { passive: true });
    el.addEventListener('touchstart', onUserInteractStart, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('pointerup', onUserInteractEnd, { passive: true });
    window.addEventListener('pointercancel', onUserInteractEnd, { passive: true });
    window.addEventListener('touchend', onUserInteractEnd, { passive: true });

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      clearSettleTimer();
      clearSmoothGuard();
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('scrollend', onScrollEnd);
      el.removeEventListener('scrollsnapchange', onSnapChange);
      el.removeEventListener('pointerdown', onUserInteractStart);
      el.removeEventListener('touchstart', onUserInteractStart);
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointerup', onUserInteractEnd);
      window.removeEventListener('pointercancel', onUserInteractEnd);
      window.removeEventListener('touchend', onUserInteractEnd);
    };
  }, []);

  const handleRowTap = (val: number) => {
    const el = scrollerRef.current;
    const idx = items.indexOf(val);
    if (el && idx >= 0) {
      const targetTop = idx * ROW_H;
      expectedInstantTopRef.current = null;
      smoothTargetTopRef.current = targetTop;
      if (tapGuardTimerRef.current !== null) {
        window.clearTimeout(tapGuardTimerRef.current);
      }
      el.scrollTo({ top: targetTop, behavior: 'smooth' });
      tapGuardTimerRef.current = window.setTimeout(() => {
        smoothTargetTopRef.current = null;
        tapGuardTimerRef.current = null;
      }, TAP_SCROLL_GUARD_MS);
    }
    lastCommittedRef.current = val;
    safeHapticTick(vibrationEnabled);
    onSelectRef.current(val);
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
            data-active={active ? 'true' : 'false'}
            aria-pressed={active}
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
 * — автовыбор значения в центральной зоне фокуса при прокрутке (scroll-snap + scroll/rAF + scrollend + debounce-фолбэк);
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

  const hourRef = useRef(rawH);
  const minuteRef = useRef(snappedM);
  const onChangeRef = useRef(onChange);
  hourRef.current = rawH;
  minuteRef.current = snappedM;
  onChangeRef.current = onChange;

  const handleSelectHour = useCallback((nextH: number) => {
    hourRef.current = nextH;
    const hh = String(((nextH % 24) + 24) % 24).padStart(2, '0');
    const mm = String(((minuteRef.current % 60) + 60) % 60).padStart(2, '0');
    onChangeRef.current(`${hh}:${mm}`);
  }, []);

  const handleSelectMinute = useCallback((nextM: number) => {
    minuteRef.current = nextM;
    const hh = String(((hourRef.current % 24) + 24) % 24).padStart(2, '0');
    const mm = String(((nextM % 60) + 60) % 60).padStart(2, '0');
    onChangeRef.current(`${hh}:${mm}`);
  }, []);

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
            onSelect={handleSelectHour}
          />
          <span className={`metric-display px-1.5 text-[24px] font-bold ${colonColor}`}>:</span>
          <WheelColumn
            items={MINUTES}
            selected={snappedM}
            ariaLabel="Минуты"
            vibrationEnabled={vibrationEnabled}
            onSelect={handleSelectMinute}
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
