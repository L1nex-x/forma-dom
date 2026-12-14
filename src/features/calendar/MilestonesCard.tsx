import { memo } from 'react';
import { formatShortDate } from '../../utils/dates';
import type { DevelopmentMilestone, MilestoneKind } from '../../utils/milestones';

interface MilestonesCardProps {
  milestones: DevelopmentMilestone[];
}

const DOT_STYLES: Record<MilestoneKind, string> = {
  'level-up': 'bg-accent',
  pr: 'bg-sage',
  weight: 'bg-water-bright',
  streak: 'bg-creatine-bright',
  workouts: 'bg-ink',
};

/**
 * Лаконичная хронологическая лента ключевых вех развития (без мультяшных кубков).
 */
export const MilestonesCard = memo(function MilestonesCard({ milestones }: MilestonesCardProps) {
  if (milestones.length === 0) return null;

  return (
    <section className="card-contain border-t border-line pt-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold text-ink">Вехи развития</h2>
        <span className="font-mono text-[11px] font-semibold text-ink-subtle tabular-nums">
          {milestones.length}
        </span>
      </div>

      <ol className="relative mt-3.5 space-y-3 pl-5">
        <span
          aria-hidden="true"
          className="absolute top-1.5 bottom-1.5 left-[5px] w-px bg-line-strong"
        />
        {milestones.slice(0, 8).map((item) => (
          <li key={item.id} className="relative flex items-start justify-between gap-3">
            <span
              aria-hidden="true"
              className={`absolute top-1.5 -left-5 h-2.5 w-2.5 rounded-full ring-2 ring-canvas ${
                DOT_STYLES[item.kind]
              }`}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] leading-snug font-extrabold text-ink">{item.title}</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">{item.detail}</p>
            </div>
            <span className="shrink-0 font-mono text-[10.5px] font-semibold text-ink-subtle tabular-nums">
              {formatShortDate(item.dateKey)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
});
