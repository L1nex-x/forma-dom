import { memo, type ReactNode } from 'react';

interface ProgressRingProps {
  /** Значение от 0 до 1 */
  progress: number;
  size?: number;
  strokeWidth?: number;
  /** CSS-цвет или переменная, например var(--accent) / var(--steel) / var(--sage) */
  color?: string;
  trackColor?: string;
  children?: ReactNode;
  ariaLabel?: string;
}

/** Лёгкое SVG-кольцо прогресса (анимируется только через stroke-dashoffset, 120 Гц) */
export const ProgressRing = memo(function ProgressRing({
  progress,
  size = 64,
  strokeWidth = 6,
  color = 'var(--accent)',
  trackColor = 'var(--bg-surface-raised)',
  children,
  ariaLabel,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);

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
        aria-label={ariaLabel ?? 'Прогресс'}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="ring-stroke-smooth"
        />
      </svg>
      {children ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {children}
        </div>
      ) : null}
    </div>
  );
});
