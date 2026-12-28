import { memo, type Ref, useCallback, useEffect, useImperativeHandle, useRef } from 'react';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const ROW_H = 40;
/**
 * Страховочный idle-фолбэк после последнего scroll:
 * — при наличии нативного scrollend он срабатывает мгновенно на остановке, а 160 мс страхует программный scrollTop;
 * — в старых WebView без scrollend коммитит через 110 мс тишины.
 */
const SETTLE_IDLE_WITH_SCROLLEND_MS = 160;
const SETTLE_IDLE_NO_SCROLLEND_MS = 110;
/** Максимальное время защиты плавного scrollTo по тапу */
const TAP_SCROLL_GUARD_MS = 340;
/** Минимальный интервал между хаптик-тиками в Android WebView */
const HAPTIC_THROTTLE_MS = 48;
/** Порог скорости (px/мс), выше которого пропускаем промежуточные вибрации при быстром флинге */
const HAPTIC_MAX_VELOCITY_PX_MS = 2.2;

const ROW_ACTIVE_CLASSES = ['text-[26px]', 'font-bold', 'text-ink', 'opacity-100'] as const;
const ROW_INACTIVE_CLASSES = [
  'text-[17px]',
  'font-medium',
  'text-ink-muted',
  'opacity-40',
] as const;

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

function applyRowVisualState(btn: HTMLButtonElement | null | undefined, active: boolean) {
  if (!btn) return;
  btn.dataset.active = active ? 'true' : 'false';
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  if (active) {
    btn.classList.remove(...ROW_INACTIVE_CLASSES);
    btn.classList.add(...ROW_ACTIVE_CLASSES);
  } else {
    btn.classList.remove(...ROW_ACTIVE_CLASSES);
    btn.classList.add(...ROW_INACTIVE_CLASSES);
  }
}

interface WheelColumnHandle {
  /** Мгновенно считывает и возвращает текущее центральное значение, завершая активный скролл */
  readAndStop: () => number;
}

interface WheelColumnProps {
  ref?: Ref<WheelColumnHandle>;
  items: number[];
  selected: number;
  ariaLabel: string;
  vibrationEnabled: boolean;
  onSelect: (val: number) => void;
}

const WheelColumn = memo(function WheelColumn({
  ref,
  items,
  selected,
  ariaLabel,
  vibrationEnabled,
  onSelect,
}: WheelColumnProps) {
  const scrollerRef = useRef<HTMLFieldSetElement | null>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const itemsRef = useRef(items);
  const selectedRef = useRef(selected);
  const onSelectRef = useRef(onSelect);
  const vibrationRef = useRef(vibrationEnabled);

  itemsRef.current = items;
  selectedRef.current = selected;
  onSelectRef.current = onSelect;
  vibrationRef.current = vibrationEnabled;

  // Zero-render визуальная подсветка: обновляет ровно 2 DOM-узла (предыдущий и новый) без React re-render во время флинга
  const visualIdxRef = useRef<number>(Math.max(0, items.indexOf(selected)));

  const rafRef = useRef<number | null>(null);
  const clampCheckTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const tapGuardTimerRef = useRef<number | null>(null);
  const lastCommittedRef = useRef<number>(selected);
  const mountedRef = useRef(false);
  const isPointerDownRef = useRef(false);
  /** Идёт активная прокрутка/инерция — в этом состоянии useEffect НИКОГДА не трогает scrollTop */
  const isScrollingRef = useRef(false);
  /** Точный scrollTop последней мгновенной синхронизации из пропса */
  const expectedInstantTopRef = useRef<number | null>(null);
  /** Целевой scrollTop плавного scrollTo по тапу */
  const smoothTargetTopRef = useRef<number | null>(null);
  /** Троттлинг и скорость для хаптика */
  const lastHapticAtRef = useRef(0);
  const lastScrollSampleRef = useRef<{ t: number; y: number } | null>(null);

  const paintVisualIndex = useCallback((nextIdx: number) => {
    const prevIdx = visualIdxRef.current;
    if (prevIdx === nextIdx) return;
    applyRowVisualState(buttonRefs.current[prevIdx], false);
    applyRowVisualState(buttonRefs.current[nextIdx], true);
    visualIdxRef.current = nextIdx;
  }, []);

  const triggerThrottledHaptic = useCallback((velocityPxMs: number, forceFinal = false) => {
    if (!vibrationRef.current) return;
    if (!forceFinal && velocityPxMs >= HAPTIC_MAX_VELOCITY_PX_MS) return;
    const now = performance.now();
    if (now - lastHapticAtRef.current < HAPTIC_THROTTLE_MS) return;
    lastHapticAtRef.current = now;
    safeHapticTick(true);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      readAndStop: () => {
        const el = scrollerRef.current;
        if (settleTimerRef.current !== null) {
          window.clearTimeout(settleTimerRef.current);
          settleTimerRef.current = null;
        }
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        if (clampCheckTimerRef.current !== null) {
          window.clearTimeout(clampCheckTimerRef.current);
          clampCheckTimerRef.current = null;
        }
        isScrollingRef.current = false;
        isPointerDownRef.current = false;
        smoothTargetTopRef.current = null;
        if (!el) return selectedRef.current;
        const list = itemsRef.current;
        const idx = getCenteredIndex(el.scrollTop, list.length);
        const val = list[idx] ?? selectedRef.current;
        paintVisualIndex(idx);
        lastCommittedRef.current = val;
        return val;
      },
    }),
    [paintVisualIndex],
  );

  // Синхронизация scrollTop только при первом маунте или реальном внешнем изменении selected
  // (открытие модалки, степперы, пресеты, смена Лёг ↔ Встал), никогда во время живого флинга
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    if (isScrollingRef.current && mountedRef.current) return;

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
      paintVisualIndex(idx);
      if (Math.abs(el.scrollTop - targetTop) > 0.5) {
        expectedInstantTopRef.current = targetTop;
        el.scrollTop = targetTop;
      } else {
        expectedInstantTopRef.current = null;
      }
    }
  }, [items, selected, paintVisualIndex]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const settleMs =
      'onscrollend' in window ? SETTLE_IDLE_WITH_SCROLLEND_MS : SETTLE_IDLE_NO_SCROLLEND_MS;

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

    const updateVisualFromScrollTop = () => {
      const list = itemsRef.current;
      const top = el.scrollTop;
      const now = performance.now();
      let velocity = 0;
      if (lastScrollSampleRef.current) {
        const dt = Math.max(1, now - lastScrollSampleRef.current.t);
        velocity = Math.abs(top - lastScrollSampleRef.current.y) / dt;
      }
      lastScrollSampleRef.current = { t: now, y: top };

      const idx = getCenteredIndex(top, list.length);
      if (idx !== visualIdxRef.current) {
        paintVisualIndex(idx);
        triggerThrottledHaptic(velocity);
      }
    };

    const commitSettledValue = () => {
      clearSettleTimer();
      if (isPointerDownRef.current) return;

      isScrollingRef.current = false;
      lastScrollSampleRef.current = null;

      // Если завершился плавный переход по тапу — просто снимаем защиту
      if (smoothTargetTopRef.current !== null) {
        const target = smoothTargetTopRef.current;
        clearSmoothGuard();
        if (Math.abs(el.scrollTop - target) <= 2) return;
      }

      const list = itemsRef.current;
      const idx = getCenteredIndex(el.scrollTop, list.length);
      const settledVal = list[idx];
      if (settledVal === undefined) return;

      paintVisualIndex(idx);

      if (settledVal !== lastCommittedRef.current) {
        lastCommittedRef.current = settledVal;
        triggerThrottledHaptic(0, true);
        onSelectRef.current(settledVal);
      }

      // Проверяем после паузы тишины, не ограничил ли родитель значение диапазоном (30 мин – 16 ч).
      // Пауза гарантирует, что при серии быстрых свайпов/щелчков колесо не отпрыгнет назад.
      if (clampCheckTimerRef.current !== null) {
        window.clearTimeout(clampCheckTimerRef.current);
      }
      clampCheckTimerRef.current = window.setTimeout(() => {
        clampCheckTimerRef.current = null;
        if (isScrollingRef.current || isPointerDownRef.current) return;
        const clampedVal = selectedRef.current;
        if (clampedVal !== settledVal) {
          const clampedIdx = itemsRef.current.indexOf(clampedVal);
          lastCommittedRef.current = clampedVal;
          if (clampedIdx >= 0) {
            paintVisualIndex(clampedIdx);
            const targetTop = clampedIdx * ROW_H;
            if (Math.abs(el.scrollTop - targetTop) > 1) {
              smoothTargetTopRef.current = targetTop;
              el.scrollTo({ top: targetTop, behavior: 'smooth' });
              tapGuardTimerRef.current = window.setTimeout(clearSmoothGuard, TAP_SCROLL_GUARD_MS);
            }
          }
        }
      }, SETTLE_IDLE_WITH_SCROLLEND_MS);
    };

    const scheduleSettleIdle = () => {
      clearSettleTimer();
      settleTimerRef.current = window.setTimeout(commitSettledValue, settleMs);
    };

    const onScroll = () => {
      // Игнорируем одиночное эхо от мгновенного el.scrollTop = targetTop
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
        scheduleSettleIdle();
        return;
      }

      if (clampCheckTimerRef.current !== null) {
        window.clearTimeout(clampCheckTimerRef.current);
        clampCheckTimerRef.current = null;
      }
      isScrollingRef.current = true;
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          updateVisualFromScrollTop();
        });
      }
      scheduleSettleIdle();
    };

    const onScrollEnd = () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      commitSettledValue();
    };

    const onSnapChange = (ev: Event) => {
      if (smoothTargetTopRef.current !== null || isPointerDownRef.current) return;
      const snapTarget = (ev as Event & { snapTargetBlock?: Element | null }).snapTargetBlock;
      if (snapTarget instanceof HTMLElement && snapTarget.dataset.wheelValue !== undefined) {
        const parsed = Number.parseInt(snapTarget.dataset.wheelValue, 10);
        const idx = itemsRef.current.indexOf(parsed);
        if (idx >= 0) {
          paintVisualIndex(idx);
        }
      }
      // Не коммитим в родителя посреди флинга — ждём реальной остановки (scrollend / idle)
      scheduleSettleIdle();
    };

    const onUserInteractStart = () => {
      isPointerDownRef.current = true;
      isScrollingRef.current = true;
      expectedInstantTopRef.current = null;
      clearSmoothGuard();
      clearSettleTimer();
      if (clampCheckTimerRef.current !== null) {
        window.clearTimeout(clampCheckTimerRef.current);
        clampCheckTimerRef.current = null;
      }
    };

    const onUserInteractEnd = () => {
      if (!isPointerDownRef.current) return;
      isPointerDownRef.current = false;
      scheduleSettleIdle();
    };

    const onWheel = () => {
      isScrollingRef.current = true;
      expectedInstantTopRef.current = null;
      clearSmoothGuard();
      if (clampCheckTimerRef.current !== null) {
        window.clearTimeout(clampCheckTimerRef.current);
        clampCheckTimerRef.current = null;
      }
    };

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
      if (clampCheckTimerRef.current !== null) {
        window.clearTimeout(clampCheckTimerRef.current);
        clampCheckTimerRef.current = null;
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
  }, [paintVisualIndex, triggerThrottledHaptic]);

  const handleRowTap = (val: number) => {
    const el = scrollerRef.current;
    const idx = items.indexOf(val);
    isScrollingRef.current = false;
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
    if (idx >= 0) paintVisualIndex(idx);
    lastCommittedRef.current = val;
    triggerThrottledHaptic(0, true);
    onSelectRef.current(val);
  };

  return (
    <fieldset
      ref={scrollerRef}
      aria-label={ariaLabel}
      className="no-scrollbar m-0 h-[148px] min-w-0 overflow-y-auto border-0 px-0 py-[54px]"
      style={{
        scrollSnapType: 'y mandatory',
        overscrollBehaviorY: 'contain',
      }}
    >
      {items.map((val, idx) => {
        const active = idx === visualIdxRef.current;
        return (
          <button
            key={val}
            ref={(node) => {
              buttonRefs.current[idx] = node;
            }}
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
            style={{ scrollSnapAlign: 'center', scrollSnapStop: 'normal' }}
          >
            {String(val).padStart(2, '0')}
          </button>
        );
      })}
    </fieldset>
  );
});

export interface SleepTimeWheelPickerHandle {
  /** Принудительно фиксирует текущее центральное время (если нажали «Сохранить» до конца инерции) */
  flush: () => string;
}

interface SleepTimeWheelPickerProps {
  ref?: Ref<SleepTimeWheelPickerHandle>;
  /** Текущее время в формате HH:MM */
  value: string;
  /** Цветовой акцент центральной фокусной полосы (Лёг = sleep, Встал = accent) */
  accentTone?: 'sleep' | 'accent';
  vibrationEnabled?: boolean;
  onChange: (hhmm: string) => void;
}

/**
 * Плавный 120 Гц встроенный барабан выбора времени (часы 00–23, минуты 00–55 с шагом 5):
 * — свободная инерция (scroll-snap-stop: normal, overscroll-behavior-y: contain, passive listeners);
 * — во время быстрого флинга подсвечивает центр локально без ре-рендера родительской модалки;
 * — коммитит значение на остановке (scrollend / scrollsnapchange / 90 мс idle) + flush() при немедленном «Сохранить»;
 * — 0 blur, 0 layout-анимаций, троттлинг хаптика без фризов WebView.
 */
export const SleepTimeWheelPicker = memo(function SleepTimeWheelPicker({
  ref,
  value,
  accentTone = 'sleep',
  vibrationEnabled = true,
  onChange,
}: SleepTimeWheelPickerProps) {
  const [hStr, mStr] = value.split(':');
  const rawH = Math.max(0, Math.min(23, Number.parseInt(hStr ?? '23', 10) || 0));
  const rawM = Math.max(0, Math.min(59, Number.parseInt(mStr ?? '0', 10) || 0));
  const snappedM = Math.min(55, Math.round(rawM / 5) * 5);

  const hourColRef = useRef<WheelColumnHandle | null>(null);
  const minuteColRef = useRef<WheelColumnHandle | null>(null);
  const hourRef = useRef(rawH);
  const minuteRef = useRef(snappedM);
  const onChangeRef = useRef(onChange);
  hourRef.current = rawH;
  minuteRef.current = snappedM;
  onChangeRef.current = onChange;

  useImperativeHandle(
    ref,
    () => ({
      flush: () => {
        const nextH = hourColRef.current ? hourColRef.current.readAndStop() : hourRef.current;
        const nextM = minuteColRef.current ? minuteColRef.current.readAndStop() : minuteRef.current;
        hourRef.current = nextH;
        minuteRef.current = nextM;
        const hh = String(((nextH % 24) + 24) % 24).padStart(2, '0');
        const mm = String(((nextM % 60) + 60) % 60).padStart(2, '0');
        const nextStr = `${hh}:${mm}`;
        if (nextStr !== value) {
          onChangeRef.current(nextStr);
        }
        return nextStr;
      },
    }),
    [value],
  );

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
            ref={hourColRef}
            items={HOURS}
            selected={rawH}
            ariaLabel="Часы"
            vibrationEnabled={vibrationEnabled}
            onSelect={handleSelectHour}
          />
          <span className={`metric-display px-1.5 text-[24px] font-bold ${colonColor}`}>:</span>
          <WheelColumn
            ref={minuteColRef}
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
});
