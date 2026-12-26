import { Check, Clock, Heart, History, Plus, Repeat2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { WaterDropIcon } from '../../design-system/WaterDropIcon';
import { formatShortDate } from '../../utils/dates';
import { resolveRepeatedEntryHydrationMl } from '../../utils/hydration';
import { getRecentAndFrequentFoods } from '../../utils/weeklyAnalytics';

interface QuickRepeatFoodModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Шторка «Повторить вчерашнее и частые» (MacroFactor / Yazio):
 * позволяет в 1 тап добавить вчерашние приёмы, избранные или частые блюда без повторного набора.
 */
export function QuickRepeatFoodModal({ open, onClose }: QuickRepeatFoodModalProps) {
  const { state, todayKey, addFreeFoodEntries, toggleFavoriteFood } = useApp();
  const [addedKey, setAddedKey] = useState<string | null>(null);

  const { yesterdayDateKey, yesterdayEntries, frequentItems, favoriteItems } = useMemo(
    () => getRecentAndFrequentFoods(state, todayKey),
    [state, todayKey],
  );

  const favNameSet = useMemo(
    () => new Set(favoriteItems.map((f) => f.name.trim().toLowerCase())),
    [favoriteItems],
  );

  const flashAdded = (key: string) => {
    setAddedKey(key);
    window.setTimeout(() => setAddedKey((prev) => (prev === key ? null : prev)), 1300);
  };

  const handleRepeatAllYesterday = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (yesterdayEntries.length === 0) return;
    const mapped = yesterdayEntries.map((item) => ({
      foodId: item.foodId,
      name: item.name,
      grams: item.grams,
      isLiquid: item.isLiquid,
      unitSummary: item.unitSummary,
      kcal: item.kcal,
      protein: item.protein,
      fat: item.fat,
      carbs: item.carbs,
      hydrationMl: resolveRepeatedEntryHydrationMl(item),
      source: 'favorite' as const,
    }));
    addFreeFoodEntries(mapped);
    emitParticlesFromEvent(e, 'meal');
    if (mapped.some((m) => (m.hydrationMl ?? 0) > 0)) {
      emitParticlesFromEvent(e, 'water');
    }
    onClose();
  };

  const handleAddOne = (
    key: string,
    item: {
      name: string;
      grams: number;
      isLiquid?: boolean;
      kcal: number;
      protein: number;
      fat: number;
      carbs: number;
      hydrationMl?: number;
    },
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    const hydrationMl = resolveRepeatedEntryHydrationMl(item);
    addFreeFoodEntries([
      {
        name: item.name,
        grams: item.grams,
        isLiquid: item.isLiquid || Boolean(hydrationMl),
        kcal: item.kcal,
        protein: item.protein,
        fat: item.fat,
        carbs: item.carbs,
        hydrationMl,
        source: 'favorite',
      },
    ]);
    emitParticlesFromEvent(e, 'meal');
    if (hydrationMl && hydrationMl > 0) {
      emitParticlesFromEvent(e, 'water');
    }
    flashAdded(key);
  };

  const isEmpty =
    yesterdayEntries.length === 0 && favoriteItems.length === 0 && frequentItems.length === 0;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Повторить в 1 тап"
      subtitle="Вчерашние, избранные и частые блюда"
    >
      {() => (
        <div className="space-y-5">
          {isEmpty && (
            <div className="rounded-2xl bg-surface-raised/65 p-5 text-center">
              <History className="mx-auto h-6 w-6 text-ink-subtle" />
              <p className="mt-2 text-xs font-bold text-ink">Пока нет истории для повтора</p>
              <p className="mt-1 text-[11px] text-ink-muted">
                Запиши блюдо текстом, по фото или из рецептов — и оно появится здесь для добавления
                в 1 касание.
              </p>
            </div>
          )}

          {/* 1. Вчерашний день */}
          {yesterdayEntries.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-accent-bright" />
                  <h3 className="text-xs font-semibold text-ink">
                    Вчера ({formatShortDate(yesterdayDateKey)})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleRepeatAllYesterday}
                  className="btn-primary inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-[11px] font-semibold text-accent-on"
                >
                  <Repeat2 className="h-3 w-3" />
                  Повторить всё ({yesterdayEntries.length})
                </button>
              </div>

              <ul className="divide-y divide-line rounded-2xl bg-surface-raised/60 px-3">
                {yesterdayEntries.map((item) => {
                  const key = `yest-${item.id}`;
                  const justAdded = addedKey === key;
                  const hydrationMl = resolveRepeatedEntryHydrationMl(item);
                  return (
                    <li key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-xs font-bold text-ink">{item.name}</p>
                          {hydrationMl && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-water-soft px-1.5 py-0.5 metric-inline text-[9.5px] font-bold text-water-bright">
                              <WaterDropIcon className="h-2.5 w-2.5 text-water" />+{hydrationMl} мл
                            </span>
                          )}
                        </div>
                        <p className="metric-inline text-[10.5px] text-ink-muted">
                          {item.grams} {item.isLiquid || hydrationMl ? 'мл' : 'г'} · {item.kcal}{' '}
                          ккал · Б {item.protein}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleAddOne(key, item, e)}
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                          justAdded
                            ? 'bg-sage text-sage-on'
                            : 'btn-subtle bg-surface text-accent-bright'
                        }`}
                        aria-label={`Добавить ${item.name}`}
                      >
                        {justAdded ? (
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        ) : (
                          <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* 2. Избранные блюда */}
          {favoriteItems.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5">
                <Heart className="h-3.5 w-3.5 fill-current text-creatine-bright" />
                <h3 className="text-xs font-semibold text-ink">
                  Избранные ({favoriteItems.length})
                </h3>
              </div>

              <ul className="divide-y divide-line rounded-2xl bg-surface-raised/60 px-3">
                {favoriteItems.map((item) => {
                  const key = `fav-${item.id}`;
                  const justAdded = addedKey === key;
                  const hydrationMl = resolveRepeatedEntryHydrationMl(item);
                  return (
                    <li key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-xs font-bold text-ink">{item.name}</p>
                          {hydrationMl && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-water-soft px-1.5 py-0.5 metric-inline text-[9.5px] font-bold text-water-bright">
                              <WaterDropIcon className="h-2.5 w-2.5 text-water" />+{hydrationMl} мл
                            </span>
                          )}
                        </div>
                        <p className="metric-inline text-[10.5px] text-ink-muted">
                          {item.grams} {item.isLiquid || hydrationMl ? 'мл' : 'г'} · {item.kcal}{' '}
                          ккал · Б {item.protein} · Ж {item.fat} · У {item.carbs}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleFavoriteFood(item)}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-creatine-bright"
                          aria-label={`Убрать ${item.name} из избранного`}
                        >
                          <Heart className="h-3.5 w-3.5 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleAddOne(key, item, e)}
                          className={`flex h-8 w-8 items-center justify-center rounded-full ${
                            justAdded
                              ? 'bg-sage text-sage-on'
                              : 'btn-primary bg-accent text-accent-on'
                          }`}
                          aria-label={`Добавить ${item.name}`}
                        >
                          {justAdded ? (
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                          )}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* 3. Частые за 30 дней */}
          {frequentItems.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-accent-bright" />
                <h3 className="text-xs font-semibold text-ink">Частые блюда</h3>
              </div>

              <ul className="divide-y divide-line rounded-2xl bg-surface-raised/60 px-3">
                {frequentItems.map((item) => {
                  const key = `freq-${item.key}`;
                  const justAdded = addedKey === key;
                  const isFav = favNameSet.has(item.key);
                  const hydrationMl = resolveRepeatedEntryHydrationMl(item);
                  return (
                    <li key={item.key} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-xs font-bold text-ink">{item.name}</p>
                          {item.count > 1 && (
                            <span className="shrink-0 rounded-full bg-surface px-1.5 py-0.5 metric-inline text-[9.5px] font-bold text-ink-subtle">
                              ×{item.count}
                            </span>
                          )}
                          {hydrationMl && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-water-soft px-1.5 py-0.5 metric-inline text-[9.5px] font-bold text-water-bright">
                              <WaterDropIcon className="h-2.5 w-2.5 text-water" />+{hydrationMl} мл
                            </span>
                          )}
                        </div>
                        <p className="metric-inline text-[10.5px] text-ink-muted">
                          {item.grams} {item.isLiquid || hydrationMl ? 'мл' : 'г'} · {item.kcal}{' '}
                          ккал · Б {item.protein}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleFavoriteFood(item)}
                          className={`flex h-8 w-8 items-center justify-center rounded-full ${
                            isFav ? 'text-creatine-bright' : 'text-ink-subtle hover:text-ink'
                          }`}
                          aria-label={isFav ? 'Убрать из избранного' : 'Закрепить в избранном'}
                        >
                          <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleAddOne(key, item, e)}
                          className={`flex h-8 w-8 items-center justify-center rounded-full ${
                            justAdded
                              ? 'bg-sage text-sage-on'
                              : 'btn-subtle bg-surface text-accent-bright'
                          }`}
                          aria-label={`Добавить ${item.name}`}
                        >
                          {justAdded ? (
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                          )}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
