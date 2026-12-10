import { Pencil, Target, TrendingUp } from 'lucide-react';
import { memo } from 'react';
import type { UserProfile } from '../../types/app';
import { formatShortDate } from '../../utils/dates';

interface ProfilePassportCardProps {
  profile: UserProfile;
  currentWeightKg: number;
  onEditProfile: () => void;
}

/**
 * Карточка-паспорт прогресса «Точка А → Цель»:
 * стартовые параметры, визуальная шкала пути к целевому коридору веса и ориентиры КБЖУ.
 */
export const ProfilePassportCard = memo(function ProfilePassportCard({
  profile,
  currentWeightKg,
  onEditProfile,
}: ProfilePassportCardProps) {
  const start = profile.startWeightKg;
  const targetMin = profile.targetWeightMin;
  const targetMax = Math.max(targetMin, profile.targetWeightMax);
  const deltaKg = Math.round((currentWeightKg - start) * 10) / 10;

  // Считаем процент пути к нижней границе цели (например, 58.5 → 62.0 = 3.5 кг пути)
  const totalSpan = Math.max(0.5, targetMin - start);
  const progressRatio = Math.max(0, Math.min(1, (currentWeightKg - start) / totalSpan));
  const progressPct = Math.round(progressRatio * 100);

  // Позиция на полной шкале от start до targetMax
  const fullTrackMax = Math.max(targetMax, currentWeightKg, start + 1);
  const fullTrackSpan = Math.max(1, fullTrackMax - start);
  const currentPosPct = Math.max(
    0,
    Math.min(100, ((currentWeightKg - start) / fullTrackSpan) * 100),
  );
  const goalStartPct = Math.max(0, Math.min(100, ((targetMin - start) / fullTrackSpan) * 100));
  const goalWidthPct = Math.max(8, ((targetMax - targetMin) / fullTrackSpan) * 100);

  const inGoalRange = currentWeightKg >= targetMin && currentWeightKg <= targetMax;

  return (
    <section className="card-contain rounded-[26px] bg-surface p-5">
      {/* Верхняя строка: заголовок, цель и кнопка редактирования */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold tracking-wider text-ink-subtle uppercase">
              Мои показатели
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[10.5px] font-bold text-accent-bright">
              <Target className="h-3 w-3" />
              {profile.goalTitle}
            </span>
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11.5px] text-ink-muted tabular-nums">
            <span className="whitespace-nowrap">
              {profile.age} лет · {profile.heightCm.toFixed(1).replace('.', ',')} см
            </span>
            <span className="text-ink-subtle">·</span>
            <span className="whitespace-nowrap">старт {formatShortDate(profile.startDateKey)}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onEditProfile}
          className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-surface-raised px-3 text-[11px] font-bold text-ink-muted hover:text-ink active:scale-[0.95]"
          aria-label="Редактировать мои показатели"
        >
          <Pencil className="h-3.5 w-3.5" />
          <span className="hidden min-[360px]:inline">Изм.</span>
        </button>
      </div>

      {/* Текущий вес + дельта + процент пути */}
      <div className="mt-4 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <span className="block text-[11px] font-semibold text-ink-subtle">Сейчас</span>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
            <span className="font-mono text-[26px] leading-none font-extrabold tracking-tight text-ink tabular-nums min-[380px]:text-[30px]">
              {currentWeightKg.toFixed(1).replace('.', ',')}
            </span>
            <span className="text-xs font-bold text-ink-muted">кг</span>
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-mono text-[10.5px] font-extrabold whitespace-nowrap tabular-nums ${
                deltaKg > 0
                  ? 'bg-sage-soft text-sage'
                  : deltaKg < 0
                    ? 'bg-terracotta-soft text-terracotta'
                    : 'bg-surface-raised text-ink-muted'
              }`}
            >
              {deltaKg > 0 && <TrendingUp className="h-3 w-3" />}
              {deltaKg >= 0
                ? `+${deltaKg.toFixed(1).replace('.', ',')}`
                : deltaKg.toFixed(1).replace('.', ',')}{' '}
              кг
            </span>
          </div>
        </div>

        <div className="shrink-0 text-right">
          <span className="block font-mono text-sm font-extrabold whitespace-nowrap text-accent-bright tabular-nums">
            {inGoalRange ? 'В цели' : `${progressPct}% пути`}
          </span>
          <span className="block font-mono text-[10.5px] whitespace-nowrap text-ink-subtle">
            {profile.weeklyRateLabel}
          </span>
        </div>
      </div>

      {/* Визуальная шкала «Старт → Сейчас → Цель 62–64 кг» */}
      <div className="mt-4">
        <div className="relative h-3 w-full overflow-hidden rounded-full bg-surface-raised">
          {/* Коридор цели (62–64 кг) */}
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 rounded-full bg-sage/25"
            style={{
              left: `${goalStartPct}%`,
              width: `${Math.min(100 - goalStartPct, goalWidthPct)}%`,
            }}
          />
          {/* Заполнение прогресса */}
          <span
            aria-hidden="true"
            className="block h-full w-full origin-left rounded-full bg-accent transition-transform duration-300"
            style={{ transform: `scaleX(${Math.max(0.03, currentPosPct / 100)})` }}
          />
        </div>

        <div className="mt-2 flex items-center justify-between font-mono text-[11px] tabular-nums">
          <span className="text-ink-subtle">
            Старт <strong className="text-ink-muted">{start.toFixed(1).replace('.', ',')}</strong>
          </span>
          <span className="text-sage">
            Цель{' '}
            <strong>
              {targetMin}–{targetMax} кг
            </strong>
          </span>
        </div>
      </div>

      {/* Компактная полоса дневных ориентиров КБЖУ, воды и креатина */}
      <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-surface-raised/70 p-2.5 text-center font-mono tabular-nums">
        <div className="min-w-0">
          <span className="block text-xs font-extrabold text-ink">
            {profile.kcalMin}–{profile.kcalMax}
          </span>
          <span className="block text-[10px] text-ink-subtle">ккал / день</span>
        </div>
        <div className="min-w-0 border-x border-line">
          <span className="block text-xs font-extrabold text-accent-bright">
            {profile.proteinMin}–{profile.proteinMax} г
          </span>
          <span className="block text-[10px] text-ink-subtle">
            Б · Ж {profile.fatMin}–{profile.fatMax}
          </span>
        </div>
        <div className="min-w-0">
          <span className="block text-xs font-extrabold text-steel">
            {profile.waterLiters.toFixed(1).replace('.', ',')} л · {profile.creatineGrams} г
          </span>
          <span className="block text-[10px] text-ink-subtle">вода · креатин</span>
        </div>
      </div>
    </section>
  );
});
