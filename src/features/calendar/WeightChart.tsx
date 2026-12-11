import { X } from 'lucide-react';
import { memo, useId, useMemo, useRef, useState } from 'react';
import { SegmentedControl, type SegmentOption } from '../../design-system/SegmentedControl';
import { triggerHaptic } from '../../storage/native';
import type { WeightEntry } from '../../types/app';
import { daysBetween, formatShortDate } from '../../utils/dates';

interface WeightChartProps {
  entries: WeightEntry[];
  startWeightKg?: number;
  targetMin?: number;
  targetMax?: number;
  vibrationEnabled?: boolean;
}

type PeriodId = '30d' | '90d' | 'all';

const PERIOD_OPTIONS: SegmentOption<PeriodId>[] = [
  { id: '30d', label: 'Месяц' },
  { id: '90d', label: '3 мес' },
  { id: 'all', label: 'Всё' },
];

interface PlotPoint {
  x: number;
  y: number;
  entry: WeightEntry;
  globalIndex: number;
}

/**
 * Монотонный кубический сплайн (Fritsch-Carlson):
 * даёт идеально гладкую кривую без неестественных петель и выбросов за локальные экстремумы.
 */
function buildMonotoneSplinePath(points: PlotPoint[]): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  if (n === 2) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
  }

  const dx: number[] = [];
  const slopes: number[] = [];

  for (let i = 0; i < n - 1; i += 1) {
    const stepX = Math.max(0.001, points[i + 1].x - points[i].x);
    dx.push(stepX);
    slopes.push((points[i + 1].y - points[i].y) / stepX);
  }

  const tangents: number[] = new Array<number>(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i += 1) {
    const mPrev = slopes[i - 1];
    const mCurr = slopes[i];
    if (mPrev * mCurr <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w1 + w2) / (w1 / mPrev + w2 / mCurr);
    }
  }

  // Кламп касательных по условию монотонности Fritsch-Carlson
  for (let i = 0; i < n - 1; i += 1) {
    const m = slopes[i];
    if (Math.abs(m) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / m;
      const b = tangents[i + 1] / m;
      const hyp = Math.hypot(a, b);
      if (hyp > 3) {
        const factor = 3 / hyp;
        tangents[i] = factor * a * m;
        tangents[i + 1] = factor * b * m;
      }
    }
  }

  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const step = dx[i] / 3;
    const cp1x = p0.x + step;
    const cp1y = p0.y + tangents[i] * step;
    const cp2x = p1.x - step;
    const cp2y = p1.y - tangents[i + 1] * step;
    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }

  return path;
}

function formatKg(val: number): string {
  return val.toFixed(1).replace('.', ',');
}

function formatSignedKg(val: number): string {
  const abs = Math.abs(val);
  if (abs < 0.05) return '0,0';
  return `${val > 0 ? '+' : '−'}${formatKg(abs)}`;
}

export const WeightChart = memo(function WeightChart({
  entries,
  startWeightKg,
  targetMin = 62,
  targetMax = 64,
  vibrationEnabled = true,
}: WeightChartProps) {
  const gradientId = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const lastHapticIdxRef = useRef<number | null>(null);

  const [period, setPeriod] = useState<PeriodId>('all');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Фильтруем записи по выбранному периоду относительно последнего замера
  const visibleEntries = useMemo(() => {
    if (entries.length === 0 || period === 'all') return entries;
    const latestDate = entries[entries.length - 1].dateKey;
    const maxDays = period === '30d' ? 30 : 90;
    const sliced = entries.filter((e) => daysBetween(e.dateKey, latestDate) <= maxDays);
    return sliced.length >= 2 ? sliced : entries.slice(-Math.min(entries.length, 2));
  }, [entries, period]);

  const baseStartKg = startWeightKg ?? entries[0]?.kg ?? 58.5;
  const latestEntry = entries[entries.length - 1];

  // Компактная сводка (KPI)
  const kpi = useMemo(() => {
    if (!latestEntry) {
      return {
        currentLabel: '—',
        deltaStartVal: 0,
        deltaStartLabel: '0,0 кг',
        weeklyRateLabel: '—',
        toGoalLabel: '—',
        inGoal: false,
      };
    }

    const deltaStartVal = latestEntry.kg - baseStartKg;

    // Средний темп в неделю по видимому срезу
    let weeklyRateLabel = '—';
    if (visibleEntries.length >= 2) {
      const firstVis = visibleEntries[0];
      const lastVis = visibleEntries[visibleEntries.length - 1];
      const spanDays = Math.max(0, daysBetween(firstVis.dateKey, lastVis.dateKey));
      if (spanDays >= 4) {
        const perWeek = ((lastVis.kg - firstVis.kg) / spanDays) * 7;
        weeklyRateLabel = `${formatSignedKg(perWeek)} кг`;
      }
    }

    const inGoal = latestEntry.kg >= targetMin && latestEntry.kg <= targetMax;
    let toGoalLabel = 'В цели';
    if (latestEntry.kg < targetMin) {
      toGoalLabel = `${formatKg(targetMin - latestEntry.kg)} кг`;
    } else if (latestEntry.kg > targetMax) {
      toGoalLabel = `+${formatKg(latestEntry.kg - targetMax)} кг`;
    }

    return {
      currentLabel: `${formatKg(latestEntry.kg)} кг`,
      deltaStartVal,
      deltaStartLabel: `${formatSignedKg(deltaStartVal)} кг`,
      weeklyRateLabel,
      toGoalLabel,
      inGoal,
    };
  }, [latestEntry, baseStartKg, visibleEntries, targetMin, targetMax]);

  // Геометрия SVG
  const width = 340;
  const height = 196;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 22;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baselineY = height - padBottom;

  const geometry = useMemo(() => {
    if (visibleEntries.length === 0) return null;

    const weights = visibleEntries.map((e) => e.kg);
    const minEntry = Math.min(...weights);
    const maxEntry = Math.max(...weights);

    // Показываем целевую зону, не сплющивая реальную кривую
    const rawMin = Math.min(minEntry - 0.6, targetMin - 3.2);
    const rawMax = Math.max(maxEntry + 0.6, targetMax + 0.4);
    const minVal = Math.floor(rawMin * 2) / 2;
    const maxVal = Math.ceil(rawMax * 2) / 2;
    const range = Math.max(1.5, maxVal - minVal);

    const toY = (kg: number) => padTop + (1 - (kg - minVal) / range) * plotH;

    const firstKey = visibleEntries[0].dateKey;
    const lastKey = visibleEntries[visibleEntries.length - 1].dateKey;
    const totalDays = Math.max(0, daysBetween(firstKey, lastKey));

    const entryToGlobalIdx = new Map<string, number>();
    for (let i = 0; i < entries.length; i += 1) {
      entryToGlobalIdx.set(entries[i].id, i);
    }

    const points: PlotPoint[] = visibleEntries.map((entry, idx) => {
      let x = padLeft + plotW / 2;
      if (visibleEntries.length > 1) {
        if (totalDays > 0) {
          const offset = daysBetween(firstKey, entry.dateKey);
          x = padLeft + (offset / totalDays) * plotW;
        } else {
          x = padLeft + (idx / (visibleEntries.length - 1)) * plotW;
        }
      }
      return {
        x,
        y: toY(entry.kg),
        entry,
        globalIndex: entryToGlobalIdx.get(entry.id) ?? idx,
      };
    });

    const linePath = buildMonotoneSplinePath(points);
    const areaPath =
      points.length > 1
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${points[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
        : '';

    // 4 чистые направляющие по Y
    const yTicks = [0, 1, 2, 3].map((step) => minVal + (range * step) / 3);

    // Подписи по оси X без наслоений (минимум 54px между центрами)
    const xLabelIndices: number[] = [];
    if (points.length === 1) {
      xLabelIndices.push(0);
    } else if (points.length > 1) {
      xLabelIndices.push(0);
      const lastIndex = points.length - 1;
      let lastDrawnX = points[0].x;
      const lastPointX = points[lastIndex].x;

      if (points.length >= 4) {
        const candidates = [Math.round(lastIndex / 3), Math.round((lastIndex * 2) / 3)];
        for (const cIdx of candidates) {
          if (cIdx <= 0 || cIdx >= lastIndex) continue;
          const cx = points[cIdx].x;
          if (cx - lastDrawnX >= 56 && lastPointX - cx >= 56) {
            xLabelIndices.push(cIdx);
            lastDrawnX = cx;
          }
        }
      } else if (points.length === 3) {
        const midX = points[1].x;
        if (midX - lastDrawnX >= 56 && lastPointX - midX >= 56) {
          xLabelIndices.push(1);
        }
      }

      if (lastPointX - lastDrawnX >= 36) {
        xLabelIndices.push(lastIndex);
      }
    }

    const goalTopY = Math.max(padTop, toY(targetMax));
    const goalBottomY = Math.min(baselineY, toY(targetMin));
    const goalHeight = Math.max(0, goalBottomY - goalTopY);
    const goalLineY = toY(targetMin);

    return {
      minVal,
      maxVal,
      range,
      points,
      linePath,
      areaPath,
      yTicks,
      xLabelIndices,
      goalTopY,
      goalHeight,
      goalLineY,
    };
  }, [visibleEntries, entries, targetMin, targetMax, plotW, plotH, baselineY]);

  if (!geometry || entries.length === 0) return null;

  const safeActiveIdx = activeIdx !== null && activeIdx < geometry.points.length ? activeIdx : null;
  const activePoint = safeActiveIdx !== null ? geometry.points[safeActiveIdx] : null;
  const lastPoint = geometry.points[geometry.points.length - 1];

  // Дельты для выбранной точки скраббинга
  let activePrevDelta: number | null = null;
  let activeStartDelta = 0;
  if (activePoint) {
    const prevGlobal =
      activePoint.globalIndex > 0 ? entries[activePoint.globalIndex - 1] : undefined;
    if (prevGlobal) {
      activePrevDelta = activePoint.entry.kg - prevGlobal.kg;
    }
    activeStartDelta = activePoint.entry.kg - baseStartKg;
  }

  const pickPointFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || geometry.points.length === 0) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((clientX - rect.left) / rect.width) * width;

    let bestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < geometry.points.length; i += 1) {
      const dist = Math.abs(geometry.points[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }

    setActiveIdx(bestIdx);
    if (lastHapticIdxRef.current !== bestIdx) {
      lastHapticIdxRef.current = bestIdx;
      triggerHaptic('light', vibrationEnabled);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    pickPointFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging && e.pointerType !== 'mouse') return;
    if (isDragging || e.buttons === 1) {
      pickPointFromClientX(e.clientX);
    }
  };

  const handlePointerEnd = () => {
    setIsDragging(false);
    lastHapticIdxRef.current = null;
  };

  const handlePeriodChange = (next: PeriodId) => {
    setPeriod(next);
    setActiveIdx(null);
  };

  return (
    <div className="space-y-3">
      {/* Компактная сводка KPI прямо над графиком (ровная сетка 2×2 без переносов) */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-surface-raised/70 px-2.5 py-2">
          <p className="text-[10px] font-bold tracking-wide text-ink-subtle uppercase">Сейчас</p>
          <p className="mt-0.5 font-mono text-sm font-extrabold text-ink tabular-nums">
            {kpi.currentLabel}
          </p>
        </div>

        <div className="rounded-2xl bg-surface-raised/70 px-2.5 py-2">
          <p className="text-[10px] font-bold tracking-wide text-ink-subtle uppercase">Со старта</p>
          <p
            className={`mt-0.5 font-mono text-sm font-extrabold tabular-nums ${
              kpi.deltaStartVal >= 0.05
                ? 'text-sage'
                : kpi.deltaStartVal <= -0.05
                  ? 'text-terracotta'
                  : 'text-ink'
            }`}
          >
            {kpi.deltaStartLabel}
          </p>
        </div>

        <div className="rounded-2xl bg-surface-raised/70 px-2.5 py-2">
          <p className="text-[10px] font-bold tracking-wide text-ink-subtle uppercase">Темп/нед</p>
          <p className="mt-0.5 font-mono text-sm font-extrabold text-ink tabular-nums">
            {kpi.weeklyRateLabel}
          </p>
        </div>

        <div className="rounded-2xl bg-surface-raised/70 px-2.5 py-2">
          <p className="text-[10px] font-bold tracking-wide text-ink-subtle uppercase">
            {kpi.inGoal ? 'Статус' : 'До цели'}
          </p>
          <p
            className={`mt-0.5 font-mono text-sm font-extrabold tabular-nums ${
              kpi.inGoal ? 'text-sage' : 'text-accent-bright'
            }`}
          >
            {kpi.toGoalLabel}
          </p>
        </div>
      </div>

      {/* Переключатель периода (показываем, когда есть хотя бы 2 замера) */}
      {entries.length >= 2 && (
        <SegmentedControl
          options={PERIOD_OPTIONS}
          value={period}
          onChange={handlePeriodChange}
          ariaLabel="Период графика веса"
        />
      )}

      {/* Поле графика + закреплённый интерактивный тултип скраббинга */}
      <div className="overflow-hidden rounded-[22px] bg-canvas p-2.5">
        {/* Верхняя строка тултипа — никогда не перекрывается пальцем и не выходит за границы */}
        <div className="mb-1.5 flex min-h-11 items-center justify-between gap-2 rounded-2xl bg-surface px-3 py-1.5">
          {activePoint ? (
            <>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-mono text-sm font-extrabold text-ink tabular-nums">
                    {formatKg(activePoint.entry.kg)} кг
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-ink-muted tabular-nums">
                    {formatShortDate(activePoint.entry.dateKey)}
                  </span>
                </div>
                <p className="mt-0.5 truncate font-mono text-[10px] font-semibold text-ink-subtle tabular-nums">
                  {activePrevDelta !== null
                    ? `${formatSignedKg(activePrevDelta)} кг к прошлому · `
                    : 'Первый замер · '}
                  <span className="text-accent-bright">
                    {formatSignedKg(activeStartDelta)} кг со старта
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveIdx(null)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-raised text-ink-muted hover:text-ink"
                aria-label="Сбросить выбранную точку"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <div className="flex w-full items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-ink-muted">Коснись и проведи по графику</p>
                <p className="text-[10px] text-ink-subtle">
                  Последний замер: {formatShortDate(lastPoint.entry.dateKey)} ·{' '}
                  <span className="font-mono font-bold text-ink tabular-nums">
                    {formatKg(lastPoint.entry.kg)} кг
                  </span>
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-sage-soft px-2 py-0.5 font-mono text-[10px] font-bold text-sage tabular-nums">
                Цель {targetMin}–{targetMax}
              </span>
            </div>
          )}
        </div>

        {/* Сам SVG-график с monotone cubic spline и touch scrubbing */}
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="h-48 w-full select-none"
          style={{ touchAction: 'none' }}
          role="img"
          aria-label="Интерактивный график динамики веса"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
              <stop offset="85%" stopColor="var(--accent)" stopOpacity="0.03" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Целевой коридор 62–64 кг */}
          {geometry.goalHeight > 2 && (
            <g>
              <rect
                x={padLeft}
                y={geometry.goalTopY}
                width={plotW}
                height={geometry.goalHeight}
                rx="6"
                fill="var(--sage)"
                fillOpacity="0.12"
              />
              {geometry.goalLineY >= padTop && geometry.goalLineY <= baselineY && (
                <line
                  x1={padLeft}
                  y1={geometry.goalLineY}
                  x2={width - padRight}
                  y2={geometry.goalLineY}
                  stroke="var(--sage)"
                  strokeOpacity="0.55"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
              )}
              <text
                x={width - padRight - 5}
                y={Math.min(baselineY - 6, geometry.goalTopY + 11)}
                textAnchor="end"
                fill="var(--sage)"
                fontSize="9"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {targetMin}–{targetMax} кг
              </text>
            </g>
          )}

          {/* Горизонтальная сетка и подписи оси Y */}
          {geometry.yTicks.map((tick) => {
            const y = padTop + (1 - (tick - geometry.minVal) / geometry.range) * plotH;
            return (
              <g key={tick.toFixed(2)}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="var(--border-hairline)"
                  strokeWidth="1"
                  strokeDasharray="2 4"
                />
                <text
                  x={padLeft - 7}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="var(--text-subtle)"
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                >
                  {geometry.range < 4 ? tick.toFixed(1) : Math.round(tick)}
                </text>
              </g>
            );
          })}

          {/* Мягкая вертикальная градиент-заливка под кривой */}
          {geometry.areaPath && <path d={geometry.areaPath} fill={`url(#${gradientId})`} />}

          {/* Плавная кривая Безье */}
          {geometry.points.length > 1 && (
            <path
              d={geometry.linePath}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Вертикальная направляющая при скраббинге */}
          {activePoint && (
            <line
              x1={activePoint.x}
              y1={padTop - 4}
              x2={activePoint.x}
              y2={baselineY}
              stroke="var(--accent)"
              strokeOpacity="0.6"
              strokeWidth="1.4"
              strokeDasharray="3 3"
            />
          )}

          {/* Точки замеров */}
          {geometry.points.map((p, idx) => {
            const isLast = idx === geometry.points.length - 1;
            const isSelected = safeActiveIdx === idx;
            const showSmallDot = geometry.points.length <= 12;

            if (isSelected) {
              return (
                <g key={p.entry.id}>
                  <circle cx={p.x} cy={p.y} r="11" fill="var(--accent)" fillOpacity="0.18" />
                  <circle cx={p.x} cy={p.y} r="6.5" fill="var(--accent)" fillOpacity="0.34" />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="4.4"
                    fill="var(--accent)"
                    stroke="var(--bg-surface)"
                    strokeWidth="2.2"
                  />
                </g>
              );
            }

            if (isLast) {
              return (
                <g key={p.entry.id}>
                  <circle cx={p.x} cy={p.y} r="10" fill="var(--accent)" fillOpacity="0.15" />
                  <circle cx={p.x} cy={p.y} r="6" fill="var(--accent)" fillOpacity="0.26" />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="3.8"
                    fill="var(--accent)"
                    stroke="var(--bg-surface)"
                    strokeWidth="2"
                  />
                </g>
              );
            }

            if (!showSmallDot) return null;

            return (
              <circle
                key={p.entry.id}
                cx={p.x}
                cy={p.y}
                r="2.8"
                fill="var(--bg-surface)"
                stroke="var(--accent)"
                strokeWidth="1.8"
              />
            );
          })}

          {/* Подписи оси X без наслоений */}
          {geometry.xLabelIndices.map((idx) => {
            const p = geometry.points[idx];
            if (!p) return null;
            let anchor: 'start' | 'middle' | 'end' = 'middle';
            if (idx === 0 && geometry.points.length > 1) anchor = 'start';
            if (idx === geometry.points.length - 1 && geometry.points.length > 1) anchor = 'end';
            return (
              <text
                key={`x-${p.entry.id}`}
                x={p.x}
                y={height - 7}
                textAnchor={anchor}
                fill={safeActiveIdx === idx ? 'var(--accent-bright)' : 'var(--text-subtle)'}
                fontSize="9"
                fontWeight={safeActiveIdx === idx ? '700' : '500'}
                fontFamily="var(--font-mono)"
              >
                {formatShortDate(p.entry.dateKey)}
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
});
