import { Award, Layers } from 'lucide-react';
import { memo } from 'react';
import { MUSCLE_GROUP_LABELS } from '../../data/exercises';
import { formatShortDate } from '../../utils/dates';
import type { ExercisePrSummary, MuscleVolumeRow } from '../../utils/weeklyAnalytics';

interface MuscleVolumeCardProps {
  rows: MuscleVolumeRow[];
  prs: ExercisePrSummary[];
}

/**
 * Карта недельного объёма по 7 мышечным группам (Hevy / Fitbod) + блок личных рекордов PR.
 */
export const MuscleVolumeCard = memo(function MuscleVolumeCard({
  rows,
  prs,
}: MuscleVolumeCardProps) {
  const totalSets = rows.reduce((sum, r) => sum + r.sets, 0);

  return (
    <div className="space-y-6">
      {/* 1. Объём рабочих подходов по мышцам за 7 дней — открытый редакционный список */}
      <section className="card-contain space-y-3.5 border-t border-line pt-5">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-accent-bright" />
            <h2 className="font-display text-[22px] leading-none font-bold text-ink uppercase">
              Мышцы за 7 дней
            </h2>
          </div>
          <span className="metric-display text-[18px] font-bold text-ink">{totalSets} подх.</span>
        </div>

        <div className="space-y-3 pt-1">
          {rows.map((row) => {
            const fillRatio = Math.min(1, row.sets / Math.max(1, row.targetMax));
            const barClass =
              row.status === 'high'
                ? 'bg-accent'
                : row.status === 'optimal'
                  ? 'bg-sage'
                  : row.sets > 0
                    ? 'bg-accent-bright'
                    : 'bg-line';

            return (
              <div key={row.group} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-semibold text-ink">{MUSCLE_GROUP_LABELS[row.group]}</span>
                  <div className="flex items-baseline gap-1.5 metric-inline">
                    <span
                      className={`font-bold ${
                        row.status === 'optimal'
                          ? 'text-sage'
                          : row.sets > 0
                            ? 'text-accent-bright'
                            : 'text-ink-subtle'
                      }`}
                    >
                      {row.sets}
                    </span>
                    <span className="text-[11px] text-ink-subtle">
                      / {row.targetMin}–{row.targetMax}
                    </span>
                  </div>
                </div>
                <div className="h-[3px] overflow-hidden rounded-full bg-line">
                  <div
                    className={`bar-scale-smooth h-full w-full rounded-full ${barClass}`}
                    style={{ transform: `scaleX(${Math.max(row.sets > 0 ? 0.05 : 0, fillRatio)})` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Личные рекорды (PR) */}
      <section className="card-contain space-y-3 border-t border-line pt-5">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-accent-bright" />
          <h2 className="font-display text-[22px] leading-none font-bold text-ink uppercase">
            Личные рекорды
          </h2>
        </div>

        {prs.length > 0 ? (
          <ul className="divide-y divide-line border-y border-line">
            {prs.map((pr) => (
              <li
                key={pr.exerciseId}
                className="flex items-center justify-between gap-2.5 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-ink">{pr.exerciseName}</p>
                  <p className="mt-0.5 text-[11px] text-ink-subtle">
                    {MUSCLE_GROUP_LABELS[pr.group]} · {pr.load} · {formatShortDate(pr.dateKey)}
                  </p>
                </div>
                <div className="shrink-0 text-right metric-inline">
                  <p className="text-sm font-semibold text-accent-bright">
                    {pr.bestTotal}
                    {pr.isTimed ? 'с' : ''}
                  </p>
                  <p className="text-[10px] text-ink-subtle">
                    макс. сет {pr.bestSingleSet}
                    {pr.isTimed ? 'с' : ''}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-ink-muted">Появятся после первой тренировки.</p>
        )}
      </section>
    </div>
  );
});
