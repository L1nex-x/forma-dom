import { memo } from 'react';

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
 * Многослойные концентрические кольца дня (вдохновлено Apple Fitness+ / Oura):
 * плавно анимируются строго через stroke-dashoffset на 120 Гц без blur.
 */
export const ActivityRings = memo(function ActivityRings({
  rings,
  size = 112,
  strokeWidth = 9,
  gap = 4,
  ariaLabel = 'Кольца прогресса дня',
  center,
}: ActivityRingsProps) {
  const half = size / 2;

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
          // Показываем минимальную живую точку-старт (3%), чтобы пустое кольцо выглядело аккуратно
          const visibleProgress = clamped > 0 ? Math.max(0.03, clamped) : 0;
          const dashOffset = circumference * (1 - visibleProgress);

          return (
            <g key={ring.id}>
              <circle
                cx={half}
                cy={half}
                r={radius}
                fill="none"
                stroke={ring.color}
                strokeOpacity={ring.trackOpacity ?? 0.16}
                strokeWidth={strokeWidth}
              />
              {visibleProgress > 0 && (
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
                  className="ring-stroke-smooth"
                />
              )}
            </g>
          );
        })}
      </svg>
      {center && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {center}
        </div>
      )}
    </div>
  );
});
