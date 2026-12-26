import { Activity, ArrowUpRight, BatteryCharging, ChevronDown, TrendingUp, X } from 'lucide-react';
import { memo, useState } from 'react';
import type { BodyDevelopmentReport } from '../../utils/progressionEngine';

interface BodyDevelopmentCardProps {
  report: BodyDevelopmentReport;
  onToggleDeload: (active: boolean) => void;
  onDismissDeload: () => void;
}

const TONE_BADGE_CLASSES = {
  optimal: 'bg-sage-soft text-sage',
  caution: 'bg-accent-soft text-accent-bright',
  recovery: 'bg-pause-soft text-pause-bright',
  deload: 'bg-water-soft text-water-bright',
} as const;

/**
 * Сводка «Развитие тела» (WHOOP + Fitbod + Hevy):
 * — статус адаптации организма (сон / мягкий вход / авто-разгрузка);
 * — индекс развития 7 мышечных групп (без коробок внутри коробок);
 * — 1–3 ближайших прорыва до нового уровня или усложнения.
 */
export const BodyDevelopmentCard = memo(function BodyDevelopmentCard({
  report,
  onToggleDeload,
  onDismissDeload,
}: BodyDevelopmentCardProps) {
  const { adaptation, muscles, breakthroughs } = report;
  const [statusOpen, setStatusOpen] = useState(false);

  return (
    <section className="card-contain space-y-4 border-t border-line pt-5">
      {/* Шапка + статус адаптации (подробное пояснение — по тапу на бейдж) */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-[22px] leading-none font-bold text-ink uppercase">
              Развитие тела
            </h2>
            <button
              type="button"
              onClick={() => setStatusOpen((v) => !v)}
              aria-expanded={statusOpen}
              className={`pressable inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                TONE_BADGE_CLASSES[adaptation.tone]
              }`}
            >
              <Activity className="h-3 w-3" />
              {adaptation.shortBadge}
              <ChevronDown
                className={`h-3 w-3 transition-transform duration-150 ${
                  statusOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
          {statusOpen && adaptation.headline && (
            <p className="animate-reveal mt-1.5 text-xs leading-snug text-ink-muted">
              {adaptation.headline}
            </p>
          )}
        </div>

        <div className="shrink-0 text-right">
          <p className="metric-display text-[24px] leading-none font-bold text-accent-bright">
            Ур. {report.overallLevel}
          </p>
          <p className="mt-1 metric-inline text-[10.5px] font-semibold text-ink-subtle">
            {report.overallProgressPct}% индекса
          </p>
        </div>
      </div>

      {/* Плашка авто-разгрузки (если рекомендована или включена) */}
      {(adaptation.deloadSuggested || adaptation.deloadActive) && (
        <div
          className={`rounded-2xl px-3.5 py-3 ${
            adaptation.deloadActive ? 'bg-water-soft' : 'bg-accent-soft'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2">
              <BatteryCharging
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  adaptation.deloadActive ? 'text-water-bright' : 'text-accent-bright'
                }`}
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">
                  {adaptation.deloadActive
                    ? 'Разгрузка активна (−30% объёма)'
                    : 'Рекомендуется разгрузочная сессия'}
                </p>
                {adaptation.deloadReason && (
                  <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                    {adaptation.deloadReason}
                  </p>
                )}
              </div>
            </div>
            {!adaptation.deloadActive && (
              <button
                type="button"
                onClick={onDismissDeload}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-subtle hover:text-ink"
                aria-label="Скрыть предложение разгрузки"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onToggleDeload(!adaptation.deloadActive)}
            className={`mt-2.5 flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold ${
              adaptation.deloadActive ? 'btn-secondary' : 'btn-primary'
            }`}
          >
            {adaptation.deloadActive ? 'Отключить разгрузку' : 'Включить разгрузку'}
          </button>
        </div>
      )}

      {/* Индекс развития 7 групп мышц */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        {muscles.map((m) => (
          <div key={m.group} className="min-w-0 space-y-1">
            <div className="flex items-baseline justify-between gap-1">
              <span className="truncate text-xs font-bold text-ink">{m.label}</span>
              <span className="shrink-0 metric-inline text-[10.5px] font-bold text-ink-muted">
                Ур. {m.level}
              </span>
            </div>
            <div className="h-[3px] overflow-hidden rounded-full bg-line">
              <div
                className={`bar-scale-smooth h-full w-full rounded-full ${
                  m.level >= 4 ? 'bg-sage' : m.progressPct > 0 ? 'bg-accent' : 'bg-ink-subtle/30'
                }`}
                style={{ transform: `scaleX(${Math.max(0.06, m.progressPct / 100)})` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Ближайшие прорывы (1–3 упражнения в одном шаге от апгрейда) */}
      {breakthroughs.length > 0 && (
        <div className="space-y-2 border-t border-line pt-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
              <TrendingUp className="h-3.5 w-3.5 text-accent-bright" />
              Ближайшие прорывы
            </p>
            {report.totalLevelUps > 0 && (
              <span className="metric-inline text-[10.5px] font-bold text-sage">
                Апгрейдов: {report.totalLevelUps}
              </span>
            )}
          </div>

          <ul className="divide-y divide-line">
            {breakthroughs.map((item) => (
              <li
                key={item.exerciseId}
                className="flex items-center justify-between gap-2.5 py-2.5 first:pt-1 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink">{item.exerciseName}</p>
                  <p className="mt-0.5 truncate text-[11px] font-semibold text-ink-muted">
                    {item.nextLabel}
                  </p>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${
                    item.action === 'level-up'
                      ? 'bg-accent text-accent-on'
                      : 'bg-accent-soft text-accent-bright'
                  }`}
                >
                  {item.badge}
                  <ArrowUpRight className="h-3 w-3" />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
});
