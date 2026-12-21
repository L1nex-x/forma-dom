import { CheckCircle2, SlidersHorizontal, TrendingDown, TrendingUp, X } from 'lucide-react';
import { memo } from 'react';
import type { CalorieCoachInsight } from '../../utils/calorieCoach';

interface CalorieCoachBannerProps {
  insight: CalorieCoachInsight;
  /** Показывать спокойный информационный статус даже если правка сейчас не требуется */
  showCalmStatus?: boolean;
  onApply: (deltaKcal: number, deltaProtein: number, reason: string) => void;
  onDismiss: () => void;
}

/**
 * Компактная плашка адаптивного коуча калорий и веса (MacroFactor / Happy Scale).
 * Вмешивается в цель только по 10–14-дневному EWMA-тренду и применяется в 1 тап.
 */
export const CalorieCoachBanner = memo(function CalorieCoachBanner({
  insight,
  showCalmStatus = false,
  onApply,
  onDismiss,
}: CalorieCoachBannerProps) {
  if (insight.actionable && !insight.dismissedToday) {
    const isAdd = insight.deltaKcal > 0;
    const sign = isAdd ? '+' : '−';
    const absKcal = Math.abs(insight.deltaKcal);
    const btnLabel =
      insight.deltaProtein > 0
        ? `Применить ${sign}${absKcal} ккал · +${insight.deltaProtein} г Б`
        : `Применить ${sign}${absKcal} ккал`;

    return (
      <div className="animate-reveal rounded-[22px] bg-accent-soft px-3.5 py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface text-accent-bright">
              {isAdd ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink">{insight.title}</p>
              <p className="mt-0.5 text-[11.5px] leading-snug text-ink-muted">{insight.detail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-subtle hover:text-ink"
            aria-label="Скрыть подсказку коуча"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onApply(insight.deltaKcal, insight.deltaProtein, insight.detail)}
          className="btn-primary mt-2.5 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-semibold text-accent-on"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {btnLabel}
        </button>
      </div>
    );
  }

  if (!showCalmStatus || insight.status === 'insufficient') {
    return null;
  }

  const isPositive = insight.status === 'optimal' || insight.status === 'target-reached';

  return (
    <div className="flex items-center gap-2.5 rounded-2xl bg-surface px-3.5 py-2.5 text-xs">
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
          isPositive ? 'bg-sage-soft text-sage' : 'bg-accent-soft text-accent-bright'
        }`}
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0">
        <p className="font-semibold text-ink">{insight.title}</p>
        <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">{insight.detail}</p>
      </div>
    </div>
  );
});
