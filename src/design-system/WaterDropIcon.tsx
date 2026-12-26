import { type SVGProps, useId } from 'react';

const DROP_PATH =
  'M12 2.15C12 2.15 5.25 9.8 5.25 14.85C5.25 18.68 8.27 21.75 12 21.75C15.73 21.75 18.75 18.68 18.75 14.85C18.75 9.8 12 2.15 12 2.15Z';

/**
 * Фирменная капля воды «Формы»:
 * — классический выразительный силуэт с мягкой нижней тенью и аккуратным бликом;
 * — полностью векторная (без размытия), подхватывает OKLCH-цвет `currentColor` (`text-water`) во всех 8 темах.
 */
export function WaterDropIcon({ className = 'h-4 w-4', ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <path d={DROP_PATH} fill="currentColor" />
      <path
        d="M16.95 12.1C17.45 13.05 17.75 14.05 17.75 15.05C17.75 18.35 15.18 20.9 12 20.9C10.55 20.9 9.24 20.38 8.24 19.52C9.36 20.88 10.62 21.75 12 21.75C15.73 21.75 18.75 18.68 18.75 14.85C18.75 13.85 18.08 12.88 16.95 12.1Z"
        fill="rgba(0, 0, 0, 0.16)"
      />
      <path
        d="M8.65 13.75C8.45 15.65 9.25 17.45 10.85 18.35"
        stroke="rgba(255, 255, 255, 0.68)"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="9.45" cy="11.35" r="0.85" fill="rgba(255, 255, 255, 0.52)" />
    </svg>
  );
}

interface WaterFillVesselProps {
  /** Заполненность от 0 до 1 */
  progress: number;
  className?: string;
}

/**
 * Наполняющаяся жидкостью фигурная капля-сосуд (120 Гц, 0 blur):
 * — уровень воды плавно поднимается/опускается строго через GPU `transform: translateY(...)` внутри SVG clipPath;
 * — использует OKLCH-переменные `--water`, `--water-bright`, `--water-soft` во всех 8 темах.
 */
export function WaterFillVessel({ progress, className = 'h-12 w-12' }: WaterFillVesselProps) {
  const clipId = useId();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  // Силуэт капли занимает y = 2.15..21.75 (высота 19.6); при 0% сдвигаем жидкость ниже дна, при 100% — до вершины
  const offsetY = clamped === 0 ? 20.8 : clamped === 1 ? -0.8 : (1 - clamped) * 19.4;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      data-water-fill-pct={Math.round(clamped * 100)}
      className={className}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={DROP_PATH} />
        </clipPath>
      </defs>

      {/* Пустая оболочка сосуда */}
      <path d={DROP_PATH} fill="var(--water-soft)" />

      {/* Наполняющаяся жидкость (строго GPU transform: translateY) */}
      <g clipPath={`url(#${clipId})`}>
        <g
          data-water-liquid="true"
          style={{
            transform: `translateY(${offsetY.toFixed(2)}px)`,
            transition: 'transform 380ms var(--ease-out)',
          }}
        >
          {/* Мягкая верхняя кромка жидкости (лёгкий мениск) */}
          <path
            d="M3 2.5 Q 7.5 1.35, 12 2.5 T 21 2.5 L 21 25 L 3 25 Z"
            fill="var(--water-bright)"
            fillOpacity="0.6"
          />
          {/* Основное тело воды */}
          <path d="M3 3.2 Q 7.5 4.15, 12 3.2 T 21 3.2 L 21 25 L 3 25 Z" fill="var(--water)" />
        </g>

        {/* Деликатный объём и внутренний блик поверх жидкости */}
        {clamped > 0.08 && (
          <path
            d="M16.95 12.1C17.45 13.05 17.75 14.05 17.75 15.05C17.75 18.35 15.18 20.9 12 20.9C10.55 20.9 9.24 20.38 8.24 19.52C9.36 20.88 10.62 21.75 12 21.75C15.73 21.75 18.75 18.68 18.75 14.85C18.75 13.85 18.08 12.88 16.95 12.1Z"
            fill="rgba(0, 0, 0, 0.14)"
          />
        )}
        <path
          d="M8.65 13.75C8.45 15.65 9.25 17.45 10.85 18.35"
          stroke={clamped > 0.25 ? 'rgba(255, 255, 255, 0.68)' : 'var(--water)'}
          strokeOpacity={clamped > 0.25 ? 1 : 0.45}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </g>

      {/* Чёткий контур сосуда, читаемый при 0% и 100% во всех темах */}
      <path
        d={DROP_PATH}
        stroke="var(--water)"
        strokeOpacity={clamped >= 1 ? 0.9 : 0.58}
        strokeWidth="1.15"
      />
    </svg>
  );
}
