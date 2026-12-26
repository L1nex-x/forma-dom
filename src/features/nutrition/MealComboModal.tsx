import { Check, Layers, Minus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { RECIPES } from '../../data/recipes';
import { ModalDialog } from '../../design-system/ModalDialog';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import type { FreeFoodEntry, MealCombo, MealComboItem } from '../../types/app';
import { computeFoodMacros, searchFoodDatabase } from '../../utils/foodParser';
import { computeFoodItemsHydration, getDrinkCategoryShortLabel } from '../../utils/hydration';
import { computeOnlineProductMacros, searchOnlineFoodCache } from '../../utils/onlineFoodSearch';
import { DrinkHydrationPill } from './DrinkHydrationPill';

type ComboPickerSource = 'foods' | 'recipes' | 'today';

const QUICK_MULTIPLIERS = [0.75, 1, 1.25, 1.5] as const;

interface DraftComboItem {
  key: string;
  foodId?: string;
  name: string;
  grams: number;
  isLiquid?: boolean;
  kcalPer100: number;
  proteinPer100: number;
  fatPer100: number;
  carbsPer100: number;
}

function toDraftFromMealComboItem(item: MealComboItem, idx: number): DraftComboItem {
  const g = Math.max(1, item.grams);
  return {
    key: `${item.id}-${idx}`,
    foodId: item.foodId,
    name: item.name,
    grams: g,
    isLiquid: item.isLiquid,
    kcalPer100: (item.kcal / g) * 100,
    proteinPer100: (item.protein / g) * 100,
    fatPer100: (item.fat / g) * 100,
    carbsPer100: (item.carbs / g) * 100,
  };
}

function toDraftFromFreeEntry(entry: FreeFoodEntry, idx: number): DraftComboItem {
  const g = Math.max(1, entry.grams);
  return {
    key: `today-${entry.id}-${idx}`,
    foodId: entry.foodId,
    name: entry.name,
    grams: g,
    isLiquid: entry.isLiquid,
    kcalPer100: (entry.kcal / g) * 100,
    proteinPer100: (entry.protein / g) * 100,
    fatPer100: (entry.fat / g) * 100,
    carbsPer100: (entry.carbs / g) * 100,
  };
}

function computeDraftMacros(it: DraftComboItem) {
  const r = it.grams / 100;
  return {
    kcal: Math.round(it.kcalPer100 * r),
    protein: Math.round(it.proteinPer100 * r),
    fat: Math.round(it.fatPer100 * r),
    carbs: Math.round(it.carbsPer100 * r),
  };
}

interface MealComboPreviewModalProps {
  combo: MealCombo | null;
  onClose: () => void;
  onEdit: (combo: MealCombo) => void;
}

/**
 * Шторка 1-тап добавления готового комбо-блюда:
 * быстрые множители ×0.75 / ×1 / ×1.25 / ×1.5 + ручное поле общего веса с пересчётом КБЖУ.
 */
export function MealComboPreviewModal({ combo, onClose, onEdit }: MealComboPreviewModalProps) {
  const { logMealCombo, deleteMealCombo } = useApp();
  const lastComboRef = useRef<MealCombo | null>(combo);
  if (combo) lastComboRef.current = combo;
  const shown = combo ?? lastComboRef.current;

  const [grams, setGrams] = useState(shown?.totalGrams ?? 300);
  const [gramsText, setGramsText] = useState(String(shown?.totalGrams ?? 300));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [hydrationEnabled, setHydrationEnabled] = useState(true);
  const [hydrationOverrideMl, setHydrationOverrideMl] = useState<number | null>(null);

  useEffect(() => {
    if (combo) {
      setGrams(combo.totalGrams);
      setGramsText(String(combo.totalGrams));
      setConfirmDelete(false);
      setHydrationEnabled(true);
      setHydrationOverrideMl(null);
    }
  }, [combo]);

  const ratio = shown ? grams / Math.max(1, shown.totalGrams) : 1;
  const scaledKcal = shown ? Math.round(shown.kcal * ratio) : 0;
  const scaledProt = shown ? Math.round(shown.protein * ratio) : 0;
  const scaledFat = shown ? Math.round(shown.fat * ratio) : 0;
  const scaledCarbs = shown ? Math.round(shown.carbs * ratio) : 0;

  const comboHydration = useMemo(
    () =>
      shown
        ? computeFoodItemsHydration(
            shown.items.map((it) => ({
              name: it.name,
              grams: Math.max(1, Math.round(it.grams * ratio)),
              isLiquid: it.isLiquid,
              kcal: Math.round(it.kcal * ratio),
            })),
          )
        : null,
    [shown, ratio],
  );
  const hasComboDrinkHydration = Boolean(
    comboHydration && comboHydration.drinkCategory !== 'none' && comboHydration.hydrationMl > 0,
  );
  const displayedComboHydrationMl = hydrationOverrideMl ?? comboHydration?.hydrationMl ?? 0;
  const effectiveComboHydrationMl =
    hasComboDrinkHydration && hydrationEnabled ? displayedComboHydrationMl : 0;

  const handleMultiplier = (mult: number) => {
    if (!shown) return;
    const next = Math.max(10, Math.round(shown.totalGrams * mult));
    setGrams(next);
    setGramsText(String(next));
    setHydrationOverrideMl(null);
  };

  const handleGramsInput = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 4);
    setGramsText(digits);
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed >= 10) {
      setGrams(Math.min(4000, parsed));
      setHydrationOverrideMl(null);
    }
  };

  const handleLog = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!shown) return;
    // Передаём явный 0 при отключении DrinkHydrationPill, чтобы не перезаписывалось авторасчётом
    const ok = logMealCombo(
      shown.id,
      grams,
      hasComboDrinkHydration ? effectiveComboHydrationMl : undefined,
    );
    if (ok) {
      emitParticlesFromEvent(e, 'meal');
      if (effectiveComboHydrationMl > 0) {
        emitParticlesFromEvent(e, 'water');
      }
      onClose();
    }
  };

  const handleDelete = () => {
    if (!shown) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    deleteMealCombo(shown.id);
    onClose();
  };

  return (
    <ModalDialog
      open={combo !== null}
      onClose={onClose}
      title={shown?.name ?? 'Комбо-блюдо'}
      subtitle={shown ? `${shown.items.length} поз. · база ${shown.totalGrams} г` : undefined}
    >
      {shown && (
        <div className="space-y-4">
          {/* Живой итог КБЖУ */}
          <div className="rounded-3xl bg-surface-raised/75 p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="metric-display text-2xl font-bold text-accent-bright">
                {scaledKcal} ккал
              </span>
              <span className="metric-inline text-xs font-bold text-ink-muted">
                Б {scaledProt} · Ж {scaledFat} · У {scaledCarbs}
              </span>
            </div>

            {/* Быстрые множители + ручной ввод общего веса */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {QUICK_MULTIPLIERS.map((mult) => {
                const targetG = Math.round(shown.totalGrams * mult);
                const active = Math.abs(grams - targetG) <= 2;
                return (
                  <button
                    key={mult}
                    type="button"
                    onClick={() => handleMultiplier(mult)}
                    className={`rounded-full px-3 py-1.5 metric-inline text-xs font-semibold transition-transform duration-100 active:scale-[0.94] ${
                      active
                        ? 'bg-accent text-accent-on'
                        : 'bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    ×{mult}
                  </button>
                );
              })}

              <label className="ml-auto inline-flex h-8 items-center gap-1 rounded-full bg-surface px-3 metric-inline text-xs text-ink-subtle">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={gramsText}
                  onChange={(e) => handleGramsInput(e.target.value)}
                  onBlur={() => setGramsText(String(grams))}
                  aria-label="Общий вес комбо в граммах"
                  className="w-12 bg-transparent text-center metric-inline text-xs font-semibold text-ink focus:outline-none"
                />
                <span>г</span>
              </label>
            </div>
          </div>

          {/* Состав комбо с пропорционально пересчитанными граммами */}
          <ul className="divide-y divide-line border-y border-line">
            {shown.items.map((item) => {
              const g = Math.max(1, Math.round(item.grams * ratio));
              const k = Math.round(item.kcal * ratio);
              const p = Math.round(item.protein * ratio);
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <span className="min-w-0 truncate font-semibold text-ink">{item.name}</span>
                  <span className="shrink-0 metric-inline text-[11px] font-bold text-ink-muted">
                    {g} {item.isLiquid ? 'мл' : 'г'} · {k} ккал · Б {p}
                  </span>
                </li>
              );
            })}
          </ul>

          {hasComboDrinkHydration && comboHydration && (
            <DrinkHydrationPill
              enabled={hydrationEnabled}
              hydrationMl={displayedComboHydrationMl}
              detailLabel={`${comboHydration.drinkVolumeMl} мл · ${getDrinkCategoryShortLabel(comboHydration.drinkCategory)} в воду`}
              onToggle={() => setHydrationEnabled((prev) => !prev)}
              onChangeMl={(nextMl) => setHydrationOverrideMl(nextMl)}
            />
          )}

          <button
            type="button"
            onClick={handleLog}
            className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-sm font-semibold text-accent-on"
          >
            <Plus className="h-4 w-4 stroke-[2.75]" />
            Добавить в день · {scaledKcal} ккал
          </button>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(shown);
              }}
              className="btn-subtle inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface-raised px-3.5 text-xs font-bold text-ink"
            >
              <Pencil className="h-3.5 w-3.5 text-accent-bright" />
              Изменить
            </button>

            <button
              type="button"
              onClick={handleDelete}
              className={`btn-subtle inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold ${
                confirmDelete
                  ? 'bg-terracotta text-white'
                  : 'bg-surface-raised text-ink-muted hover:text-terracotta'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {confirmDelete ? 'Точно удалить?' : 'Удалить'}
            </button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}

interface MealComboBuilderModalProps {
  open: boolean;
  editingCombo: MealCombo | null;
  /** Если передано — предзаполняем комбо позициями из сегодняшнего дневника */
  prefillFromToday?: FreeFoodEntry[] | null;
  onClose: () => void;
}

/**
 * Конструктор пользовательского комбо-блюда (2+ позиции):
 * — добавление из офлайн-базы + локального кэша онлайн-поиска, 80 рецептов или сегодняшних записей;
 * — создание в 1 тап прямо из сегодняшнего дневника.
 */
export function MealComboBuilderModal({
  open,
  editingCombo,
  prefillFromToday,
  onClose,
}: MealComboBuilderModalProps) {
  const { todayLog, saveMealCombo } = useApp();

  const [name, setName] = useState('');
  const [items, setItems] = useState<DraftComboItem[]>([]);
  const [sourceTab, setSourceTab] = useState<ComboPickerSource>('foods');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    if (editingCombo) {
      setName(editingCombo.name);
      setItems(editingCombo.items.map(toDraftFromMealComboItem));
      setSourceTab('foods');
      return;
    }
    if (prefillFromToday && prefillFromToday.length > 0) {
      const drafts = prefillFromToday.map(toDraftFromFreeEntry);
      setItems(drafts);
      const suggestedTitle = prefillFromToday
        .slice(0, 3)
        .map((e) => e.name.split(/[,(]/)[0].trim())
        .join(' + ')
        .slice(0, 58);
      setName(suggestedTitle);
      setSourceTab('today');
      return;
    }
    setName('');
    setItems([]);
    setSourceTab('foods');
  }, [open, editingCombo, prefillFromToday]);

  const totals = useMemo(() => {
    return items.reduce(
      (acc, it) => {
        const m = computeDraftMacros(it);
        acc.grams += it.grams;
        acc.kcal += m.kcal;
        acc.protein += m.protein;
        acc.fat += m.fat;
        acc.carbs += m.carbs;
        return acc;
      },
      { grams: 0, kcal: 0, protein: 0, fat: 0, carbs: 0 },
    );
  }, [items]);

  const foodResults = useMemo(() => {
    if (sourceTab !== 'foods') return { db: [], cached: [] };
    const q = query.trim();
    const db = q ? searchFoodDatabase(q, 8) : searchFoodDatabase('куриц', 6);
    const cached = q ? searchOnlineFoodCache(q, 4) : [];
    return { db, cached };
  }, [sourceTab, query]);

  const recipeResults = useMemo(() => {
    if (sourceTab !== 'recipes') return [];
    const q = query.trim().toLowerCase();
    const list = q
      ? RECIPES.filter(
          (r) =>
            r.title.toLowerCase().includes(q) ||
            r.ingredientTags.some((t) => t.toLowerCase().includes(q)),
        )
      : RECIPES;
    return list.slice(0, 10);
  }, [sourceTab, query]);

  const addDraftItem = (draft: Omit<DraftComboItem, 'key'>) => {
    setItems((prev) => [
      ...prev,
      { ...draft, key: `d-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` },
    ]);
  };

  const updateItemGrams = (key: string, nextGrams: number) => {
    const safe = Math.max(5, Math.min(2500, Math.round(nextGrams)));
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, grams: safe } : it)));
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((it) => it.key !== key));
  };

  const canSave = name.trim().length > 0 && items.length >= 2;

  const handleSave = () => {
    if (!canSave) return;
    saveMealCombo({
      id: editingCombo?.id,
      name: name.trim(),
      items: items.map((it) => {
        const m = computeDraftMacros(it);
        return {
          foodId: it.foodId,
          name: it.name,
          grams: it.grams,
          isLiquid: it.isLiquid,
          kcal: m.kcal,
          protein: m.protein,
          fat: m.fat,
          carbs: m.carbs,
        };
      }),
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingCombo ? 'Редактировать комбо' : 'Новое комбо-блюдо'}
      subtitle="Собери связку из 2+ позиций для записи в 1 тап"
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="combo-name-input" className="text-xs font-bold text-ink-muted">
            Название
          </label>
          <input
            id="combo-name-input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={64}
            placeholder="Например: Обед: паста + курица + огурец"
            className="mt-1.5 min-h-11 w-full rounded-2xl bg-surface-raised px-3.5 text-sm font-semibold text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        {/* Текущий состав комбо */}
        <div className="rounded-3xl bg-surface-raised/65 p-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Layers className="h-3.5 w-3.5 text-accent-bright" />
              Состав ({items.length})
            </span>
            <span className="metric-inline text-[11px] font-bold text-accent-bright">
              {totals.grams} г · {totals.kcal} ккал · Б {totals.protein}
            </span>
          </div>

          {items.length > 0 ? (
            <ul className="mt-2.5 divide-y divide-line">
              {items.map((it) => {
                const m = computeDraftMacros(it);
                return (
                  <li key={it.key} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-ink">{it.name}</p>
                      <p className="metric-inline text-[10.5px] text-ink-muted">
                        {m.kcal} ккал · Б {m.protein}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateItemGrams(it.key, it.grams - 25)}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-surface text-ink"
                        aria-label="Уменьшить вес"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-[3.2rem] text-center metric-inline text-[11px] font-semibold text-ink">
                        {it.grams}
                        {it.isLiquid ? 'мл' : 'г'}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateItemGrams(it.key, it.grams + 25)}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-surface text-ink"
                        aria-label="Увеличить вес"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(it.key)}
                        className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-full text-ink-subtle hover:text-terracotta"
                        aria-label={`Убрать ${it.name}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-ink-muted">Добавь минимум 2 позиции ниже.</p>
          )}
        </div>

        {/* Подбор позиций: Продукты / Рецепты / Из сегодня */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['foods', 'Продукты'],
                ['recipes', 'Рецепты'],
                ['today', `Сегодня (${todayLog.freeFoodEntries.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSourceTab(id)}
                className={`min-h-9 rounded-2xl px-2 text-xs font-semibold transition-transform duration-100 active:scale-[0.96] ${
                  sourceTab === id
                    ? 'bg-accent text-accent-on'
                    : 'bg-surface-raised text-ink-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {sourceTab !== 'today' && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  sourceTab === 'foods'
                    ? 'Поиск продукта или бренда из кэша...'
                    : 'Поиск рецепта...'
                }
                className="min-h-10 w-full rounded-2xl bg-surface-raised pr-3 pl-9 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
          )}

          <div className="max-h-52 space-y-1 overflow-y-auto pr-0.5">
            {sourceTab === 'foods' && (
              <>
                {foodResults.cached.map((prod) => {
                  const g = prod.servingAmount || 100;
                  const isLiq = prod.unit === 'ml';
                  const m = computeOnlineProductMacros(prod, g);
                  return (
                    <button
                      key={`oc-${prod.id}`}
                      type="button"
                      onClick={() =>
                        addDraftItem({
                          name: prod.brand ? `${prod.name} (${prod.brand})` : prod.name,
                          grams: g,
                          isLiquid: isLiq,
                          kcalPer100: prod.kcalPer100,
                          proteinPer100: prod.proteinPer100,
                          fatPer100: prod.fatPer100,
                          carbsPer100: prod.carbsPer100,
                        })
                      }
                      className="flex w-full items-center justify-between gap-2 rounded-2xl bg-surface-raised/60 px-3 py-2 text-left text-xs hover:bg-surface-raised"
                    >
                      <span className="min-w-0 truncate font-semibold text-ink">{prod.name}</span>
                      <span className="shrink-0 metric-inline text-[11px] font-bold text-water-bright">
                        +{g}
                        {isLiq ? 'мл' : 'г'} · {m.kcal}
                      </span>
                    </button>
                  );
                })}
                {foodResults.db.map((f) => {
                  const m = computeFoodMacros(f, f.defaultGrams);
                  return (
                    <button
                      key={`db-${f.id}`}
                      type="button"
                      onClick={() =>
                        addDraftItem({
                          foodId: f.id,
                          name: f.name,
                          grams: f.defaultGrams,
                          isLiquid: f.isLiquid,
                          kcalPer100: f.kcal,
                          proteinPer100: f.protein,
                          fatPer100: f.fat,
                          carbsPer100: f.carbs,
                        })
                      }
                      className="flex w-full items-center justify-between gap-2 rounded-2xl bg-surface-raised/60 px-3 py-2 text-left text-xs hover:bg-surface-raised"
                    >
                      <span className="min-w-0 truncate font-semibold text-ink">{f.name}</span>
                      <span className="shrink-0 metric-inline text-[11px] font-bold text-accent-bright">
                        +{f.defaultGrams}
                        {f.isLiquid ? 'мл' : 'г'} · {m.kcal}
                      </span>
                    </button>
                  );
                })}
              </>
            )}

            {sourceTab === 'recipes' &&
              recipeResults.map((r) => (
                <button
                  key={`rec-${r.id}`}
                  type="button"
                  onClick={() =>
                    addDraftItem({
                      name: r.title,
                      grams: 300,
                      kcalPer100: (r.kcal / 300) * 100,
                      proteinPer100: (r.protein / 300) * 100,
                      fatPer100: (r.fat / 300) * 100,
                      carbsPer100: (r.carbs / 300) * 100,
                    })
                  }
                  className="flex w-full items-center justify-between gap-2 rounded-2xl bg-surface-raised/60 px-3 py-2 text-left text-xs hover:bg-surface-raised"
                >
                  <span className="min-w-0 truncate font-semibold text-ink">{r.title}</span>
                  <span className="shrink-0 metric-inline text-[11px] font-bold text-sage">
                    +300г · {r.kcal}
                  </span>
                </button>
              ))}

            {sourceTab === 'today' &&
              (todayLog.freeFoodEntries.length > 0 ? (
                todayLog.freeFoodEntries.map((entry, idx) => {
                  const alreadyIn = items.some(
                    (it) => it.name === entry.name && it.grams === entry.grams,
                  );
                  return (
                    <button
                      key={`td-${entry.id}`}
                      type="button"
                      onClick={() => {
                        if (alreadyIn) return;
                        addDraftItem(toDraftFromFreeEntry(entry, idx));
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left text-xs ${
                        alreadyIn
                          ? 'bg-sage-soft text-sage'
                          : 'bg-surface-raised/60 text-ink hover:bg-surface-raised'
                      }`}
                    >
                      <span className="min-w-0 truncate font-semibold">{entry.name}</span>
                      <span className="inline-flex shrink-0 items-center gap-1 metric-inline text-[11px] font-bold">
                        {alreadyIn && <Check className="h-3 w-3" />}
                        {entry.grams}
                        {entry.isLiquid ? 'мл' : 'г'} · {entry.kcal}
                      </span>
                    </button>
                  );
                })
              ) : (
                <p className="py-3 text-center text-xs text-ink-muted">
                  За сегодня пока нет записей — выбери из «Продуктов» или «Рецептов».
                </p>
              ))}
          </div>
        </div>

        <button
          type="button"
          disabled={!canSave}
          onClick={handleSave}
          className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-sm font-semibold text-accent-on disabled:opacity-45"
        >
          <Check className="h-4 w-4 stroke-[2.75]" />
          {editingCombo ? 'Сохранить комбо' : 'Создать комбо'}
        </button>
      </div>
    </ModalDialog>
  );
}
