import {
  ChevronDown,
  Clock,
  Compass,
  Dumbbell,
  Pill,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { computeGearRecommendations } from '../../utils/gearAdvisor';
import { computeSupplementAdvice } from '../../utils/supplementAdvisor';

interface RecommendationsCardProps {
  onOpenSupplements?: () => void;
}

/**
 * Компактная карточка «Под твою цель» на вкладке Прогресс:
 * — вкладка «Инвентарь»: 2–3 приоритетные покупки под цель и пробелы в мышцах;
 * — вкладка «Добавки»: доказательные рекомендации с протоколом «Как пить» и защитой < 18 лет.
 */
export const RecommendationsCard = memo(function RecommendationsCard({
  onOpenSupplements,
}: RecommendationsCardProps) {
  const { state, todayKey, toggleSupplementEnabled } = useApp();
  const [tab, setTab] = useState<'gear' | 'supplements'>('gear');
  const [openProtocolId, setOpenProtocolId] = useState<string | null>(null);
  const [openGearId, setOpenGearId] = useState<string | null>(null);

  const gearRecs = useMemo(() => computeGearRecommendations(state), [state]);
  const suppReport = useMemo(() => computeSupplementAdvice(state, todayKey), [state, todayKey]);

  return (
    <section className="card-contain space-y-3.5 border-t border-line pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Compass className="h-4 w-4 shrink-0 text-accent-bright" />
          <h2 className="font-display text-[22px] leading-none font-bold text-ink uppercase">
            Советы
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('gear')}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold ${
              tab === 'gear'
                ? 'btn-primary bg-accent text-accent-on'
                : 'btn-outline text-ink-muted hover:text-ink'
            }`}
          >
            <Dumbbell className="h-3 w-3" />
            Инвентарь
          </button>
          <button
            type="button"
            onClick={() => setTab('supplements')}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold ${
              tab === 'supplements'
                ? 'btn-primary bg-accent text-accent-on'
                : 'btn-outline text-ink-muted hover:text-ink'
            }`}
          >
            <Pill className="h-3 w-3" />
            Добавки
          </button>
        </div>
      </div>

      {tab === 'gear' ? (
        <div className="space-y-2">
          {gearRecs.length === 0 ? (
            <p className="rounded-2xl bg-surface-raised/65 px-3.5 py-3 text-xs text-ink-muted">
              База закрыта под текущую цель.
            </p>
          ) : (
            gearRecs.map((rec) => {
              const expanded = openGearId === rec.id;
              return (
                <div key={rec.id} className="rounded-2xl bg-surface-raised/65 p-3">
                  <button
                    type="button"
                    onClick={() => setOpenGearId((prev) => (prev === rec.id ? null : rec.id))}
                    aria-expanded={expanded}
                    className="flex w-full items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            rec.priority === 'top'
                              ? 'bg-accent-soft text-accent-bright'
                              : 'bg-surface text-ink-muted'
                          }`}
                        >
                          <ShoppingBag className="h-2.5 w-2.5" />
                          {rec.priorityLabel}
                        </span>
                        <span className="metric-inline text-[11px] font-bold text-accent-bright">
                          {rec.recommendedSpec}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-ink">{rec.title}</p>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-ink-subtle transition-transform duration-150 ${
                        expanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {expanded && (
                    <div className="animate-reveal mt-2 border-t border-line pt-2">
                      <p className="text-[11.5px] leading-snug text-ink-muted">{rec.why}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {rec.unlocks.map((exName) => (
                          <span
                            key={exName}
                            className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-ink-muted"
                          >
                            + {exName}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {suppReport.ageSafetyNote && (
            <div className="flex items-start gap-2 rounded-2xl bg-sage-soft/65 px-3 py-2 text-[11px] leading-snug text-ink">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage" />
              <span>{suppReport.ageSafetyNote}</span>
            </div>
          )}

          {suppReport.recommendations.map((rec) => {
            const existing = state.supplements.find((s) => s.id === rec.supplementId);
            const isEnabled = Boolean(existing?.enabled);
            const expanded = openProtocolId === rec.supplementId;

            return (
              <div key={rec.supplementId} className="rounded-2xl bg-surface-raised/65 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          rec.priority === 'core'
                            ? 'bg-accent-soft text-accent-bright'
                            : 'bg-surface text-ink-muted'
                        }`}
                      >
                        {rec.priorityLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-accent-bright">
                        <Clock className="h-3 w-3 shrink-0" />
                        {rec.protocol.timingBadge}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-ink">{rec.title}</p>
                  </div>

                  {existing && (
                    <button
                      type="button"
                      onClick={() => toggleSupplementEnabled(existing.id)}
                      className={`pressable shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${
                        isEnabled
                          ? 'bg-sage-soft text-sage'
                          : 'bg-surface text-ink-muted hover:text-ink'
                      }`}
                    >
                      {isEnabled ? 'В списке' : '+ В список'}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setOpenProtocolId((prev) =>
                      prev === rec.supplementId ? null : rec.supplementId,
                    )
                  }
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted hover:text-ink"
                >
                  <span>Протокол приёма</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {expanded && (
                  <div className="animate-reveal mt-2 space-y-1.5 rounded-xl bg-surface p-2.5 text-[11px] leading-snug">
                    <p className="text-ink-muted">{rec.reason}</p>
                    <p className="text-ink">
                      <strong className="text-accent-bright">Доза: </strong>
                      {rec.protocol.exactDose}
                    </p>
                    <p className="text-ink-muted">
                      <strong className="text-ink">Когда: </strong>
                      {rec.protocol.whenToTake}
                    </p>
                    <p className="text-ink-muted">
                      <strong className="text-ink">Усвоение: </strong>
                      {rec.protocol.howToTake}
                    </p>
                    <p className="text-ink-muted">
                      <strong className="text-terracotta">Ошибки: </strong>
                      {rec.protocol.avoidMistakes}
                    </p>
                  </div>
                )}
              </div>
            );
          })}

          {onOpenSupplements && (
            <button
              type="button"
              onClick={onOpenSupplements}
              className="btn-secondary flex min-h-9 w-full items-center justify-center rounded-xl text-xs font-semibold"
            >
              Все добавки
            </button>
          )}
        </div>
      )}
    </section>
  );
});
