import { Award, History, TrendingDown, TrendingUp } from 'lucide-react';
import { useMemo, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import type { EffortRating, Exercise } from '../../types/app';
import { formatShortDate } from '../../utils/dates';

interface ExerciseHistorySheetProps {
  exercise: Exercise | null;
  onClose: () => void;
}

interface SessionPoint {
  id: string;
  dateKey: string;
  setsCount: number;
  maxReps: number;
  totalReps: number;
  setsLabel: string;
  load: string;
  effort?: EffortRating;
  isRampUp?: boolean;
  isDeload?: boolean;
}

const EFFORT_BADGE: Record<EffortRating, { label: string; cls: string }> = {
  easy: { label: 'Легко', cls: 'bg-sage-soft text-sage' },
  normal: { label: 'Оптимально', cls: 'bg-accent-soft text-accent-bright' },
  hard: { label: 'Тяжело', cls: 'bg-water-soft text-water-bright' },
  limit: { label: 'Предел', cls: 'bg-terracotta-soft text-terracotta' },
};

/**
 * Шторка истории конкретного упражнения (открывается по тапу на название или кнопку в ExerciseCard):
 * — Личный рекорд (лучший подход + лучший суммарный объём и дата);
 * — Лёгкий векторный SVG-график тренда за последние до 10 сессий;
 * — Лента последних 6–8 сессий с RPE и дельтой к предыдущей.
 */
export function ExerciseHistorySheet({ exercise, onClose }: ExerciseHistorySheetProps) {
  const { state } = useApp();
  const lastExRef = useRef<Exercise | null>(exercise);
  if (exercise) lastExRef.current = exercise;
  const shown = exercise ?? lastExRef.current;

  const sessions = useMemo<SessionPoint[]>(() => {
    if (!shown) return [];
    const list: SessionPoint[] = [];
    for (const log of state.workoutHistory) {
      const sets = (log.exercises[shown.id] ?? []).filter((s) => s.completed);
      if (sets.length === 0) continue;
      const totalReps = sets.reduce((sum, s) => sum + s.reps, 0);
      const maxReps = sets.reduce((m, s) => Math.max(m, s.reps), 0);
      const suffix = shown.isTimed ? 'с' : '';
      list.push({
        id: log.id,
        dateKey: log.dateKey,
        setsCount: sets.length,
        maxReps,
        totalReps,
        setsLabel: sets.map((s) => `${s.reps}${suffix}`).join(' / '),
        load: sets[0]?.load || shown.defaultLoad,
        effort: log.exerciseEffort?.[shown.id],
        isRampUp: log.isRampUp,
        isDeload: log.isDeload,
      });
      if (list.length >= 10) break;
    }
    return list;
  }, [shown, state.workoutHistory]);

  const prBestSet = useMemo(() => {
    if (sessions.length === 0) return null;
    return sessions.reduce((best, cur) => (cur.maxReps > best.maxReps ? cur : best), sessions[0]);
  }, [sessions]);

  const prBestTotal = useMemo(() => {
    if (sessions.length === 0) return null;
    return sessions.reduce(
      (best, cur) => (cur.totalReps > best.totalReps ? cur : best),
      sessions[0],
    );
  }, [sessions]);

  // Хронологический порядок для SVG-графика (слева направо: от старых к новым)
  const chartPoints = useMemo(() => [...sessions].reverse(), [sessions]);
  const chartSvg = useMemo(() => {
    if (chartPoints.length < 2) return null;
    const W = 300;
    const H = 104;
    const padX = 16;
    const padY = 16;
    const values = chartPoints.map((p) => p.totalReps);
    const minV = Math.min(...values);
    const maxV = Math.max(...values);
    const span = Math.max(2, maxV - minV);

    const coords = chartPoints.map((p, idx) => {
      const x = padX + (idx / (chartPoints.length - 1)) * (W - padX * 2);
      const y = H - padY - ((p.totalReps - minV) / span) * (H - padY * 2);
      return { x, y, val: p.totalReps, date: p.dateKey };
    });

    const linePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(H - 6).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(H - 6).toFixed(1)} Z`;

    return { W, H, coords, linePath, areaPath, minV, maxV };
  }, [chartPoints]);

  const unit = shown?.isTimed ? 'с' : ' повт.';

  return (
    <ModalDialog
      open={exercise !== null}
      onClose={onClose}
      title={shown?.name ?? 'История упражнения'}
      subtitle={shown ? `${shown.equipment} · ${shown.sets} × ${shown.repsLabel}` : undefined}
    >
      {shown && (
        <div className="space-y-4">
          {sessions.length === 0 ? (
            <div className="flex flex-col items-center rounded-3xl bg-surface-raised/65 px-4 py-8 text-center">
              <History className="h-7 w-7 text-ink-subtle" />
              <p className="mt-2.5 text-sm font-extrabold text-ink">История пока пуста</p>
              <p className="mt-1 text-xs text-ink-muted">
                Закрой хотя бы одну тренировку с этим упражнением — здесь появятся рекорды и тренд.
              </p>
            </div>
          ) : (
            <>
              {/* Карточки PR: лучший подход + лучший суммарный объём */}
              <div className="grid grid-cols-2 gap-2">
                {prBestSet && (
                  <div className="rounded-3xl bg-accent-soft p-3.5">
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-accent-bright">
                      <Award className="h-3.5 w-3.5" />
                      Лучший подход
                    </span>
                    <p className="mt-1 font-mono text-2xl leading-none font-extrabold text-ink tabular-nums">
                      {prBestSet.maxReps}
                      <span className="ml-0.5 text-xs font-bold text-ink-muted">
                        {shown.isTimed ? 'с' : ' повт'}
                      </span>
                    </p>
                    <p className="mt-1 truncate text-[10.5px] text-ink-muted">
                      {formatShortDate(prBestSet.dateKey)} · {prBestSet.load}
                    </p>
                  </div>
                )}

                {prBestTotal && (
                  <div className="rounded-3xl bg-surface-raised/75 p-3.5">
                    <span className="text-[10.5px] font-bold text-ink-muted">Макс. за сессию</span>
                    <p className="mt-1 font-mono text-2xl leading-none font-extrabold text-ink tabular-nums">
                      {prBestTotal.totalReps}
                      <span className="ml-0.5 text-xs font-bold text-ink-muted">
                        {shown.isTimed ? 'с' : ''}
                      </span>
                    </p>
                    <p className="mt-1 truncate text-[10.5px] text-ink-muted">
                      {formatShortDate(prBestTotal.dateKey)} · {prBestTotal.setsCount} подх.
                    </p>
                  </div>
                )}
              </div>

              {/* Лёгкий SVG-график тренда (0 сторонних библиотек, 120 Гц) */}
              {chartSvg && (
                <div className="rounded-3xl bg-surface-raised/65 p-3.5">
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[11px]">
                    <span className="font-bold text-ink-muted">
                      Тренд ({chartPoints.length} сесс.)
                    </span>
                    <span className="font-mono font-bold text-accent-bright tabular-nums">
                      {chartSvg.minV} → {chartSvg.maxV}
                      {unit}
                    </span>
                  </div>

                  <svg
                    viewBox={`0 0 ${chartSvg.W} ${chartSvg.H}`}
                    className="h-28 w-full overflow-visible"
                    role="img"
                    aria-label="График прогресса упражнения"
                  >
                    <defs>
                      <linearGradient id="ex-trend-grad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path d={chartSvg.areaPath} fill="url(#ex-trend-grad)" />
                    <path
                      d={chartSvg.linePath}
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {chartSvg.coords.map((pt, idx) => (
                      <circle
                        key={`${pt.date}-${idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={idx === chartSvg.coords.length - 1 ? 4.2 : 3}
                        fill={
                          idx === chartSvg.coords.length - 1
                            ? 'var(--accent-bright)'
                            : 'var(--bg-surface)'
                        }
                        stroke="var(--accent)"
                        strokeWidth="2"
                      />
                    ))}
                  </svg>

                  <div className="mt-1 flex justify-between font-mono text-[10px] text-ink-subtle tabular-nums">
                    <span>{formatShortDate(chartPoints[0].dateKey)}</span>
                    <span>{formatShortDate(chartPoints[chartPoints.length - 1].dateKey)}</span>
                  </div>
                </div>
              )}

              {/* Лента последних 8 сессий с RPE и дельтой к предыдущему разу */}
              <div>
                <p className="text-xs font-extrabold text-ink-muted">
                  Последние сессии ({Math.min(8, sessions.length)})
                </p>
                <ul className="mt-2 divide-y divide-line border-y border-line">
                  {sessions.slice(0, 8).map((s, idx) => {
                    const prev = sessions[idx + 1];
                    const delta = prev ? s.totalReps - prev.totalReps : null;
                    const isPr = prBestTotal && s.id === prBestTotal.id;
                    const effMeta = s.effort ? EFFORT_BADGE[s.effort] : null;

                    return (
                      <li key={s.id} className="py-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-extrabold text-ink tabular-nums">
                              {formatShortDate(s.dateKey)}
                            </span>
                            {isPr && (
                              <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-extrabold text-accent-on">
                                PR
                              </span>
                            )}
                            {effMeta && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${effMeta.cls}`}
                              >
                                {effMeta.label}
                              </span>
                            )}
                            {s.isDeload && (
                              <span className="text-[10.5px] font-bold text-water-bright">
                                разгр.
                              </span>
                            )}
                            {s.isRampUp && (
                              <span className="text-[10.5px] font-bold text-pause-bright">
                                вкат.
                              </span>
                            )}
                          </div>

                          {delta !== null && delta !== 0 && (
                            <span
                              className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-extrabold tabular-nums ${
                                delta > 0 ? 'text-sage' : 'text-water-bright'
                              }`}
                            >
                              {delta > 0 ? (
                                <TrendingUp className="h-3 w-3" />
                              ) : (
                                <TrendingDown className="h-3 w-3" />
                              )}
                              {delta > 0 ? `+${delta}` : delta}
                              {shown.isTimed ? 'с' : ''}
                            </span>
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-bold text-ink tabular-nums">
                            {s.setsLabel}
                          </span>
                          <span className="text-[11px] text-ink-muted">{s.load}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
