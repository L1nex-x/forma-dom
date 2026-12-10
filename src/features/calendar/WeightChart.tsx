import { memo } from 'react';
import type { WeightEntry } from '../../types/app';
import { formatShortDate } from '../../utils/dates';

interface WeightChartProps {
  entries: WeightEntry[];
  targetMin?: number;
  targetMax?: number;
}

export const WeightChart = memo(function WeightChart({
  entries,
  targetMin = 62,
  targetMax = 64,
}: WeightChartProps) {
  if (entries.length === 0) return null;

  const width = 320;
  const height = 160;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 26;

  const weights = entries.map((e) => e.kg);
  const rawMin = Math.min(...weights, targetMin - 3.5);
  const rawMax = Math.max(...weights, targetMax + 0.5);
  const minVal = Math.floor(rawMin - 0.5);
  const maxVal = Math.ceil(rawMax + 0.5);
  const range = Math.max(1, maxVal - minVal);

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const toX = (idx: number) => {
    if (entries.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (entries.length - 1)) * plotW;
  };

  const toY = (kg: number) => padTop + (1 - (kg - minVal) / range) * plotH;

  const points = entries.map((e, i) => ({
    x: toX(i),
    y: toY(e.kg),
    entry: e,
  }));

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const goalLowY = toY(targetMin);
  const goalHighY = toY(targetMax);
  const yTicks = [minVal, (minVal + maxVal) / 2, maxVal];

  return (
    <div className="overflow-hidden rounded-2xl bg-canvas p-2.5">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-40 w-full"
        role="img"
        aria-label="График веса"
      >
        {/* Целевой коридор */}
        {goalLowY >= padTop && goalHighY <= height - padBottom && (
          <rect
            x={padLeft}
            y={Math.max(padTop, goalHighY)}
            width={plotW}
            height={Math.max(
              4,
              Math.min(height - padBottom, goalLowY) - Math.max(padTop, goalHighY),
            )}
            rx="4"
            fill="var(--sage)"
            fillOpacity="0.16"
          />
        )}

        {/* Сетка по Y */}
        {yTicks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="var(--border-hairline)"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={y + 3.5}
                textAnchor="end"
                fill="var(--text-subtle)"
                fontSize="9.5"
                fontFamily="monospace"
              >
                {tick.toFixed(0)}
              </text>
            </g>
          );
        })}

        {/* Линия динамики */}
        {points.length > 1 && (
          <polyline
            points={polyline}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Точки */}
        {points.map((p, idx) => {
          const isLast = idx === points.length - 1;
          return (
            <g key={p.entry.id}>
              <circle
                cx={p.x}
                cy={p.y}
                r={isLast ? 4.8 : 3.2}
                fill={isLast ? 'var(--accent)' : 'var(--bg-surface)'}
                stroke="var(--accent)"
                strokeWidth="2"
              />
              {(idx === 0 || isLast || entries.length <= 5) && (
                <text
                  x={p.x}
                  y={height - 7}
                  textAnchor="middle"
                  fill="var(--text-subtle)"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  {formatShortDate(p.entry.dateKey)}
                </text>
              )}
            </g>
          );
        })}

        <text
          x={width - padRight - 4}
          y={Math.max(padTop + 10, goalHighY + 11)}
          textAnchor="end"
          fill="var(--sage)"
          fontSize="9"
          fontFamily="monospace"
        >
          Цель {targetMin}–{targetMax} кг
        </text>
      </svg>
    </div>
  );
});
