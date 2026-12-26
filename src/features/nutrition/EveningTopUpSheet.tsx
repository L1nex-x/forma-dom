import { Check, CheckCircle2, Clock, Plus, Utensils } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { WaterDropIcon } from '../../design-system/WaterDropIcon';
import { computeEveningTopUp, type TopUpSuggestion } from '../../utils/eveningTopUp';
import { computeFoodItemsHydration } from '../../utils/hydration';

interface EveningTopUpSheetProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Шторка умного офлайн-подбора «Добор дня»:
 * показывает точный остаток ккал/белка и 2–3 готовых быстрых варианта (без блендера),
 * строго отфильтрованных через морфологический dislikedFoodsMatcher.
 */
export function EveningTopUpSheet({ open, onClose }: EveningTopUpSheetProps) {
  const { state, todayKey, addFreeFoodEntries } = useApp();
  const [addedId, setAddedId] = useState<string | null>(null);

  const result = useMemo(
    () => (open ? computeEveningTopUp(state, todayKey) : null),
    [open, state, todayKey],
  );

  const handleAddSuggestion = (
    sug: TopUpSuggestion,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    const hydration = computeFoodItemsHydration(
      sug.items.length > 0
        ? sug.items
        : [{ name: sug.title, grams: sug.totalGrams, kcal: sug.kcal }],
    );
    const singleLiquid = sug.items.length === 1 && Boolean(sug.items[0]?.isLiquid);
    addFreeFoodEntries([
      {
        name: sug.title,
        grams: sug.totalGrams,
        isLiquid: singleLiquid || (sug.items.length === 1 && hydration.hydrationMl > 0),
        unitSummary: `${sug.totalGrams} ${singleLiquid ? 'мл' : 'г'}`,
        kcal: sug.kcal,
        protein: sug.protein,
        fat: sug.fat,
        carbs: sug.carbs,
        hydrationMl: hydration.hydrationMl > 0 ? hydration.hydrationMl : undefined,
        source: 'topup',
        components:
          sug.items.length > 1
            ? sug.items.map((it) => `${it.name} ${it.grams}${it.isLiquid ? ' мл' : ' г'}`)
            : undefined,
      },
    ]);
    emitParticlesFromEvent(event, 'meal');
    if (hydration.hydrationMl > 0) {
      emitParticlesFromEvent(event, 'water');
    }
    setAddedId(sug.id);
    window.setTimeout(() => setAddedId(null), 1600);
  };

  return (
    <ModalDialog open={open} onClose={onClose} title="Добор дня" subtitle={result?.gap.summaryLine}>
      {result && (
        <div className="space-y-4">
          {result.gap.isGoalMet ? (
            <div className="flex items-center gap-3 rounded-3xl bg-sage-soft p-4">
              <CheckCircle2 className="h-6 w-6 shrink-0 text-sage" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">Цель дня закрыта</p>
                <p className="mt-0.5 metric-inline text-xs text-ink-muted">
                  {result.gap.consumedKcal} ккал · Белок {result.gap.consumedProtein} г
                </p>
              </div>
            </div>
          ) : result.suggestions.length > 0 ? (
            <div className="space-y-3">
              {result.suggestions.map((sug) => {
                const isAdded = addedId === sug.id;
                const hydration = computeFoodItemsHydration(
                  sug.items.length > 0
                    ? sug.items
                    : [{ name: sug.title, grams: sug.totalGrams, kcal: sug.kcal }],
                );
                return (
                  <article key={sug.id} className="rounded-3xl bg-surface-raised/75 p-4">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 font-bold text-accent-bright">
                        <Utensils className="h-3 w-3" />
                        {sug.kindLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 metric-inline text-ink-subtle">
                        <Clock className="h-3 w-3" />
                        {sug.prepNote} · {sug.totalGrams} г
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <h3 className="font-display text-[18px] leading-snug font-bold text-ink uppercase">
                        {sug.title}
                      </h3>
                      {hydration.hydrationMl > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-water-soft px-2 py-0.5 metric-inline text-[10.5px] font-bold text-water-bright">
                          <WaterDropIcon className="h-2.5 w-2.5 text-water" />+
                          {hydration.hydrationMl} мл
                        </span>
                      )}
                    </div>

                    <p className="mt-1 metric-inline text-xs font-bold text-ink">
                      {sug.kcal} ккал · Б {sug.protein} г · Ж {sug.fat} · У {sug.carbs}
                    </p>

                    {sug.items.length > 1 && (
                      <ul className="mt-2 space-y-1 border-t border-line pt-2 text-[11.5px] text-ink-muted">
                        {sug.items.map((it) => (
                          <li
                            key={`${sug.id}-${it.name}`}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="truncate">{it.name}</span>
                            <span className="shrink-0 metric-inline font-semibold text-ink">
                              {it.grams} {it.isLiquid ? 'мл' : 'г'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <button
                      type="button"
                      onClick={(e) => handleAddSuggestion(sug, e)}
                      className={`btn-primary mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full px-4 font-display text-[14.5px] font-bold tracking-[0.02em] uppercase ${
                        isAdded ? 'bg-sage text-sage-on' : ''
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                          Записано
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                          Записать
                        </>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-ink-muted">
              Вариантов без исключений не найдено — проверь фильтр в «Рецептах».
            </p>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
