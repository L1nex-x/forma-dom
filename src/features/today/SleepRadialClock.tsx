import { useEffect, useRef } from 'react';
import {
  clampSleepSpan,
  DEFAULT_SLEEP_TARGET_MINUTES,
  formatSleepDuration,
  MAX_SLEEP_MINUTES,
  MIN_SLEEP_MINUTES,
  minutesToTimeHHMM,
  snapTo5Minutes,
  timeToMinutes,
} from '../../utils/sleep';

interface SleepRadialClockProps {
  bedTime: string;
  wakeTime: string;
  targetMinutes?: number;
  vibrationEnabled?: boolean;
  onChange: (bedTime: string, wakeTime: string) => void;
}

type DragMode = 'bed' | 'wake' | 'span' | null;

const CX = 140;
const CY = 140;
const RADIUS = 104;
const STROKE_W = 28;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

function minutesToAngleRad(minutes: number): number {
  return (minutes / 1440) * Math.PI * 2 - Math.PI / 2;
}

function pointOnCircle(minutes: number, r = RADIUS): { x: number; y: number } {
  const a = minutesToAngleRad(minutes);
  return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) };
}

function describeArc(startMinutes: number, endMinutes: number): string {
  const start = ((startMinutes % 1440) + 1440) % 1440;
  const end = ((endMinutes % 1440) + 1440) % 1440;
  let diff = (((end - start) % 1440) + 1440) % 1440;
  if (diff <= 0) diff = 30;
  const safeEnd = Math.min(diff, 1439);
  const p1 = pointOnCircle(start);
  const p2 = pointOnCircle((start + safeEnd) % 1440);
  const largeArc = safeEnd > 720 ? 1 : 0;
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

function angleMinutesFromOffset(dx: number, dy: number): number {
  let angle = Math.atan2(dy, dx) + Math.PI / 2;
  if (angle < 0) angle += Math.PI * 2;
  return (angle / (Math.PI * 2)) * 1440;
}

function shortestDeltaMinutes(fromMin: number, toMin: number): number {
  let d = toMin - fromMin;
  if (d > 720) d -= 1440;
  if (d < -720) d += 1440;
  return d;
}

function getStatusInfo(
  durationMinutes: number,
  targetMinutes: number,
): {
  text: string;
  color: string;
} {
  const diff = durationMinutes - targetMinutes;
  if (durationMinutes < 360) return { text: 'Недосып', color: 'var(--terracotta)' };
  if (Math.abs(diff) <= 30) return { text: 'Точно в цель', color: 'var(--sage)' };
  if (durationMinutes >= 420 && durationMinutes <= 540) {
    return {
      text: diff > 0 ? `+${diff} мин к цели` : `${diff} мин к цели`,
      color: 'var(--sage)',
    };
  }
  if (durationMinutes < 420) {
    return { text: `${diff} мин к цели`, color: 'var(--accent-bright)' };
  }
  return { text: `+${diff} мин к цели`, color: 'var(--sleep-bright)' };
}

function safeHapticTick(enabled: boolean) {
  if (!enabled || typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(5);
  } catch {
    // Безопасно игнорируем на устройствах без поддержки vibrate
  }
}

/**
 * Собственные 120 Гц радиальные 24-часовые часы сна (Pointer Events + rAF + прямой DOM):
 * — ноль React ре-рендеров во время перетаскивания пальцем;
 * — ручка Луны (отбой), ручка Солнца (подъём) и сдвиг всей дуги целиком;
 * — шаг 5 мин, мягкий переход через полночь, ограничение 30 мин – 16 ч.
 */
export function SleepRadialClock({
  bedTime,
  wakeTime,
  targetMinutes = DEFAULT_SLEEP_TARGET_MINUTES,
  vibrationEnabled = true,
  onChange,
}: SleepRadialClockProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const arcPathRef = useRef<SVGPathElement | null>(null);
  const bedHandleRef = useRef<SVGGElement | null>(null);
  const wakeHandleRef = useRef<SVGGElement | null>(null);
  const durationTextRef = useRef<HTMLDivElement | null>(null);
  const rangeTextRef = useRef<HTMLDivElement | null>(null);
  const statusTextRef = useRef<HTMLDivElement | null>(null);

  const liveRef = useRef({
    bed: timeToMinutes(bedTime),
    wake: timeToMinutes(wakeTime),
  });
  const dragRef = useRef<{
    mode: DragMode;
    pointerId: number | null;
    startPointerMin: number;
    startBed: number;
    startWake: number;
    lastTickKey: string;
    rafId: number | null;
    pendingPoint: { x: number; y: number } | null;
  }>({
    mode: null,
    pointerId: null,
    startPointerMin: 0,
    startBed: 0,
    startWake: 0,
    lastTickKey: '',
    rafId: null,
    pendingPoint: null,
  });

  const applyVisuals = (bedMin: number, wakeMin: number) => {
    const safe = clampSleepSpan(bedMin, wakeMin, 'wake');
    liveRef.current = { bed: safe.bedMinutes, wake: safe.wakeMinutes };

    const bedPt = pointOnCircle(safe.bedMinutes);
    const wakePt = pointOnCircle(safe.wakeMinutes);

    if (arcPathRef.current) {
      arcPathRef.current.setAttribute('d', describeArc(safe.bedMinutes, safe.wakeMinutes));
    }
    if (bedHandleRef.current) {
      bedHandleRef.current.setAttribute(
        'transform',
        `translate(${bedPt.x.toFixed(2)}, ${bedPt.y.toFixed(2)})`,
      );
    }
    if (wakeHandleRef.current) {
      wakeHandleRef.current.setAttribute(
        'transform',
        `translate(${wakePt.x.toFixed(2)}, ${wakePt.y.toFixed(2)})`,
      );
    }

    const bedStr = minutesToTimeHHMM(safe.bedMinutes);
    const wakeStr = minutesToTimeHHMM(safe.wakeMinutes);
    const status = getStatusInfo(safe.durationMinutes, targetMinutes);

    if (durationTextRef.current) {
      durationTextRef.current.textContent = formatSleepDuration(safe.durationMinutes, true);
    }
    if (rangeTextRef.current) {
      rangeTextRef.current.textContent = `${bedStr} – ${wakeStr}`;
    }
    if (statusTextRef.current) {
      statusTextRef.current.textContent = status.text;
      statusTextRef.current.style.color = status.color;
    }
  };

  // Синхронизация при внешнем изменении (барабан, ±15м, «Сейчас»); первый рендер уже точен в JSX
  const didInitRef = useRef(false);
  useEffect(() => {
    if (!didInitRef.current) {
      didInitRef.current = true;
      return;
    }
    if (dragRef.current.mode !== null) return;
    applyVisuals(timeToMinutes(bedTime), timeToMinutes(wakeTime));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bedTime, wakeTime, targetMinutes]);

  // Отменяем запланированный кадр rAF при размонтировании
  useEffect(() => {
    return () => {
      if (dragRef.current.rafId !== null) {
        window.cancelAnimationFrame(dragRef.current.rafId);
        dragRef.current.rafId = null;
      }
    };
  }, []);

  const toLocalCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = ((clientX - rect.left) / rect.width) * 280;
    const y = ((clientY - rect.top) / rect.height) * 280;
    return { x, y, dx: x - CX, dy: y - CY };
  };

  const isInsideArc = (pointerMin: number, bedMin: number, wakeMin: number): boolean => {
    const span = (((wakeMin - bedMin) % 1440) + 1440) % 1440;
    const rel = (((pointerMin - bedMin) % 1440) + 1440) % 1440;
    return rel >= 0 && rel <= span;
  };

  const processDragFrame = () => {
    const d = dragRef.current;
    d.rafId = null;
    if (!d.mode || !d.pendingPoint) return;

    const ptrMinRaw = angleMinutesFromOffset(d.pendingPoint.x - CX, d.pendingPoint.y - CY);
    const snappedPtr = snapTo5Minutes(ptrMinRaw);

    let nextBed = liveRef.current.bed;
    let nextWake = liveRef.current.wake;

    if (d.mode === 'bed') {
      const delta = shortestDeltaMinutes(liveRef.current.bed, snappedPtr);
      if (Math.abs(delta) <= 240) {
        const curDur = (((liveRef.current.wake - liveRef.current.bed) % 1440) + 1440) % 1440;
        const nextDur = Math.max(MIN_SLEEP_MINUTES, Math.min(MAX_SLEEP_MINUTES, curDur - delta));
        nextBed = (((liveRef.current.wake - nextDur) % 1440) + 1440) % 1440;
        nextWake = liveRef.current.wake;
      }
    } else if (d.mode === 'wake') {
      const delta = shortestDeltaMinutes(liveRef.current.wake, snappedPtr);
      if (Math.abs(delta) <= 240) {
        const curDur = (((liveRef.current.wake - liveRef.current.bed) % 1440) + 1440) % 1440;
        const nextDur = Math.max(MIN_SLEEP_MINUTES, Math.min(MAX_SLEEP_MINUTES, curDur + delta));
        nextBed = liveRef.current.bed;
        nextWake = (((liveRef.current.bed + nextDur) % 1440) + 1440) % 1440;
      }
    } else if (d.mode === 'span') {
      const delta = snapTo5Minutes(shortestDeltaMinutes(d.startPointerMin, ptrMinRaw));
      // Предотвращаем разворот на +1435 вместо -5
      const signedDelta = delta > 720 ? delta - 1440 : delta;
      nextBed = (((d.startBed + signedDelta) % 1440) + 1440) % 1440;
      nextWake = (((d.startWake + signedDelta) % 1440) + 1440) % 1440;
    }

    const tickKey = `${nextBed}-${nextWake}`;
    if (tickKey !== d.lastTickKey) {
      d.lastTickKey = tickKey;
      applyVisuals(nextBed, nextWake);
      safeHapticTick(vibrationEnabled);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = toLocalCoords(e.clientX, e.clientY);
    if (!pt) return;

    const curBed = liveRef.current.bed;
    const curWake = liveRef.current.wake;
    const bedPt = pointOnCircle(curBed);
    const wakePt = pointOnCircle(curWake);

    const distBed = Math.hypot(pt.x - bedPt.x, pt.y - bedPt.y);
    const distWake = Math.hypot(pt.x - wakePt.x, pt.y - wakePt.y);
    const distCenter = Math.hypot(pt.dx, pt.dy);
    const ptrMin = angleMinutesFromOffset(pt.dx, pt.dy);

    let mode: DragMode = null;
    if (distBed <= 30 && distBed <= distWake) {
      mode = 'bed';
    } else if (distWake <= 30) {
      mode = 'wake';
    } else if (Math.abs(distCenter - RADIUS) <= 24 && isInsideArc(ptrMin, curBed, curWake)) {
      mode = 'span';
    }

    if (!mode) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      pointerId: e.pointerId,
      startPointerMin: ptrMin,
      startBed: curBed,
      startWake: curWake,
      lastTickKey: `${curBed}-${curWake}`,
      rafId: null,
      pendingPoint: { x: pt.x, y: pt.y },
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d.mode || d.pointerId !== e.pointerId) return;
    const pt = toLocalCoords(e.clientX, e.clientY);
    if (!pt) return;
    d.pendingPoint = { x: pt.x, y: pt.y };
    if (d.rafId === null) {
      d.rafId = window.requestAnimationFrame(processDragFrame);
    }
  };

  const finishDrag = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d.mode || d.pointerId !== e.pointerId) return;
    if (d.rafId !== null) {
      window.cancelAnimationFrame(d.rafId);
      d.rafId = null;
      processDragFrame();
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    d.mode = null;
    d.pointerId = null;
    d.pendingPoint = null;
    onChange(minutesToTimeHHMM(liveRef.current.bed), minutesToTimeHHMM(liveRef.current.wake));
  };

  const initialSafe = clampSleepSpan(timeToMinutes(bedTime), timeToMinutes(wakeTime), 'wake');
  const initialBedPt = pointOnCircle(initialSafe.bedMinutes);
  const initialWakePt = pointOnCircle(initialSafe.wakeMinutes);
  const initialStatus = getStatusInfo(initialSafe.durationMinutes, targetMinutes);

  return (
    <div className="relative mx-auto flex w-full max-w-[280px] select-none items-center justify-center">
      <svg
        ref={svgRef}
        viewBox="0 0 280 280"
        className="h-[264px] w-[264px] touch-none"
        style={{ touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        role="img"
        aria-label={`Циферблат сна: отбой ${bedTime}, подъём ${wakeTime}, длительность ${formatSleepDuration(initialSafe.durationMinutes)}`}
      >
        {/* Фоновое кольцо 24-часового трека */}
        <circle
          cx={CX}
          cy={CY}
          r={RADIUS}
          fill="none"
          stroke="var(--bg-surface-raised)"
          strokeWidth={STROKE_W}
        />
        <circle
          cx={CX}
          cy={CY}
          r={RADIUS + STROKE_W / 2}
          fill="none"
          stroke="var(--border-hairline)"
          strokeWidth="1"
        />
        <circle
          cx={CX}
          cy={CY}
          r={RADIUS - STROKE_W / 2}
          fill="none"
          stroke="var(--border-hairline)"
          strokeWidth="1"
        />

        {/* Риски 24 часов */}
        {HOURS.map((hour) => {
          const isMajor = hour % 3 === 0;
          const pOuter = pointOnCircle(hour * 60, RADIUS - STROKE_W / 2 - 4);
          const pInner = pointOnCircle(hour * 60, RADIUS - STROKE_W / 2 - (isMajor ? 11 : 7));
          return (
            <line
              key={hour}
              x1={pOuter.x}
              y1={pOuter.y}
              x2={pInner.x}
              y2={pInner.y}
              stroke={isMajor ? 'var(--text-subtle)' : 'var(--border-strong)'}
              strokeWidth={isMajor ? 1.5 : 1}
              strokeLinecap="round"
            />
          );
        })}

        {/* Подписи ключевых часов (00, 06, 12, 18) */}
        <text
          x={CX}
          y={CY - 64}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--text-subtle)"
          fontSize="11"
          fontWeight="600"
        >
          00
        </text>
        <text
          x={CX + 66}
          y={CY}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--text-subtle)"
          fontSize="11"
          fontWeight="600"
        >
          06
        </text>
        <text
          x={CX}
          y={CY + 66}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--text-subtle)"
          fontSize="11"
          fontWeight="600"
        >
          12
        </text>
        <text
          x={CX - 66}
          y={CY}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--text-subtle)"
          fontSize="11"
          fontWeight="600"
        >
          18
        </text>

        {/* Активная дуга сна (перетаскивается целиком) */}
        <path
          ref={arcPathRef}
          d={describeArc(initialSafe.bedMinutes, initialSafe.wakeMinutes)}
          fill="none"
          stroke="var(--sleep)"
          strokeWidth={STROKE_W}
          strokeLinecap="round"
          className="cursor-grab active:cursor-grabbing"
        />

        {/* Ручка Луны (отход ко сну) */}
        <g
          ref={bedHandleRef}
          transform={`translate(${initialBedPt.x.toFixed(2)}, ${initialBedPt.y.toFixed(2)})`}
          className="cursor-grab active:cursor-grabbing"
        >
          <circle r="24" fill="transparent" />
          <circle r="13" fill="var(--bg-surface)" stroke="var(--sleep-bright)" strokeWidth="2.5" />
          <path
            d="M 2.5 -4.8 A 5.2 5.2 0 1 0 5.1 2.9 A 4.1 4.1 0 0 1 2.5 -4.8 Z"
            fill="var(--sleep-bright)"
            transform="translate(-1, 0)"
          />
        </g>

        {/* Ручка Солнца (пробуждение) */}
        <g
          ref={wakeHandleRef}
          transform={`translate(${initialWakePt.x.toFixed(2)}, ${initialWakePt.y.toFixed(2)})`}
          className="cursor-grab active:cursor-grabbing"
        >
          <circle r="24" fill="transparent" />
          <circle r="13" fill="var(--bg-surface)" stroke="var(--accent-bright)" strokeWidth="2.5" />
          <circle r="3.4" fill="var(--accent-bright)" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="0"
              y1="-5.2"
              x2="0"
              y2="-6.8"
              stroke="var(--accent-bright)"
              strokeWidth="1.4"
              strokeLinecap="round"
              transform={`rotate(${deg})`}
            />
          ))}
        </g>
      </svg>

      {/* Центральное табло — обновляется напрямую через ref на 120 Гц */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <div
          ref={durationTextRef}
          className="metric-display text-[28px] leading-none font-bold text-ink"
        >
          {formatSleepDuration(initialSafe.durationMinutes, true)}
        </div>
        <div
          ref={rangeTextRef}
          className="mt-1.5 metric-inline text-[11.5px] font-medium text-ink-muted"
        >
          {minutesToTimeHHMM(initialSafe.bedMinutes)} – {minutesToTimeHHMM(initialSafe.wakeMinutes)}
        </div>
        <div
          ref={statusTextRef}
          className="mt-1 text-[11px] font-semibold"
          style={{ color: initialStatus.color }}
        >
          {initialStatus.text}
        </div>
      </div>
    </div>
  );
}
