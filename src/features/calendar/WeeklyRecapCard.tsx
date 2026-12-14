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
        <h2 className="font-display text-lg font-extrabold text-ink">Итоги за 7 дней</h2>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[11px] font-extrabold tabular-nums ${
            sickActive ? 'bg-pause-soft text-pause-bright' : 'bg-accent-soft text-accent-bright'
          }`}
        >
          <Flame className="h-3 w-3" />
          {weekStreak} {sickActive ? 'пауза' : 'нед.'}
        </span>
      </div>

      {/* 2×2 чистая сетка ключевых метрик недели */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-[22px] bg-surface p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-ink-muted">Тренировки</span>
            <Dumbbell className="h-3.5 w-3.5 text-sage" />
          </div>
          <p className="mt-1.5 font-mono text-2xl leading-none font-extrabold text-ink tabular-nums">
            {stats.workoutsCount}
          </p>
          <p className="mt-1 font-mono text-[10.5px] text-ink-subtle tabular-nums">
            {stats.totalSets} подх. · {stats.totalReps} повт.
          </p>
        </div>

        <div className="rounded-[22px] bg-surface p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-ink-muted">Питание / день</span>
            <Utensils className="h-3.5 w-3.5 text-accent-bright" />
          </div>
          <p className="mt-1.5 font-mono text-2xl leading-none font-extrabold text-ink tabular-nums">
            {stats.avgKcal > 0 ? stats.avgKcal : '—'}
          </p>
          <p className="mt-1 font-mono text-[10.5px] text-ink-subtle tabular-nums">
            {stats.avgProtein > 0 ? `Б ~${stats.avgProtein} г` : 'нет записей'}
          </p>
        </div>

        <div className="rounded-[22px] bg-surface p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-ink-muted">Режим</span>
            <div className="flex items-center gap-1">
              <Droplets className="h-3.5 w-3.5 text-water" />
              <Pill className="h-3.5 w-3.5 text-creatine-bright" />
            </div>
          </div>
          <p className="mt-1.5 font-mono text-lg leading-none font-extrabold text-ink tabular-nums">
            {stats.waterGoalDays}/7 · {stats.creatineDays}/7
          </p>
          <p className="mt-1.5 text-[10.5px] text-ink-subtle">вода · креатин</p>
        </div>

        <div className="rounded-[22px] bg-surface p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-ink-muted">Вес за неделю</span>
            <TrendingUp className="h-3.5 w-3.5 text-accent-bright" />
          </div>
          <p className="mt-1.5 font-mono text-xl leading-none font-extrabold text-ink tabular-nums">
            {deltaText}
          </p>
          <p className="mt-1.5 text-[10.5px] text-ink-subtle">ориентир +0,3–0,4</p>
        </div>
      </div>

      {/* Полоса средней длительности сна за неделю */}
      <div className="flex items-center justify-between gap-3 rounded-[22px] bg-surface px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sleep-soft text-sleep-bright">
            <BedDouble className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-ink">Средний сон за неделю</p>
            <p className="font-mono text-[10.5px] whitespace-nowrap text-ink-subtle tabular-nums">
              {stats.trackedSleepDays > 0
                ? `${stats.trackedSleepDays} дн. · норма 7–9 ч`
                : 'запиши сон на «Сегодня»'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="font-mono text-base font-extrabold text-ink tabular-nums">
            {stats.avgSleepMinutes !== null
              ? formatSleepDuration(stats.avgSleepMinutes, true)
              : '—'}
          </span>
          {avgSleepQuality && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${avgSleepQuality.badgeClass}`}
            >
              {avgSleepQuality.label}
            </span>
          )}
        </div>
      </div>
    </section>
  );
});
