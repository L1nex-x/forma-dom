import { BedDouble, Dumbbell, Flame, Pill, TrendingUp, Utensils } from 'lucide-react';
import { memo } from 'react';
import { WaterDropIcon } from '../../design-system/WaterDropIcon';
import { formatSleepDuration, getSleepQualityMeta } from '../../utils/sleep';
import type { WeeklyRecapStats } from '../../utils/weeklyAnalytics';

interface WeeklyRecapCardProps {
  stats: WeeklyRecapStats;
  weekStreak: number;
  sickActive: boolean;
}

/**
 * Открытая недельная сводка за 7 дней (Концепт B «Спортивная типографика»):
 * — без 4 одинаковых серых коробок: открытая 2×2 матрица с 1px перекрестьем и крупными цифрами Oswald;
 * — открытая строка среднего сна под горизонтальной линией.
 */
export const WeeklyRecapCard = memo(function WeeklyRecapCard({
  stats,
  weekStreak,
  sickActive,
}: WeeklyRecapCardProps) {
  const deltaText =
    stats.weightDeltaKg === null
      ? '—'
      : stats.weightDeltaKg >= 0
        ? `+${stats.weightDeltaKg.toFixed(1).replace('.', ',')} кг`
        : `${stats.weightDeltaKg.toFixed(1).replace('.', ',')} кг`;

  const avgSleepQuality =
    stats.avgSleepMinutes !== null ? getSleepQualityMeta(stats.avgSleepMinutes) : null;

  return (
    <section className="card-contain">
      <div className="flex items-baseline justify-between gap-2 pb-3">
        <h2 className="font-display text-[22px] leading-none font-bold text-ink uppercase">
          За 7 дней
        </h2>
        <span
          className={`inline-flex items-center gap-1 metric-inline text-[12.5px] font-bold ${
            sickActive ? 'text-pause-bright' : 'text-accent-bright'
          }`}
        >
          <Flame className="h-3.5 w-3.5" />
          {weekStreak} {sickActive ? 'пауза' : 'нед.'}
        </span>
      </div>

      {/* Открытая 2×2 редакционная сетка через 1px перекрестье */}
      <div className="grid grid-cols-2 border-y border-line">
        <div className="border-r border-b border-line py-4 pr-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-ink-muted">Тренировки</span>
            <Dumbbell className="h-3.5 w-3.5 text-sage" />
          </div>
          <p className="mt-2 metric-display text-[36px] leading-none font-bold text-ink">
            {stats.workoutsCount}
          </p>
          <p className="mt-1.5 metric-inline text-[11.5px] text-ink-subtle">
            {stats.totalSets} подх. · {stats.totalReps} повт.
          </p>
        </div>

        <div className="border-b border-line py-4 pl-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-ink-muted">Питание</span>
            <Utensils className="h-3.5 w-3.5 text-accent-bright" />
          </div>
          <p className="mt-2 metric-display text-[36px] leading-none font-bold text-ink">
            {stats.avgKcal > 0 ? stats.avgKcal : '—'}
          </p>
          <p className="mt-1.5 metric-inline text-[11.5px] text-ink-subtle">
            {stats.avgProtein > 0 ? `Б ~${stats.avgProtein} г` : 'нет записей'}
          </p>
        </div>

        <div className="border-r border-line py-4 pr-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-ink-muted">Режим</span>
            <div className="flex items-center gap-1">
              <WaterDropIcon className="h-3.5 w-3.5 text-water" />
              <Pill className="h-3.5 w-3.5 text-creatine-bright" />
            </div>
          </div>
          <p className="mt-2 metric-display text-[28px] leading-none font-bold text-ink">
            {stats.waterGoalDays}/7 · {stats.creatineDays}/7
          </p>
          <p className="mt-1.5 text-[11.5px] text-ink-subtle">вода · креатин</p>
        </div>

        <div className="py-4 pl-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-ink-muted">Вес</span>
            <TrendingUp className="h-3.5 w-3.5 text-accent-bright" />
          </div>
          <p className="mt-2 metric-display text-[28px] leading-none font-bold text-ink">
            {deltaText}
          </p>
          <p className="mt-1.5 text-[11.5px] text-ink-subtle">цель +0,3–0,4</p>
        </div>
      </div>

      {/* Открытая строка среднего сна за неделю */}
      <div className="flex items-center justify-between gap-3 border-b border-line py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <BedDouble className="h-4.5 w-4.5 shrink-0 text-sleep-bright" />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-ink">Средний сон</p>
            <p className="metric-inline text-[11px] whitespace-nowrap text-ink-subtle">
              {stats.trackedSleepDays > 0 ? `${stats.trackedSleepDays} дн.` : 'нет записей'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-baseline gap-2.5">
          <span className="metric-display text-[24px] leading-none font-bold text-ink">
            {stats.avgSleepMinutes !== null
              ? formatSleepDuration(stats.avgSleepMinutes, true)
              : '—'}
          </span>
          {avgSleepQuality && (
            <span className={`text-[11.5px] font-semibold ${avgSleepQuality.textClass}`}>
              {avgSleepQuality.label}
            </span>
          )}
        </div>
      </div>
    </section>
  );
});
