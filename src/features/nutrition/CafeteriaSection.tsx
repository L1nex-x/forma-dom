import { AlertTriangle, Minus, Plus, Trash2, Utensils } from 'lucide-react';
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
    <div className="space-y-3">
      {/* Сводка съеденного в столовой за сегодня */}
      <section className="card-contain card-pad rounded-2xl border border-line bg-surface">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Utensils className="h-4 w-4 shrink-0 text-accent-bright" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-ink">Обед в столовой сегодня</h2>
              <p className="text-[11px] text-ink-muted">
                Выбирай позиции и примерную граммовку — сразу плюсуется к дню и в календарь
              </p>
            </div>
          </div>
          {todayLog.cafeteriaEntries.length > 0 && (
            <button
              type="button"
              onClick={clearTodayCafeteria}
              className="shrink-0 rounded-lg border border-line bg-surface-raised px-2 py-1 text-[11px] font-medium text-ink-muted hover:text-terracotta"
            >
              Очистить
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-surface-raised p-2.5 text-center">
          <div>
            <p className="font-mono text-sm font-bold text-ink tabular-nums">
              {cafeteriaTotals.kcal}
            </p>
            <p className="text-[11px] text-ink-subtle">ккал</p>
          </div>
          <div className="border-x border-line">
            <p className="font-mono text-sm font-bold text-accent-bright tabular-nums">
              {cafeteriaTotals.protein} г
            </p>
            <p className="text-[11px] text-ink-subtle">белка</p>
          </div>
          <div>
            <p className="font-mono text-sm font-bold text-ink-muted tabular-nums">
              {cafeteriaTotals.grams} г
            </p>
            <p className="text-[11px] text-ink-subtle">всего</p>
          </div>
        </div>

        {/* Записанные блюда с регулировкой граммовки */}
        {todayLog.cafeteriaEntries.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {todayLog.cafeteriaEntries.map((entry) => (
              <li
                key={entry.id}
                className="rounded-xl border border-line bg-surface-raised/65 p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-ink">{entry.name}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                      ~{entry.kcal} ккал · {entry.protein} г Б
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCafeteriaEntry(entry.id)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-subtle hover:text-terracotta"
                    aria-label={`Удалить ${entry.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Степпер -25 / +25 г и пресеты */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateCafeteriaEntryGrams(entry.id, entry.grams - 25)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink active:scale-[0.94]"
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
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink active:scale-[0.94]"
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
                        className={`rounded-lg border px-2 py-1 font-mono text-[11px] font-semibold tabular-nums ${
                          entry.grams === g
                            ? 'border-accent/55 bg-accent-soft text-accent-bright'
                            : 'border-line bg-surface text-ink-muted'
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
          <p className="mt-3 text-center text-xs text-ink-subtle">
            Пока пусто — нажми на блюда ниже, чтобы быстро собрать свой обед.
          </p>
        )}
      </section>

      {/* Переключатель-выручалка на случай рыбы/сосисок (можно скрыть в настройках) */}
      {state.tips.showCafeteriaWarning && (
        <section
          className={`card-contain rounded-2xl border p-3.5 ${
            todayLog.cafeteriaFallback
              ? 'border-terracotta/50 bg-terracotta-soft'
              : 'border-line bg-surface'
          }`}
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">
                  {todayLog.cafeteriaFallback
                    ? 'Сегодня в столовой было нелюбимое — добор дома'
                    : SUBSTITUTIONS.cafeteriaRescue.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  {todayLog.cafeteriaFallback
                    ? 'Вечером добавь +50 г курицы или баночку греческого йогурта, чтобы закрыть суточный белок.'
                    : SUBSTITUTIONS.cafeteriaRescue.text}
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleCafeteriaFallback}
            className={`mt-2.5 min-h-9 w-full rounded-xl border px-3 text-xs font-semibold active:scale-[0.98] ${
              todayLog.cafeteriaFallback
                ? 'border-terracotta/40 bg-surface text-ink'
                : 'border-line-strong bg-surface-raised text-ink'
            }`}
          >
            {todayLog.cafeteriaFallback
              ? 'Снять отметку добора'
              : 'Отметить: сегодня дали рыбу / сосиски'}
          </button>
        </section>
      )}

      {/* Быстрый выбор блюд столовой */}
      <section className="card-contain card-pad space-y-3 rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold tracking-wider text-ink-subtle uppercase">
            Добавить из столовой
          </h3>
          <button
            type="button"
            onClick={() => setShowCustomForm((v) => !v)}
            className={`flex min-h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${
              showCustomForm
                ? 'border-accent bg-accent-soft text-accent-bright'
                : 'border-line-strong bg-surface-raised text-ink'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Своё блюдо
          </button>
        </div>

        {/* Форма своего блюда столовой */}
        {showCustomForm && (
          <form
            onSubmit={handleAddCustom}
            className="space-y-2.5 rounded-xl border border-accent/40 bg-accent-soft/45 p-3"
          >
            <input
              type="text"
              required
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Название блюда (например: плов с курицей)"
              className="min-h-10 w-full rounded-xl border border-line bg-surface px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] text-ink-muted">
                Граммы
                <input
                  type="number"
                  min={20}
                  max={800}
                  value={customGrams}
                  onChange={(e) => setCustomGrams(Number(e.target.value) || 150)}
                  className="mt-1 min-h-9 w-full rounded-xl border border-line bg-surface px-2.5 font-mono text-xs text-ink"
                />
              </label>
              <label className="text-[11px] text-ink-muted">
                Ккал порции
                <input
                  type="number"
                  min={0}
                  max={1500}
                  value={customKcal}
                  onChange={(e) => setCustomKcal(Number(e.target.value) || 0)}
                  className="mt-1 min-h-9 w-full rounded-xl border border-line bg-surface px-2.5 font-mono text-xs text-ink"
                />
              </label>
              <label className="text-[11px] text-ink-muted">
                Белок (г)
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={customProtein}
                  onChange={(e) => setCustomProtein(Number(e.target.value) || 0)}
                  className="mt-1 min-h-9 w-full rounded-xl border border-line bg-surface px-2.5 font-mono text-xs text-ink"
                />
              </label>
            </div>
            <button
              type="submit"
              className="flex min-h-10 w-full items-center justify-center rounded-xl bg-accent px-3 text-xs font-bold text-accent-on active:scale-[0.98]"
            >
              Добавить к обеду
            </button>
          </form>
        )}

        {/* Фильтры категорий */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`shrink-0 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
              selectedCategory === 'all'
                ? 'border-accent bg-accent-soft text-accent-bright'
                : 'border-line bg-surface-raised text-ink-muted'
            }`}
          >
            Все
          </button>
          {CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                selectedCategory === cat
                  ? 'border-accent bg-accent-soft text-accent-bright'
                  : 'border-line bg-surface-raised text-ink-muted'
              }`}
            >
              {CAFETERIA_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        {/* Сетка блюд */}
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
                className="flex items-center justify-between gap-2 rounded-2xl bg-surface px-3.5 py-2.5 text-left transition-transform duration-100 active:scale-[0.96]"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ink">{item.name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-ink-subtle tabular-nums">
                    {item.defaultGrams} г · ~{kcal} ккал · {protein} г Б
                  </p>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-bright">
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
