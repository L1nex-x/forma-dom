import { BedDouble, Droplets, Dumbbell, Flame, Pill, TrendingUp, Utensils } from 'lucide-react';
import { memo } from 'react';
import { formatSleepDuration, getSleepQualityMeta } from '../../utils/sleep';
import type { WeeklyRecapStats } from '../../utils/weeklyAnalytics';

interface WeeklyRecapCardProps {
  stats: WeeklyRecapStats;
  weekStreak: number;
  sickActive: boolean;
}

/**
 * Компактная недельная сводка за последние 7 дней (Weekly Recap в духе WHOOP / Gentler Streak):
 * тренировки, среднее питание, режим воды/добавок, вес и средняя длительность сна.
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
    <section className="card-contain space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-ink">Итоги за 7 дней</h2>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 metric-inline text-[11px] font-semibold ${
            sickActive ? 'bg-pause-soft text-pause-bright' : 'bg-accent-soft text-accent-bright'
          }`}
        >
          <Flame className="h-3 w-3" />
          {weekStreak} {sickActive ? 'пауза' : 'нед.'}
        </span>
      </div>

      {/* 2×2 чистая сетка ключевых метрик недели */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="surface-card rounded-[20px] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-ink-muted">Тренировки</span>
            <Dumbbell className="h-3.5 w-3.5 text-sage" />
          </div>
          <p className="mt-1.5 metric-display text-2xl leading-none font-bold text-ink">
            {stats.workoutsCount}
          </p>
          <p className="mt-1 metric-inline text-[11px] text-ink-subtle">
            {stats.totalSets} подх. · {stats.totalReps} повт.
          </p>
        </div>

        <div className="surface-card rounded-[20px] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-ink-muted">Питание / день</span>
            <Utensils className="h-3.5 w-3.5 text-accent-bright" />
          </div>
          <p className="mt-1.5 metric-display text-2xl leading-none font-bold text-ink">
            {stats.avgKcal > 0 ? stats.avgKcal : '—'}
          </p>
          <p className="mt-1 metric-inline text-[11px] text-ink-subtle">
            {stats.avgProtein > 0 ? `Б ~${stats.avgProtein} г` : 'нет записей'}
          </p>
        </div>

        <div className="surface-card rounded-[20px] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-ink-muted">Режим</span>
            <div className="flex items-center gap-1">
              <Droplets className="h-3.5 w-3.5 text-water" />
              <Pill className="h-3.5 w-3.5 text-creatine-bright" />
            </div>
          </div>
          <p className="mt-1.5 metric-display text-lg leading-none font-bold text-ink">
            {stats.waterGoalDays}/7 · {stats.creatineDays}/7
          </p>
          <p className="mt-1.5 text-[11px] text-ink-subtle">вода · креатин</p>
        </div>

        <div className="surface-card rounded-[20px] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-ink-muted">Вес за неделю</span>
            <TrendingUp className="h-3.5 w-3.5 text-accent-bright" />
          </div>
          <p className="mt-1.5 metric-display text-xl leading-none font-bold text-ink">
            {deltaText}
          </p>
          <p className="mt-1.5 text-[11px] text-ink-subtle">ориентир +0,3–0,4</p>
        </div>
      </div>

      {/* Полоса средней длительности сна за неделю */}
      <div className="surface-card flex items-center justify-between gap-3 rounded-[20px] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sleep-soft text-sleep-bright">
            <BedDouble className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">Средний сон за неделю</p>
            <p className="metric-inline text-[10.5px] whitespace-nowrap text-ink-subtle">
              {stats.trackedSleepDays > 0
                ? `${stats.trackedSleepDays} дн. · норма 7–9 ч`
                : 'запиши сон на «Сегодня»'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="metric-inline text-base font-semibold text-ink">
            {stats.avgSleepMinutes !== null
              ? formatSleepDuration(stats.avgSleepMinutes, true)
              : '—'}
          </span>
          {avgSleepQuality && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${avgSleepQuality.badgeClass}`}
            >
              {avgSleepQuality.label}
            </span>
          )}
        </div>
      </div>
    </section>
  );
});
