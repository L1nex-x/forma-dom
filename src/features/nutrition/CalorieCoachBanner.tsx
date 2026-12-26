import {
  CheckCircle2,
  ChevronDown,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { memo, useState } from 'react';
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
 * Подробное обоснование раскрывается по тапу (progressive disclosure).
 */
export const CalorieCoachBanner = memo(function CalorieCoachBanner({
  insight,
  showCalmStatus = false,
  onApply,
  onDismiss,
}: CalorieCoachBannerProps) {
  const [detailOpen, setDetailOpen] = useState(false);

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
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setDetailOpen((v) => !v)}
            aria-expanded={detailOpen}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface text-accent-bright">
              {isAdd ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              )}
            </span>
            <p className="min-w-0 flex-1 truncate text-xs font-semibold text-ink">
              {insight.title}
            </p>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 text-ink-subtle transition-transform duration-150 ${
                detailOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-subtle hover:text-ink"
            aria-label="Скрыть подсказку коуча"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {detailOpen && (
          <p className="animate-reveal mt-2 text-[11.5px] leading-snug text-ink-muted">
            {insight.detail}
          </p>
        )}

        <button
          type="button"
          onClick={() => onApply(insight.deltaKcal, insight.deltaProtein, insight.detail)}
          className="btn-primary mt-2.5 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full px-4 font-display text-[14px] font-bold tracking-[0.02em] uppercase"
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
    <div className="rounded-2xl bg-surface px-3.5 py-2.5 text-xs">
      <button
        type="button"
        onClick={() => setDetailOpen((v) => !v)}
        aria-expanded={detailOpen}
        className="flex w-full items-center gap-2.5 text-left"
      >
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
            isPositive ? 'bg-sage-soft text-sage' : 'bg-accent-soft text-accent-bright'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
        </span>
        <p className="min-w-0 flex-1 truncate font-semibold text-ink">{insight.title}</p>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-ink-subtle transition-transform duration-150 ${
            detailOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
      {detailOpen && (
        <p className="animate-reveal mt-2 pl-9 text-[11px] leading-snug text-ink-muted">
          {insight.detail}
        </p>
      )}
    </div>
  );
});
