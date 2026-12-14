import { Check, CheckCircle2, Clock, Plus, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { computeEveningTopUp, type TopUpSuggestion } from '../../utils/eveningTopUp';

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
    addFreeFoodEntries([
      {
        name: sug.title,
        grams: sug.totalGrams,
        unitSummary: `${sug.totalGrams} г`,
        kcal: sug.kcal,
        protein: sug.protein,
        fat: sug.fat,
        carbs: sug.carbs,
        source: 'topup',
        components:
          sug.items.length > 1
            ? sug.items.map((it) => `${it.name} ${it.grams}${it.isLiquid ? ' мл' : ' г'}`)
            : undefined,
      },
    ]);
    emitParticlesFromEvent(event, 'meal');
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
                <p className="text-sm font-extrabold text-ink">Цель дня закрыта</p>
                <p className="mt-0.5 font-mono text-xs text-ink-muted tabular-nums">
                  {result.gap.consumedKcal} ккал · Белок {result.gap.consumedProtein} г
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-surface-raised/70 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-ink-muted">Остаток до минимума</span>
                <span className="font-mono font-extrabold text-accent-bright tabular-nums">
                  +{result.gap.remainingKcal} ккал · Б +{result.gap.remainingProtein} г
                </span>
              </div>

              {result.suggestions.length > 0 ? (
                <div className="space-y-3">
                  {result.suggestions.map((sug) => {
                    const isAdded = addedId === sug.id;
                    return (
                      <article key={sug.id} className="rounded-3xl bg-surface-raised/75 p-4">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1 font-bold text-accent-bright">
                            <Sparkles className="h-3 w-3" />
                            {sug.kindLabel}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-ink-subtle tabular-nums">
                            <Clock className="h-3 w-3" />
                            {sug.prepNote} · {sug.totalGrams} г
                          </span>
                        </div>

                        <h3 className="font-display mt-1.5 text-[16px] leading-snug font-extrabold text-ink">
                          {sug.title}
                        </h3>

                        <p className="mt-1 font-mono text-xs font-bold text-ink tabular-nums">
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
                                <span className="shrink-0 font-mono font-semibold text-ink tabular-nums">
                                  {it.grams} {it.isLiquid ? 'мл' : 'г'}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}

                        <button
                          type="button"
                          onClick={(e) => handleAddSuggestion(sug, e)}
                          className={`btn-primary mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-extrabold ${
                            isAdded ? 'bg-sage text-sage-on' : 'bg-accent text-accent-on'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                              Добавлено в день
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                              Добавить в день
                            </>
                          )}
                        </button>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-ink-muted">
                  Подходящих вариантов без нелюбимых продуктов не найдено — попробуй ослабить фильтр
                  в «Рецептах».
                </p>
              )}
            </>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
