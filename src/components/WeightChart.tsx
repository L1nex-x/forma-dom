import { memo } from 'react';
import type { WeightEntry } from '../types/app';
import { formatShortDate } from '../utils/dates';

interface WeightChartProps {
  entries: WeightEntry[];
}

export const WeightChart = memo(function WeightChart({ entries }: WeightChartProps) {
  const sorted = [...entries].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const weights = sorted.map((e) => e.kg);

  const minVal = Math.floor(Math.min(57.5, ...weights) * 2) / 2;
  const maxVal = Math.ceil(Math.max(64.5, ...weights) * 2) / 2;
  const range = Math.max(2, maxVal - minVal);

  const width = 340;
  const height = 168;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yForKg = (kg: number) => padTop + plotH - ((kg - minVal) / range) * plotH;
  const xForIndex = (idx: number) => {
    if (sorted.length <= 1) return padLeft + plotW * 0.16;
    return padLeft + (idx / (sorted.length - 1)) * plotW;
  };

  const targetTop = yForKg(64);
  const targetBottom = yForKg(62);
  const startLineY = yForKg(58.5);

  const points = sorted.map((entry, idx) => ({
    ...entry,
    x: xForIndex(idx),
    y: yForKg(entry.kg),
  }));

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPath =
    points.length >= 2
      ? `M ${points[0].x} ${padTop + plotH} L ${points.map((p) => `${p.x} ${p.y}`).join(' L ')} L ${points[points.length - 1].x} ${padTop + plotH} Z`
      : '';

  const yTicks = [minVal, Math.round((minVal + maxVal) / 2), maxVal];

  return (
    <div className="overflow-hidden rounded-2xl border border-white/8 bg-canvas/80 p-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full block"
        role="img"
        aria-label="График динамики веса тела"
      >
        <defs>
          <linearGradient id="weightArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D99B3C" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#D99B3C" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Целевой коридор 62–64 кг */}
        <rect
          x={padLeft}
          y={targetTop}
          width={plotW}
          height={Math.max(4, targetBottom - targetTop)}
          fill="#5FA87D"
          fillOpacity="0.13"
        />
        <line
          x1={padLeft}
          y1={targetTop}
          x2={padLeft + plotW}
          y2={targetTop}
          stroke="#5FA87D"
          strokeOpacity="0.4"
          strokeDasharray="4 4"
          strokeWidth="1"
        />
        <text
          x={padLeft + plotW - 6}
          y={targetTop + 12}
          textAnchor="end"
          fill="#5FA87D"
          fontSize="9"
          fontWeight="700"
          fontFamily="monospace"
        >
          Цель 62–64 кг
        </text>

        {/* Горизонтальная сетка и подписи оси Y */}
        {yTicks.map((tick) => {
          const y = yForKg(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={padLeft + plotW}
                y2={y}
                stroke="#F1EFEA"
                strokeOpacity="0.07"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                fill="#7D8593"
                fontSize="9"
                fontFamily="monospace"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Стартовая отметка 58,5 кг */}
        <line
          x1={padLeft}
          y1={startLineY}
          x2={padLeft + plotW}
          y2={startLineY}
          stroke="#D99B3C"
          strokeOpacity="0.3"
          strokeDasharray="2 3"
          strokeWidth="1"
        />

        {/* Область и линия графика */}
        {areaPath ? <path d={areaPath} fill="url(#weightArea)" /> : null}
        {points.length >= 2 ? (
          <polyline
            points={polylinePoints}
            fill="none"
            stroke="#E5AD4F"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {/* Точки замеров */}
        {points.map((pt, idx) => {
          const showLabel =
            points.length <= 6 || idx === 0 || idx === points.length - 1 || idx % 2 === 0;
          return (
            <g key={pt.id}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={idx === points.length - 1 ? 5 : 3.5}
                fill={idx === points.length - 1 ? '#E5AD4F' : '#181B20'}
                stroke="#E5AD4F"
                strokeWidth="2"
              />
              {showLabel ? (
                <>
                  <text
                    x={pt.x}
                    y={Math.max(12, pt.y - 9)}
                    textAnchor="middle"
                    fill="#F1EFEA"
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    {pt.kg.toFixed(1)}
                  </text>
                  <text
                    x={pt.x}
                    y={height - 8}
                    textAnchor="middle"
                    fill="#7D8593"
                    fontSize="8.5"
                    fontFamily="monospace"
                  >
                    {formatShortDate(pt.dateKey)}
                  </text>
                </>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
});
