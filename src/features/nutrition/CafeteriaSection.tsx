import { AlertTriangle, Minus, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  CAFETERIA_CATALOG,
  CAFETERIA_CATEGORY_LABELS,
  computeCafeteriaMacros,
} from '../../data/cafeteria';
import { SUBSTITUTIONS } from '../../data/nutrition';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import type { CafeteriaCatalogItem } from '../../types/app';

const GRAM_PRESETS = [100, 150, 200, 250];
const CATEGORY_ORDER: CafeteriaCatalogItem['category'][] = [
  'protein',
  'garnish',
  'first',
  'salad',
  'bakery',
  'drink',
];

export function CafeteriaSection() {
  const {
    state,
    todayLog,
    addCafeteriaEntry,
    updateCafeteriaEntryGrams,
    removeCafeteriaEntry,
    clearTodayCafeteria,
    toggleCafeteriaFallback,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<
    CafeteriaCatalogItem['category'] | 'all'
  >('all');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customGrams, setCustomGrams] = useState(150);
  const [customKcal, setCustomKcal] = useState(220);
  const [customProtein, setCustomProtein] = useState(12);

  const cafeteriaTotals = useMemo(() => {
    return todayLog.cafeteriaEntries.reduce(
      (acc, item) => ({
        kcal: acc.kcal + item.kcal,
        protein: acc.protein + item.protein,
        grams: acc.grams + item.grams,
      }),
      { kcal: 0, protein: 0, grams: 0 },
    );
  }, [todayLog.cafeteriaEntries]);

  const filteredCatalog = useMemo(() => {
    if (selectedCategory === 'all') return CAFETERIA_CATALOG;
    return CAFETERIA_CATALOG.filter((item) => item.category === selectedCategory);
  }, [selectedCategory]);

  const handleQuickAdd = (item: CafeteriaCatalogItem, e?: React.MouseEvent<HTMLButtonElement>) => {
    const { kcal, protein } = computeCafeteriaMacros(
      item.defaultGrams,
      item.kcalPer100g,
      item.proteinPer100g,
    );
    addCafeteriaEntry({
      itemId: item.id,
      name: item.name,
      grams: item.defaultGrams,
      kcal,
      protein,
    });
    if (e) emitParticlesFromEvent(e, 'meal');
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (!trimmed) return;
    addCafeteriaEntry({
      name: trimmed,
      grams: Math.max(20, customGrams),
      kcal: Math.max(0, customKcal),
      protein: Math.max(0, customProtein),
    });
    setCustomName('');
    setShowCustomForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Сводка обеда в столовой */}
      <section className="card-contain space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold text-ink">Обед в столовой</h2>
          {todayLog.cafeteriaEntries.length > 0 && (
            <button
              type="button"
              onClick={clearTodayCafeteria}
              className="rounded-full bg-surface px-3 py-1 text-[11px] font-bold text-ink-muted hover:text-terracotta"
            >
              Очистить
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 divide-x divide-line rounded-[22px] bg-surface py-3 text-center font-mono tabular-nums">
          <div>
            <p className="text-base font-extrabold text-ink">{cafeteriaTotals.kcal}</p>
            <p className="mt-0.5 text-[10.5px] text-ink-subtle">ккал</p>
          </div>
          <div>
            <p className="text-base font-extrabold text-accent-bright">
              {cafeteriaTotals.protein} г
            </p>
            <p className="mt-0.5 text-[10.5px] text-ink-subtle">белка</p>
          </div>
          <div>
            <p className="text-base font-extrabold text-ink-muted">{cafeteriaTotals.grams} г</p>
            <p className="mt-0.5 text-[10.5px] text-ink-subtle">всего</p>
          </div>
        </div>

        {todayLog.cafeteriaEntries.length > 0 ? (
          <ul className="divide-y divide-line border-y border-line">
            {todayLog.cafeteriaEntries.map((entry) => (
              <li key={entry.id} className="py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-bold text-ink">{entry.name}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                      ~{entry.kcal} ккал · Б {entry.protein} г
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCafeteriaEntry(entry.id)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-subtle hover:text-terracotta"
                    aria-label={`Удалить ${entry.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateCafeteriaEntryGrams(entry.id, entry.grams - 25)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-surface text-ink active:scale-[0.92]"
                      aria-label="Минус 25 грамм"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-[3.4rem] text-center font-mono text-xs font-bold text-ink tabular-nums">
                      {entry.grams} г
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCafeteriaEntryGrams(entry.id, entry.grams + 25)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-surface text-ink active:scale-[0.92]"
                      aria-label="Плюс 25 грамм"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {GRAM_PRESETS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => updateCafeteriaEntryGrams(entry.id, g)}
                        className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums ${
                          entry.grams === g
                            ? 'bg-accent text-accent-on'
                            : 'bg-surface text-ink-muted'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-ink-subtle">Выбирай блюда ниже — сразу плюсуется к дню.</p>
        )}
      </section>

      {state.tips.showCafeteriaWarning && (
        <section
          className={`card-contain rounded-[22px] p-4 ${
            todayLog.cafeteriaFallback ? 'bg-terracotta-soft' : 'bg-surface'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-ink">
                {todayLog.cafeteriaFallback
                  ? 'Сегодня было нелюбимое — добор дома'
                  : SUBSTITUTIONS.cafeteriaRescue.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                {todayLog.cafeteriaFallback
                  ? 'Вечером +50 г курицы или греческий йогурт.'
                  : SUBSTITUTIONS.cafeteriaRescue.text}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleCafeteriaFallback}
            className="btn-subtle mt-3 min-h-9 w-full rounded-full bg-surface-raised px-3 text-xs font-bold text-ink"
          >
            {todayLog.cafeteriaFallback ? 'Снять отметку' : 'Дали рыбу / сосиски'}
          </button>
        </section>
      )}

      {/* Каталог блюд столовой */}
      <section className="card-contain space-y-3 border-t border-line pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-extrabold text-ink">Блюда столовой</h3>
          <button
            type="button"
            onClick={() => setShowCustomForm((v) => !v)}
            className={`btn-subtle flex min-h-8 items-center gap-1 rounded-full px-3 text-xs font-bold ${
              showCustomForm ? 'bg-accent text-accent-on' : 'bg-surface text-ink'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Своё
          </button>
        </div>

        {showCustomForm && (
          <form
            onSubmit={handleAddCustom}
            className="animate-reveal space-y-2.5 rounded-[22px] bg-surface p-3.5"
          >
            <input
              type="text"
              required
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Название (напр. плов с курицей)"
              className="min-h-10 w-full rounded-xl bg-surface-raised px-3 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
            />
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] font-semibold text-ink-muted">
                Граммы
                <input
                  type="number"
                  min={20}
                  max={800}
                  value={customGrams}
                  onChange={(e) => setCustomGrams(Number(e.target.value) || 150)}
                  className="mt-1 min-h-9 w-full rounded-xl bg-surface-raised px-2.5 font-mono text-xs text-ink"
                />
              </label>
              <label className="text-[11px] font-semibold text-ink-muted">
                Ккал
                <input
                  type="number"
                  min={0}
                  max={1500}
                  value={customKcal}
                  onChange={(e) => setCustomKcal(Number(e.target.value) || 0)}
                  className="mt-1 min-h-9 w-full rounded-xl bg-surface-raised px-2.5 font-mono text-xs text-ink"
                />
              </label>
              <label className="text-[11px] font-semibold text-ink-muted">
                Белок (г)
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={customProtein}
                  onChange={(e) => setCustomProtein(Number(e.target.value) || 0)}
                  className="mt-1 min-h-9 w-full rounded-xl bg-surface-raised px-2.5 font-mono text-xs text-ink"
                />
              </label>
            </div>
            <button
              type="submit"
              className="btn-primary flex min-h-10 w-full items-center justify-center rounded-xl bg-accent px-3 text-xs font-extrabold text-accent-on"
            >
              Добавить
            </button>
          </form>
        )}

        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${
              selectedCategory === 'all'
                ? 'bg-accent text-accent-on'
                : 'bg-surface text-ink-muted hover:text-ink'
            }`}
          >
            Все
          </button>
          {CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${
                selectedCategory === cat
                  ? 'bg-accent text-accent-on'
                  : 'bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              {CAFETERIA_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {filteredCatalog.map((item) => {
            const { kcal, protein } = computeCafeteriaMacros(
              item.defaultGrams,
              item.kcalPer100g,
              item.proteinPer100g,
            );
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => handleQuickAdd(item, e)}
                className="btn-subtle flex items-center justify-between gap-2 rounded-2xl bg-surface px-3.5 py-2.5 text-left"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-ink">{item.name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-ink-subtle tabular-nums">
                    {item.defaultGrams} г · ~{kcal} ккал · Б {protein} г
                  </p>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-bright">
                  <Plus className="h-3.5 w-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
