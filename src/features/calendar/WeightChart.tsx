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

interface XYPoint {
  x: number;
  y: number;
}

interface PlotPoint {
  x: number;
  scaleY: number;
  trendY: number;
  trendKg: number;
  entry: WeightEntry;
  globalIndex: number;
}

/**
 * Экспоненциальная скользящая линия тренда (EWMA с учётом реального числа дней между замерами),
 * вдохновлено MacroFactor / Happy Scale: отсекает суточные колебания воды и показывает истинный вектор.
 */
function computeTrendSeries(entries: WeightEntry[]): number[] {
  if (entries.length === 0) return [];
  const trends: number[] = [entries[0].kg];
  for (let i = 1; i < entries.length; i += 1) {
    const dt = Math.max(1, daysBetween(entries[i - 1].dateKey, entries[i].dateKey));
    // Временная константа ~10 дней: при частых замерах сглаживает мягко, при редких честно следует за трендом
    const alpha = Math.min(0.62, 1 - Math.exp(-dt / 10));
    const prev = trends[i - 1];
    trends.push(prev + alpha * (entries[i].kg - prev));
  }
  return trends;
}

/**
 * Монотонный кубический сплайн (Fritsch-Carlson):
 * идеально гладкая кривая без неестественных петель и выбросов.
 */
function buildMonotoneSplinePath(points: XYPoint[]): string {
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

/**
 * График веса v3.5 в духе MacroFactor / Happy Scale / Apple Health:
 * — реальные замеры + сглаженная EWMA-линия тренда с плавной прорисовкой;
 * — тонкий целевой коридор без тяжёлых рамок;
 * — фиксированная динамическая шапка без скачков высоты при магнитном скраббинге пальцем.
 */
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
  const [showTrend, setShowTrend] = useState(true);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Считаем EWMA-тренд по всей истории, чтобы переключение периода не ломало значения тренда
  const allTrends = useMemo(() => computeTrendSeries(entries), [entries]);

  const visibleSlice = useMemo(() => {
    if (entries.length === 0) return [];
    const paired = entries.map((entry, globalIndex) => ({
      entry,
      trendKg: allTrends[globalIndex] ?? entry.kg,
      globalIndex,
    }));
    if (period === 'all') return paired;
    const latestDate = entries[entries.length - 1].dateKey;
    const maxDays = period === '30d' ? 30 : 90;
    const sliced = paired.filter((item) => daysBetween(item.entry.dateKey, latestDate) <= maxDays);
    return sliced.length >= 2 ? sliced : paired.slice(-Math.min(paired.length, 2));
  }, [entries, allTrends, period]);

  const baseStartKg = startWeightKg ?? entries[0]?.kg ?? 58.5;
  const latestItem = visibleSlice[visibleSlice.length - 1];

  const summary = useMemo(() => {
    if (!latestItem) {
      return { weeklyRateLabel: '—', toGoalLabel: '—', inGoal: false, deltaStart: 0 };
    }
    const deltaStart = latestItem.entry.kg - baseStartKg;
    let weeklyRateLabel = '—';
    if (visibleSlice.length >= 2) {
      const firstVis = visibleSlice[0];
      const spanDays = Math.max(0, daysBetween(firstVis.entry.dateKey, latestItem.entry.dateKey));
      if (spanDays >= 4) {
        const perWeek = ((latestItem.trendKg - firstVis.trendKg) / spanDays) * 7;
        weeklyRateLabel = `${formatSignedKg(perWeek)}/нед`;
      }
    }
    const inGoal = latestItem.entry.kg >= targetMin && latestItem.entry.kg <= targetMax;
    const toGoalLabel = inGoal
      ? 'В цели'
      : latestItem.entry.kg < targetMin
        ? `ост. ${formatKg(targetMin - latestItem.entry.kg)} кг`
        : `+${formatKg(latestItem.entry.kg - targetMax)} кг`;

    return { weeklyRateLabel, toGoalLabel, inGoal, deltaStart };
  }, [latestItem, visibleSlice, baseStartKg, targetMin, targetMax]);

  // Геометрия холста
  const width = 340;
  const height = 210;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baselineY = height - padBottom;

  const geometry = useMemo(() => {
    if (visibleSlice.length === 0) return null;

    const allVals = visibleSlice.flatMap((v) => [v.entry.kg, v.trendKg]);
    const minEntry = Math.min(...allVals);
    const maxEntry = Math.max(...allVals);

    const rawMin = Math.min(minEntry - 0.55, targetMin - 2.8);
    const rawMax = Math.max(maxEntry + 0.55, targetMax + 0.35);
    const minVal = Math.floor(rawMin * 2) / 2;
    const maxVal = Math.ceil(rawMax * 2) / 2;
    const range = Math.max(1.5, maxVal - minVal);

    const toY = (kg: number) => padTop + (1 - (kg - minVal) / range) * plotH;

    const firstKey = visibleSlice[0].entry.dateKey;
    const lastKey = visibleSlice[visibleSlice.length - 1].entry.dateKey;
    const totalDays = Math.max(0, daysBetween(firstKey, lastKey));

    const points: PlotPoint[] = visibleSlice.map((item, idx) => {
      let x = padLeft + plotW / 2;
      if (visibleSlice.length > 1) {
        if (totalDays > 0) {
          x = padLeft + (daysBetween(firstKey, item.entry.dateKey) / totalDays) * plotW;
        } else {
          x = padLeft + (idx / (visibleSlice.length - 1)) * plotW;
        }
      }
      return {
        x,
        scaleY: toY(item.entry.kg),
        trendY: toY(item.trendKg),
        trendKg: item.trendKg,
        entry: item.entry,
        globalIndex: item.globalIndex,
      };
    });

    const scalePath = buildMonotoneSplinePath(points.map((p) => ({ x: p.x, y: p.scaleY })));
    const trendPath = buildMonotoneSplinePath(points.map((p) => ({ x: p.x, y: p.trendY })));
    const primaryLine = showTrend ? trendPath : scalePath;
    const areaPath =
      points.length > 1
        ? `${primaryLine} L ${points[points.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${points[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
        : '';

    const yTicks = [0, 1, 2, 3].map((step) => minVal + (range * step) / 3);

    const xLabelIndices: number[] = [];
    if (points.length === 1) {
      xLabelIndices.push(0);
    } else if (points.length > 1) {
      xLabelIndices.push(0);
      const lastIndex = points.length - 1;
      let lastDrawnX = points[0].x;
      const lastPointX = points[lastIndex].x;

      if (points.length >= 4) {
        for (const cIdx of [Math.round(lastIndex / 3), Math.round((lastIndex * 2) / 3)]) {
          if (cIdx <= 0 || cIdx >= lastIndex) continue;
          const cx = points[cIdx].x;
          if (cx - lastDrawnX >= 58 && lastPointX - cx >= 58) {
            xLabelIndices.push(cIdx);
            lastDrawnX = cx;
          }
        }
      } else if (points.length === 3) {
        const midX = points[1].x;
        if (midX - lastDrawnX >= 58 && lastPointX - midX >= 58) {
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
    const goalLowY = toY(targetMin);
    const goalHighY = toY(targetMax);

    return {
      minVal,
      range,
      points,
      scalePath,
      trendPath,
      areaPath,
      yTicks,
      xLabelIndices,
      goalTopY,
      goalHeight,
      goalLowY,
      goalHighY,
    };
  }, [visibleSlice, showTrend, targetMin, targetMax, plotW, plotH, baselineY]);

  if (!geometry || entries.length === 0 || !latestItem) return null;

  const safeActiveIdx = activeIdx !== null && activeIdx < geometry.points.length ? activeIdx : null;
  const activePoint = safeActiveIdx !== null ? geometry.points[safeActiveIdx] : null;
  const lastPoint = geometry.points[geometry.points.length - 1];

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

  const displayedKg = activePoint ? activePoint.entry.kg : lastPoint.entry.kg;
  const displayedTrendKg = activePoint ? activePoint.trendKg : lastPoint.trendKg;

  return (
    <div className="space-y-3.5">
      {/* Фиксированная динамическая шапка — ноль скачков вёрстки при скраббинге (MacroFactor / Apple Health) */}
      <div className="flex min-h-[54px] items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[32px] leading-none font-extrabold tracking-[-0.03em] text-ink tabular-nums">
              {formatKg(displayedKg)}
            </span>
            <span className="text-xs font-bold text-ink-muted">кг</span>
            {showTrend && (
              <span className="font-mono text-xs font-semibold text-accent-bright tabular-nums">
                тренд {formatKg(displayedTrendKg)}
              </span>
            )}
          </div>

          <p className="mt-1 truncate font-mono text-[11px] font-semibold text-ink-muted tabular-nums">
            {activePoint ? (
              <>
                <span className="text-ink">{formatShortDate(activePoint.entry.dateKey)}</span>
                {' · '}
                {activePrevDelta !== null ? `${formatSignedKg(activePrevDelta)} к прошл. · ` : ''}
                <span className="text-accent-bright">
                  {formatSignedKg(activeStartDelta)} со старта
                </span>
              </>
            ) : (
              <>
                <span className={summary.deltaStart >= 0 ? 'text-sage' : 'text-terracotta'}>
                  {formatSignedKg(summary.deltaStart)} кг
                </span>
                {' · '}
                {summary.weeklyRateLabel}
                {' · '}
                <span className={summary.inGoal ? 'text-sage' : 'text-ink-subtle'}>
                  {summary.toGoalLabel}
                </span>
              </>
            )}
          </p>
        </div>

        {activePoint ? (
          <button
            type="button"
            onClick={() => setActiveIdx(null)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-raised text-ink-muted hover:text-ink active:scale-[0.92]"
            aria-label="Сбросить выбранную точку"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowTrend((v) => !v)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition-transform duration-100 active:scale-[0.95] ${
              showTrend
                ? 'bg-accent-soft text-accent-bright'
                : 'bg-surface text-ink-muted hover:text-ink'
            }`}
            aria-pressed={showTrend}
          >
            Тренд
          </button>
        )}
      </div>

      {/* Единый чистый холст графика (без вложенных коробок) */}
      <div className="rounded-[24px] bg-surface px-2.5 pt-3 pb-2">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="h-[208px] w-full select-none"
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
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
              <stop offset="80%" stopColor="var(--accent)" stopOpacity="0.02" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Утончённый целевой коридор 62–64 кг */}
          {geometry.goalHeight > 2 && (
            <g>
              <rect
                x={padLeft}
                y={geometry.goalTopY}
                width={plotW}
                height={geometry.goalHeight}
                fill="var(--sage)"
                fillOpacity="0.08"
              />
              {geometry.goalLowY >= padTop && geometry.goalLowY <= baselineY && (
                <line
                  x1={padLeft}
                  y1={geometry.goalLowY}
                  x2={width - padRight}
                  y2={geometry.goalLowY}
                  stroke="var(--sage)"
                  strokeOpacity="0.48"
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />
              )}
              {geometry.goalHighY >= padTop && geometry.goalHighY <= baselineY && (
                <line
                  x1={padLeft}
                  y1={geometry.goalHighY}
                  x2={width - padRight}
                  y2={geometry.goalHighY}
                  stroke="var(--sage)"
                  strokeOpacity="0.28"
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />
              )}
              <text
                x={width - padRight - 2}
                y={Math.min(baselineY - 5, geometry.goalTopY + 11)}
                textAnchor="end"
                fill="var(--sage)"
                fillOpacity="0.88"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                цель {targetMin}–{targetMax}
              </text>
            </g>
          )}

          {/* Тонкая горизонтальная сетка и выровненные подписи Y */}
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
                />
                <text
                  x={padLeft - 7}
                  y={y + 3}
                  textAnchor="end"
                  fill="var(--text-subtle)"
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                >
                  {geometry.range < 4 ? tick.toFixed(1) : Math.round(tick)}
                </text>
              </g>
            );
          })}

          {/* Нежная заливка под главной кривой */}
          {geometry.areaPath && <path d={geometry.areaPath} fill={`url(#${gradientId})`} />}

          {/* Тонкая фоновая нить реальных замеров + стебельки отклонений от тренда (Happy Scale) */}
          {showTrend && geometry.points.length > 1 && (
            <>
              <path
                d={geometry.scalePath}
                fill="none"
                stroke="var(--text-subtle)"
                strokeOpacity="0.32"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
              {geometry.points.map((p) =>
                Math.abs(p.scaleY - p.trendY) >= 2 ? (
                  <line
                    key={`stem-${p.entry.id}`}
                    x1={p.x}
                    y1={p.scaleY}
                    x2={p.x}
                    y2={p.trendY}
                    stroke="var(--text-subtle)"
                    strokeOpacity="0.28"
                    strokeWidth="1"
                  />
                ) : null,
              )}
            </>
          )}

          {/* Главная кривая с плавной прорисовкой при смене периода */}
          {geometry.points.length > 1 && (
            <path
              key={`${period}-${showTrend ? 't' : 's'}-${geometry.points.length}`}
              d={showTrend ? geometry.trendPath : geometry.scalePath}
              pathLength={100}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="spline-draw-path"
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
              strokeOpacity="0.55"
              strokeWidth="1.2"
              strokeDasharray="2 3"
            />
          )}

          {/* Точки реальных взвешиваний */}
          {geometry.points.map((p, idx) => {
            const isLast = idx === geometry.points.length - 1;
            const isSelected = safeActiveIdx === idx;
            const focusY = showTrend ? p.trendY : p.scaleY;

            if (isSelected) {
              return (
                <g key={p.entry.id}>
                  {/* Точка реального веса */}
                  {showTrend && Math.abs(p.scaleY - p.trendY) >= 2 && (
                    <circle
                      cx={p.x}
                      cy={p.scaleY}
                      r="3.2"
                      fill="var(--text-ink)"
                      fillOpacity="0.8"
                    />
                  )}
                  <circle cx={p.x} cy={focusY} r="10.5" fill="var(--accent)" fillOpacity="0.16" />
                  <circle cx={p.x} cy={focusY} r="6" fill="var(--accent)" fillOpacity="0.3" />
                  <circle
                    cx={p.x}
                    cy={focusY}
                    r="4"
                    fill="var(--accent)"
                    stroke="var(--bg-surface)"
                    strokeWidth="2"
                  />
                </g>
              );
            }

            if (isLast) {
              return (
                <g key={p.entry.id}>
                  {showTrend && Math.abs(p.scaleY - p.trendY) >= 2 && (
                    <circle
                      cx={p.x}
                      cy={p.scaleY}
                      r="2.6"
                      fill="var(--text-muted)"
                      fillOpacity="0.7"
                    />
                  )}
                  <circle cx={p.x} cy={focusY} r="9" fill="var(--accent)" fillOpacity="0.14" />
                  <circle
                    cx={p.x}
                    cy={focusY}
                    r="3.8"
                    fill="var(--accent)"
                    stroke="var(--bg-surface)"
                    strokeWidth="2"
                  />
                </g>
              );
            }

            if (geometry.points.length > 18) return null;

            return (
              <circle
                key={p.entry.id}
                cx={p.x}
                cy={p.scaleY}
                r="2.6"
                fill="var(--bg-surface)"
                stroke={showTrend ? 'var(--text-muted)' : 'var(--accent)'}
                strokeOpacity={showTrend ? '0.75' : '1'}
                strokeWidth="1.6"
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
                fontSize="8.8"
                fontWeight={safeActiveIdx === idx ? '700' : '500'}
                fontFamily="var(--font-mono)"
              >
                {formatShortDate(p.entry.dateKey)}
              </text>
            );
          })}
        </svg>
      </div>

      {/* Переключатель периода — компактно под графиком */}
      {entries.length >= 2 && (
        <SegmentedControl
          options={PERIOD_OPTIONS}
          value={period}
          onChange={handlePeriodChange}
          ariaLabel="Период графика веса"
        />
      )}
    </div>
  );
});
