import { memo, useEffect, useRef, useState } from 'react';

export interface ActivityRingLayer {
  id: string;
  progress: number;
  color: string;
  trackOpacity?: number;
}

interface ActivityRingsProps {
  rings: ActivityRingLayer[];
  size?: number;
  strokeWidth?: number;
  gap?: number;
  ariaLabel?: string;
  center?: React.ReactNode;
}

/**
 * Многослойные концентрические кольца дня v4.0 (Apple Fitness+ / Oura):
 * — все кольца (внешнее, среднее и внутреннее) всегда смонтированы и каскадно
 *   дотягиваются от 0 при появлении экрана (0ms / 90ms / 180ms);
 * — при любом изменении прогресса плавно анимируются через stroke-dashoffset;
 * — кольцо, которое только что выросло, даёт мягкий световой дуговой импульс (120 Гц GPU).
 */
export const ActivityRings = memo(function ActivityRings({
  rings,
  size = 108,
  strokeWidth = 6,
  gap = 3.5,
  ariaLabel = 'Кольца прогресса дня',
  center,
}: ActivityRingsProps) {
  const half = size / 2;
  const [revealed, setRevealed] = useState(false);
  const [pulseMap, setPulseMap] = useState<Record<string, number>>({});
  const prevValuesRef = useRef<Record<string, number>>({});
  const initializedRef = useRef(false);

  // Каскадный старт всех 3 колец от 0 до реального значения при появлении экрана
  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setRevealed(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, []);

  // Мягкий импульс на конкретном кольце при росте его значения
  useEffect(() => {
    if (!initializedRef.current) {
      const initial: Record<string, number> = {};
      for (const r of rings) initial[r.id] = r.progress;
      prevValuesRef.current = initial;
      initializedRef.current = true;
      return;
    }

    const grown: string[] = [];
    for (const r of rings) {
      const prev = prevValuesRef.current[r.id] ?? 0;
      if (r.progress > prev + 0.005) {
        grown.push(r.id);
      }
      prevValuesRef.current[r.id] = r.progress;
    }

    if (grown.length > 0) {
      setPulseMap((prev) => {
        const next = { ...prev };
        for (const id of grown) {
          next[id] = (next[id] ?? 0) + 1;
        }
        return next;
      });
    }
  }, [rings]);

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        role="img"
        aria-label={ariaLabel}
      >
        {rings.map((ring, idx) => {
          const clamped = Math.max(0, Math.min(1, ring.progress));
          const radius = half - strokeWidth / 2 - idx * (strokeWidth + gap);
          if (radius <= 2) return null;
          const circumference = 2 * Math.PI * radius;
          const visibleProgress = revealed && clamped > 0 ? Math.max(0.035, clamped) : 0;
          const dashOffset = circumference * (1 - visibleProgress);
          const pulseKey = pulseMap[ring.id] ?? 0;
          const cascadeDelay = revealed && pulseKey === 0 ? `${idx * 90}ms` : '0ms';

          return (
            <g key={ring.id}>
              {/* Трек кольца */}
              <circle
                cx={half}
                cy={half}
                r={radius}
                fill="none"
                stroke={ring.color}
                strokeOpacity={ring.trackOpacity ?? 0.16}
                strokeWidth={strokeWidth}
              />

              {/* Активная полоса — всегда в DOM, поэтому переход 0 → X плавный для КАЖДОГО кольца */}
              <circle
                cx={half}
                cy={half}
                r={radius}
                fill="none"
                stroke={ring.color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="ring-stroke-spring"
                style={{
                  opacity: visibleProgress > 0 ? 1 : 0,
                  transitionDelay: cascadeDelay,
                }}
              />

              {/* Деликатный световой импульс на выросшем кольце */}
              {pulseKey > 0 && visibleProgress > 0 && (
                <circle
                  key={`${ring.id}-pulse-${pulseKey}`}
                  cx={half}
                  cy={half}
                  r={radius}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={Math.max(2, strokeWidth - 3)}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="animate-ring-flash pointer-events-none"
                />
              )}
            </g>
          );
        })}
      </svg>
      {center && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-3 text-center">
          {center}
        </div>
      )}
    </div>
  );
});
