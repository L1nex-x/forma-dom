import {
  memo,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import {
  buildCyclicWheelItems,
  findNearestVirtualIndex,
  getCenteredVirtualIndex,
  getFlightRecenterScrollTop,
  isOutsideMiddleCopy,
  toMiddleCopyIndex,
  WHEEL_COPIES,
  WHEEL_ITEM_HEIGHT,
  WHEEL_MID_COPY,
  WHEEL_VERTICAL_PADDING,
  WHEEL_VIEWPORT_HEIGHT,
  wrapCyclicIndex,
} from '../../utils/sleepWheelMath';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

/**
 * Страховочный idle-фолбэк после последнего scroll:
 * — при наличии нативного scrollend он срабатывает мгновенно на остановке, а 130 мс страхует программный scrollTop;
 * — в старых WebView без scrollend коммитит и доводит центр через 95 мс тишины.
 */
const SETTLE_IDLE_WITH_SCROLLEND_MS = 130;
const SETTLE_IDLE_NO_SCROLLEND_MS = 95;
/** Максимальное время защиты плавного scrollTo по тапу */
const TAP_SCROLL_GUARD_MS = 340;
/** Минимальный интервал между хаптик-тиками в Android WebView */
const HAPTIC_THROTTLE_MS = 48;
/** Порог скорости (px/мс), выше которого пропускаем промежуточные вибрации при быстром флинге */
const HAPTIC_MAX_VELOCITY_PX_MS = 2.2;

/**
 * Выделение активной цифры делается СТРОГО через color / opacity / transform: scale(...)
 * при одинаковом фиксированном font-size и height: 44px — нулевой сдвиг базовой линии и 120 Гц GPU.
 */
const ROW_ACTIVE_CLASSES = ['font-bold', 'text-ink', 'opacity-100', 'scale-[1.18]'] as const;
const ROW_INACTIVE_CLASSES = [
  'font-medium',
  'text-ink-muted',
  'opacity-40',
  'scale-[0.84]',
] as const;

function safeHapticTick(enabled: boolean) {
  if (!enabled || typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(5);
  } catch {
    // ignore
  }
}

function applyRowVisualState(btn: HTMLButtonElement | null | undefined, active: boolean) {
  if (!btn) return;
  btn.dataset.active = active ? 'true' : 'false';
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  const label = btn.firstElementChild as HTMLElement | null;
  if (active) {
    btn.classList.remove('text-ink-muted');
    btn.classList.add('text-ink');
    if (label) {
      label.classList.remove(...ROW_INACTIVE_CLASSES);
      label.classList.add(...ROW_ACTIVE_CLASSES);
    }
  } else {
    btn.classList.remove('text-ink');
    btn.classList.add('text-ink-muted');
    if (label) {
      label.classList.remove(...ROW_ACTIVE_CLASSES);
      label.classList.add(...ROW_INACTIVE_CLASSES);
    }
  }
}

interface WheelColumnHandle {
  /** Мгновенно считывает и возвращает текущее центральное значение, завершая активный скролл */
  readAndStop: () => number;
}

interface WheelColumnProps {
  ref?: Ref<WheelColumnHandle>;
  items: readonly number[];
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
  const virtualItems = useMemo(() => buildCyclicWheelItems(items, WHEEL_COPIES), [items]);
  const cycleLen = items.length;
  const totalCount = virtualItems.length;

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
  const initialLogicalIdx = Math.max(0, items.indexOf(selected));
  const visualIdxRef = useRef<number>(toMiddleCopyIndex(initialLogicalIdx, cycleLen));

  const rafRef = useRef<number | null>(null);
  const clampCheckTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const tapGuardTimerRef = useRef<number | null>(null);
  const lastCommittedRef = useRef<number>(selected);
  const mountedRef = useRef(false);
  const isPointerDownRef = useRef(false);
  /** Идёт активная прокрутка/инерция — в этом состоянии useEffect НИКОГДА не трогает scrollTop */
  const isScrollingRef = useRef(false);
  /** Точный scrollTop последней мгновенной перестановки / рецентровки */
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

  /** Тихая перестановка scrollTop ровно на эквивалентный элемент в центральной копии (без визуального скачка) */
  const jumpInstantlyToVirtualIndex = useCallback(
    (el: HTMLFieldSetElement, targetVIdx: number) => {
      const targetTop = targetVIdx * WHEEL_ITEM_HEIGHT;
      paintVisualIndex(targetVIdx);
      if (Math.abs(el.scrollTop - targetTop) > 0.25) {
        expectedInstantTopRef.current = targetTop;
        el.scrollTop = targetTop;
      } else {
        expectedInstantTopRef.current = null;
      }
    },
    [paintVisualIndex],
  );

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
        const vIdx = getCenteredVirtualIndex(el.scrollTop, list.length * WHEEL_COPIES);
        const logicalIdx = wrapCyclicIndex(vIdx, list.length);
        const val = list[logicalIdx] ?? selectedRef.current;
        const midVIdx = toMiddleCopyIndex(logicalIdx, list.length);
        jumpInstantlyToVirtualIndex(el, midVIdx);
        lastCommittedRef.current = val;
        return val;
      },
    }),
    [jumpInstantlyToVirtualIndex],
  );

  // Синхронизация scrollTop только при первом маунте или реальном внешнем изменении selected
  // (открытие модалки, степперы, пресеты, смена Лёг ↔ Встал), никогда во время живого флинга
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    if (isScrollingRef.current && mountedRef.current) return;

    if (!mountedRef.current || selected !== lastCommittedRef.current) {
      const logicalIdx = Math.max(0, items.indexOf(selected));
      const midVIdx = toMiddleCopyIndex(logicalIdx, items.length);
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
      jumpInstantlyToVirtualIndex(el, midVIdx);
    }
  }, [items, selected, jumpInstantlyToVirtualIndex]);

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
      let top = el.scrollTop;

      // Если длинный флинг подошёл к самому краю буфера (копия 0 или 4),
      // незаметно переносим скролл в центральную копию с сохранением субпиксельного смещения
      const recenteredTop = getFlightRecenterScrollTop(top, list.length);
      if (
        recenteredTop !== null &&
        !isPointerDownRef.current &&
        smoothTargetTopRef.current === null
      ) {
        expectedInstantTopRef.current = recenteredTop;
        el.scrollTop = recenteredTop;
        top = recenteredTop;
        lastScrollSampleRef.current = { t: performance.now(), y: top };
      }

      const now = performance.now();
      let velocity = 0;
      if (lastScrollSampleRef.current) {
        const dt = Math.max(1, now - lastScrollSampleRef.current.t);
        velocity = Math.abs(top - lastScrollSampleRef.current.y) / dt;
      }
      lastScrollSampleRef.current = { t: now, y: top };

      const vIdx = getCenteredVirtualIndex(top, list.length * WHEEL_COPIES);
      if (vIdx !== visualIdxRef.current) {
        paintVisualIndex(vIdx);
        triggerThrottledHaptic(velocity);
      }
    };

    const commitSettledValue = () => {
      clearSettleTimer();
      if (isPointerDownRef.current) return;

      isScrollingRef.current = false;
      lastScrollSampleRef.current = null;

      const list = itemsRef.current;
      const listTotal = list.length * WHEEL_COPIES;

      // Если завершился плавный переход по тапу — снимаем защиту и рецентрируем в центральную копию
      if (smoothTargetTopRef.current !== null) {
        const target = smoothTargetTopRef.current;
        clearSmoothGuard();
        if (Math.abs(el.scrollTop - target) <= 3) {
          const targetVIdx = getCenteredVirtualIndex(target, listTotal);
          const logicalIdx = wrapCyclicIndex(targetVIdx, list.length);
          const midVIdx = toMiddleCopyIndex(logicalIdx, list.length);
          jumpInstantlyToVirtualIndex(el, midVIdx);
          return;
        }
      }

      const vIdx = getCenteredVirtualIndex(el.scrollTop, listTotal);
      const logicalIdx = wrapCyclicIndex(vIdx, list.length);
      const settledVal = list[logicalIdx];
      if (settledVal === undefined) return;

      // 1) Тихо возвращаем скролл в центральную копию (если вышли в соседнюю),
      // 2) Гарантированно доводим scrollTop точно на midVIdx * WHEEL_ITEM_HEIGHT (убираем ±2..6px дрейф Android WebView)
      const midVIdx = toMiddleCopyIndex(logicalIdx, list.length);
      const exactMidTop = midVIdx * WHEEL_ITEM_HEIGHT;
      const needsCopyReset = isOutsideMiddleCopy(vIdx, list.length, WHEEL_MID_COPY);
      const driftPx = Math.abs(el.scrollTop - vIdx * WHEEL_ITEM_HEIGHT);

      if (needsCopyReset || driftPx > 0.5) {
        jumpInstantlyToVirtualIndex(el, midVIdx);
      } else {
        paintVisualIndex(midVIdx);
        if (Math.abs(el.scrollTop - exactMidTop) > 0.25) {
          jumpInstantlyToVirtualIndex(el, midVIdx);
        }
      }

      if (settledVal !== lastCommittedRef.current) {
        lastCommittedRef.current = settledVal;
        triggerThrottledHaptic(0, true);
        onSelectRef.current(settledVal);
      }

      // Проверяем после паузы тишины, не ограничил ли родитель значение диапазоном (30 мин – 16 ч).
      if (clampCheckTimerRef.current !== null) {
        window.clearTimeout(clampCheckTimerRef.current);
      }
      clampCheckTimerRef.current = window.setTimeout(() => {
        clampCheckTimerRef.current = null;
        if (isScrollingRef.current || isPointerDownRef.current) return;
        const clampedVal = selectedRef.current;
        if (clampedVal !== settledVal) {
          const clampedLogicalIdx = itemsRef.current.indexOf(clampedVal);
          lastCommittedRef.current = clampedVal;
          if (clampedLogicalIdx >= 0) {
            const nearestVIdx = findNearestVirtualIndex(
              visualIdxRef.current,
              clampedLogicalIdx,
              itemsRef.current.length,
            );
            paintVisualIndex(nearestVIdx);
            const targetTop = nearestVIdx * WHEEL_ITEM_HEIGHT;
            if (Math.abs(el.scrollTop - targetTop) > 1) {
              smoothTargetTopRef.current = targetTop;
              el.scrollTo({ top: targetTop, behavior: 'smooth' });
              tapGuardTimerRef.current = window.setTimeout(() => {
                clearSmoothGuard();
                const midClamp = toMiddleCopyIndex(clampedLogicalIdx, itemsRef.current.length);
                jumpInstantlyToVirtualIndex(el, midClamp);
              }, TAP_SCROLL_GUARD_MS);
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
      // Игнорируем одиночное эхо от мгновенной перестановки / рецентровки el.scrollTop = targetTop
      if (expectedInstantTopRef.current !== null) {
        const expected = expectedInstantTopRef.current;
        expectedInstantTopRef.current = null;
        if (Math.abs(el.scrollTop - expected) <= 1.5) return;
      }

      // Во время плавного scrollTo по тапу не перезаписываем выбор промежуточными строками
      if (smoothTargetTopRef.current !== null) {
        if (Math.abs(el.scrollTop - smoothTargetTopRef.current) <= 1.5) {
          scheduleSettleIdle();
        }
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
      if (snapTarget instanceof HTMLElement && snapTarget.dataset.wheelVidx !== undefined) {
        const vIdx = Number.parseInt(snapTarget.dataset.wheelVidx, 10);
        if (Number.isFinite(vIdx) && vIdx >= 0 && vIdx < totalCount) {
          paintVisualIndex(vIdx);
        }
      }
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
  }, [jumpInstantlyToVirtualIndex, paintVisualIndex, totalCount, triggerThrottledHaptic]);

  const handleRowTap = (vIdx: number, val: number) => {
    const el = scrollerRef.current;
    const logicalIdx = wrapCyclicIndex(vIdx, cycleLen);
    isScrollingRef.current = false;
    if (el) {
      const targetTop = vIdx * WHEEL_ITEM_HEIGHT;
      expectedInstantTopRef.current = null;
      smoothTargetTopRef.current = targetTop;
      if (tapGuardTimerRef.current !== null) {
        window.clearTimeout(tapGuardTimerRef.current);
      }
      el.scrollTo({ top: targetTop, behavior: 'smooth' });
      tapGuardTimerRef.current = window.setTimeout(() => {
        smoothTargetTopRef.current = null;
        tapGuardTimerRef.current = null;
        const midVIdx = toMiddleCopyIndex(logicalIdx, cycleLen);
        jumpInstantlyToVirtualIndex(el, midVIdx);
      }, TAP_SCROLL_GUARD_MS);
    }
    paintVisualIndex(vIdx);
    lastCommittedRef.current = val;
    triggerThrottledHaptic(0, true);
    onSelectRef.current(val);
  };

  return (
    <fieldset
      ref={scrollerRef}
      aria-label={ariaLabel}
      className="no-scrollbar m-0 box-border min-w-0 overflow-y-auto border-0 px-0"
      style={{
        height: `${WHEEL_VIEWPORT_HEIGHT}px`,
        paddingTop: `${WHEEL_VERTICAL_PADDING}px`,
        paddingBottom: `${WHEEL_VERTICAL_PADDING}px`,
        scrollSnapType: 'y mandatory',
        overscrollBehaviorY: 'contain',
      }}
    >
      {virtualItems.map((val, vIdx) => {
        const active = vIdx === visualIdxRef.current;
        const copyIdx = Math.floor(vIdx / cycleLen);
        return (
          <button
            key={`${copyIdx}-${val}`}
            ref={(node) => {
              buttonRefs.current[vIdx] = node;
            }}
            type="button"
            tabIndex={copyIdx === WHEEL_MID_COPY ? 0 : -1}
            data-wheel-value={val}
            data-wheel-vidx={vIdx}
            data-active={active ? 'true' : 'false'}
            aria-pressed={active}
            onClick={() => handleRowTap(vIdx, val)}
            className={`m-0 box-border flex w-full items-center justify-center border-0 p-0 ${
              active ? 'text-ink' : 'text-ink-muted'
            }`}
            style={{
              height: `${WHEEL_ITEM_HEIGHT}px`,
              scrollSnapAlign: 'center',
              scrollSnapStop: 'normal',
            }}
          >
            <span
              className={`inline-flex origin-center items-center justify-center font-display text-[23px] leading-none tabular-nums transition-transform duration-100 ${
                active
                  ? 'scale-[1.18] font-bold text-ink opacity-100'
                  : 'scale-[0.84] font-medium text-ink-muted opacity-40'
              }`}
              style={{
                fontVariantNumeric: 'tabular-nums lining-nums',
                fontFeatureSettings: '"tnum" 1, "lnum" 1',
              }}
            >
              {String(val).padStart(2, '0')}
            </span>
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
 * Бесконечный циклический 120 Гц барабан выбора времени (часы 00↔23, минуты 00↔59):
 * — бесшовное кольцо из 5 копий с незаметной рецентровкой без рывков;
 * — идеальное центрирование цифр в рамке 44px (5 видимых строк = 220px, масштаб через GPU transform: scale);
 * — свободная инерция (scroll-snap-stop: normal, overscroll-behavior-y: contain, passive listeners);
 * — коммитит и точно доводит центр на остановке (scrollend / 95–130 мс idle) + flush() при «Сохранить»;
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

  const hourColRef = useRef<WheelColumnHandle | null>(null);
  const minuteColRef = useRef<WheelColumnHandle | null>(null);
  const hourRef = useRef(rawH);
  const minuteRef = useRef(rawM);
  const onChangeRef = useRef(onChange);
  hourRef.current = rawH;
  minuteRef.current = rawM;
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
    <div className="mx-auto max-w-[264px]">
      <div className="mb-1 grid grid-cols-[1fr_18px_1fr] text-center text-[10px] font-semibold tracking-[0.12em] text-ink-subtle uppercase">
        <span>Часы</span>
        <span aria-hidden="true" />
        <span>Минуты</span>
      </div>

      <div
        className="relative overflow-hidden"
        style={{ height: `${WHEEL_VIEWPORT_HEIGHT}px` }}
        data-wheel-viewport="true"
      >
        {/* Центральная фокусная полоса активного значения (ровно top: 50%, height: 44px, 0 blur) */}
        <div
          aria-hidden="true"
          data-wheel-highlight="true"
          className={`pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden rounded-[14px] border bg-surface ${focusBandBorder}`}
          style={{ height: `${WHEEL_ITEM_HEIGHT}px` }}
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
          <span
            className={`flex items-center justify-center px-1.5 font-display text-[24px] leading-none font-bold ${colonColor}`}
            style={{ height: `${WHEEL_ITEM_HEIGHT}px` }}
          >
            :
          </span>
          <WheelColumn
            ref={minuteColRef}
            items={MINUTES}
            selected={rawM}
            ariaLabel="Минуты"
            vibrationEnabled={vibrationEnabled}
            onSelect={handleSelectMinute}
          />
        </div>

        {/* Плавное затухание верхней и нижней кромок барабана (чистый градиент, 0 blur) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20"
          style={{
            height: `${WHEEL_VERTICAL_PADDING - 12}px`,
            background: 'linear-gradient(to bottom, var(--bg-canvas) 20%, transparent 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20"
          style={{
            height: `${WHEEL_VERTICAL_PADDING - 12}px`,
            background: 'linear-gradient(to top, var(--bg-canvas) 20%, transparent 100%)',
          }}
        />
      </div>
    </div>
  );
});
