import { Award, Pencil, TrendingUp } from 'lucide-react';
import { memo, useMemo } from 'react';
import { RollingNumber } from '../../design-system/RollingNumber';
import type { UserProfile } from '../../types/app';
import { analyzeAthleticBackground } from '../../utils/athleticBackgroundEngine';
import { formatShortDate } from '../../utils/dates';

interface ProfilePassportCardProps {
  profile: UserProfile;
  currentWeightKg: number;
  onEditProfile: () => void;
}

/**
 * Full-bleed Паспорт формы v3.0 (Flighty + WHOOP):
 * без внешней коробки и вложенных рамок — гигантский вес, шкала пути и ориентиры через hairlines.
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

  const totalSpan = Math.max(0.5, targetMin - start);
  const progressRatio = Math.max(0, Math.min(1, (currentWeightKg - start) / totalSpan));
  const progressPct = Math.round(progressRatio * 100);

  const fullTrackMax = Math.max(targetMax, currentWeightKg, start + 1);
  const fullTrackSpan = Math.max(1, fullTrackMax - start);
  const currentPosPct = Math.max(
    0,
    Math.min(100, ((currentWeightKg - start) / fullTrackSpan) * 100),
  );
  const goalStartPct = Math.max(0, Math.min(100, ((targetMin - start) / fullTrackSpan) * 100));
  const goalWidthPct = Math.max(8, ((targetMax - targetMin) / fullTrackSpan) * 100);

  const inGoalRange = currentWeightKg >= targetMin && currentWeightKg <= targetMax;
  const bg = useMemo(() => analyzeAthleticBackground(profile), [profile]);

  return (
    <section className="pb-5">
      {/* Верхняя строка: профиль и 1-тап переход в Профиль тела */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={onEditProfile}
          className="min-w-0 flex-1 text-left transition-transform duration-100 active:scale-[0.99]"
        >
          <p className="text-[13px] font-bold text-accent-bright">{profile.goalTitle}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 metric-inline text-[11.5px] text-ink-muted">
            <span className="whitespace-nowrap">
              {profile.age} лет · {profile.heightCm.toFixed(1).replace('.', ',')} см
            </span>
            <span className="text-ink-subtle">·</span>
            <span className="whitespace-nowrap">
              {profile.workoutsPerWeek ?? 4} тр./нед · старт {formatShortDate(profile.startDateKey)}
            </span>
          </p>
          {bg.summaryBadge && (
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-[10.5px] font-bold text-ink">
              <Award className="h-3 w-3 shrink-0 text-accent-bright" />
              {bg.summaryBadge}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onEditProfile}
          className="btn-subtle flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-surface px-3 text-[11px] font-bold text-ink-muted hover:text-ink"
          aria-label="Открыть профиль тела и спортивный опыт"
        >
          <Pencil className="h-3.5 w-3.5" />
          <span className="hidden min-[360px]:inline">Профиль</span>
        </button>
      </div>

      {/* Гигантский текущий вес + дельта + процент пути */}
      <div className="mt-4 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2">
            <RollingNumber
              value={currentWeightKg}
              decimals={1}
              className="metric-display text-[44px] leading-none font-bold text-ink"
            />
            <span className="text-sm font-medium text-ink-muted">кг</span>
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-2.5 py-0.5 metric-inline text-[11px] font-semibold whitespace-nowrap ${
                deltaKg > 0
                  ? 'bg-sage-soft text-sage'
                  : deltaKg < 0
                    ? 'bg-terracotta-soft text-terracotta'
                    : 'bg-surface text-ink-muted'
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
          <span className="block metric-inline text-base font-semibold whitespace-nowrap text-accent-bright">
            {inGoalRange ? 'В цели!' : `${progressPct}% пути`}
          </span>
          <span className="block metric-inline text-[10.5px] whitespace-nowrap text-ink-subtle">
            {profile.weeklyRateLabel}
          </span>
        </div>
      </div>

      {/* Визуальная шкала «Старт → Сейчас → Цель 62–64 кг» */}
      <div className="mt-4">
        <div className="relative h-3 w-full overflow-hidden rounded-full bg-surface-raised">
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 rounded-full bg-sage/28"
            style={{
              left: `${goalStartPct}%`,
              width: `${Math.min(100 - goalStartPct, goalWidthPct)}%`,
            }}
          />
          <span
            aria-hidden="true"
            className="bar-scale-smooth block h-full w-full rounded-full bg-accent"
            style={{ transform: `scaleX(${Math.max(0.03, currentPosPct / 100)})` }}
          />
        </div>

        <div className="mt-2 flex items-center justify-between metric-inline text-[11px]">
          <span className="text-ink-subtle">
            Старт <strong className="text-ink">{start.toFixed(1).replace('.', ',')} кг</strong>
          </span>
          <span className="text-sage">
            Цель{' '}
            <strong>
              {targetMin}–{targetMax} кг
            </strong>
          </span>
        </div>
      </div>

      {/* 3 ориентира через шёпотные вертикальные hairlines (Linear / WHOOP style, без коробки) */}
      <div className="mt-4 grid grid-cols-3 divide-x divide-line border-y border-line py-3 text-center metric-inline">
        <div className="min-w-0 px-1">
          <span className="block text-xs font-semibold text-ink">
            {profile.kcalMin}–{profile.kcalMax}
          </span>
          <span className="mt-0.5 block text-[10.5px] text-ink-subtle">ккал / день</span>
        </div>
        <div className="min-w-0 px-1">
          <span className="block text-xs font-semibold text-accent-bright">
            {profile.proteinMin}–{profile.proteinMax} г
          </span>
          <span className="mt-0.5 block text-[10.5px] text-ink-subtle">
            Б · Ж {profile.fatMin}–{profile.fatMax}
          </span>
        </div>
        <div className="min-w-0 px-1">
          <span className="block text-xs font-semibold text-water-bright">
            {profile.waterLiters.toFixed(1).replace('.', ',')} л · {profile.creatineGrams} г
          </span>
          <span className="mt-0.5 block text-[10.5px] whitespace-nowrap text-ink-subtle">
            вода · креатин
          </span>
        </div>
      </div>
    </section>
  );
});
