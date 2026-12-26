import {
  AlertCircle,
  ArrowUpDown,
  Check,
  ChevronDown,
  Clock,
  Heart,
  Plus,
  Search,
  Timer,
  X,
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useTimerActions } from '../../context/TimerContext';
import {
  parsePrepMinutes,
  RECIPE_CATEGORY_LABELS,
  RECIPE_CATEGORY_ORDER,
  RECIPES,
  scaleIngredientLine,
} from '../../data/recipes';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import type { Recipe, RecipeCategory } from '../../types/app';
import { computeLiquidEntryHydration } from '../../utils/hydration';
import { getRecipeDislikedHits } from '../../utils/recipeMatcher';

type RecipeSmartFilter =
  | 'all'
  | 'favorites'
  | RecipeCategory
  | 'fast15'
  | 'highProtein'
  | 'bulking';

type RecipeSortMode = 'default' | 'time' | 'kcal' | 'protein';

const PORTION_OPTIONS = [1, 1.5, 2] as const;
const DEFAULT_RECIPE_GRAMS = 300;

const SORT_LABELS: Record<RecipeSortMode, string> = {
  default: 'По порядку',
  time: 'Быстрее',
  kcal: 'Ккал ↓',
  protein: 'Белок ↓',
};

const RecipeAccordionCard = memo(function RecipeAccordionCard({
  recipe,
  isFavorite,
  dislikedHits,
  onToggleFavorite,
  onStartTimer,
  onLogRecipe,
}: {
  recipe: Recipe;
  isFavorite: boolean;
  dislikedHits: string[];
  onToggleFavorite: (id: string) => void;
  onStartTimer: (sec: number, label: string) => void;
  onLogRecipe: (
    recipe: Recipe,
    grams: number,
    ratio: number,
    e: React.MouseEvent<HTMLButtonElement>,
  ) => void;
}) {
  const [open, setOpen] = useState(false);
  const [multiplier, setMultiplier] = useState<number>(1);
  const [gramsOverride, setGramsOverride] = useState<number | null>(null);
  const [gramsText, setGramsText] = useState(String(DEFAULT_RECIPE_GRAMS));
  const [loggedJustNow, setLoggedJustNow] = useState(false);

  const effectiveGrams =
    gramsOverride !== null ? gramsOverride : Math.round(DEFAULT_RECIPE_GRAMS * multiplier);
  const effectiveRatio = effectiveGrams / DEFAULT_RECIPE_GRAMS;

  const scaledKcal = Math.round(recipe.kcal * effectiveRatio);
  const scaledProtein = Math.round(recipe.protein * effectiveRatio);
  const scaledFat = Math.round(recipe.fat * effectiveRatio);
  const scaledCarbs = Math.round(recipe.carbs * effectiveRatio);

  const handleManualGrams = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 4);
    setGramsText(digits);
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      setGramsOverride(Math.max(20, Math.min(2500, parsed)));
    }
  };

  const handleSelectMultiplier = (m: number) => {
    setGramsOverride(null);
    setMultiplier(m);
    setGramsText(String(Math.round(DEFAULT_RECIPE_GRAMS * m)));
  };

  const handleLogClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    onLogRecipe(recipe, effectiveGrams, effectiveRatio, e);
    setLoggedJustNow(true);
    window.setTimeout(() => setLoggedJustNow(false), 1800);
  };

  return (
    <article className="card-contain py-3.5">
      <details
        className="disclosure"
        onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
              <span className="font-bold text-ink-muted">
                {RECIPE_CATEGORY_LABELS[recipe.category]}
              </span>
              <span className="inline-flex items-center gap-1 metric-inline text-ink-subtle">
                <Clock className="h-3 w-3" />
                {recipe.prepTime}
              </span>
              <span className="metric-inline font-bold text-accent-bright">
                {recipe.kcal} ккал · Б {recipe.protein} г
              </span>
            </div>
            <h3 className="mt-1 text-[15px] leading-snug font-semibold text-ink">{recipe.title}</h3>
            {dislikedHits.length > 0 && (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-terracotta">
                <AlertCircle className="h-3 w-3" /> {dislikedHits.join(', ')}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1 pt-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleFavorite(recipe.id);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-100 active:scale-[0.88] ${
                isFavorite
                  ? 'bg-creatine-soft text-creatine-bright'
                  : 'text-ink-subtle hover:text-ink'
              }`}
              aria-label={isFavorite ? 'Убрать из избранного' : 'Добавить в избранное'}
              aria-pressed={isFavorite}
            >
              <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
            <ChevronDown className="disclosure-chevron h-4 w-4 text-ink-subtle" />
          </div>
        </summary>

        {open && (
          <div className="mt-3 space-y-3.5 rounded-[22px] bg-surface p-3.5">
            {/* Порции ×1 / ×1,5 / ×2 + живой пересчёт КБЖУ */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5 metric-inline text-[11px] text-ink-muted">
                <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent-bright">
                  {scaledKcal} ккал
                </span>
                <span className="rounded-full bg-surface-raised px-2 py-0.5">
                  Б {scaledProtein}
                </span>
                <span className="rounded-full bg-surface-raised px-2 py-0.5">Ж {scaledFat}</span>
                <span className="rounded-full bg-surface-raised px-2 py-0.5">У {scaledCarbs}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="inline-flex rounded-full bg-surface-raised p-0.5">
                  {PORTION_OPTIONS.map((m) => {
                    const active = gramsOverride === null && multiplier === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleSelectMultiplier(m)}
                        className={`rounded-full px-2 py-1 metric-inline text-[11px] font-semibold transition-transform duration-100 active:scale-[0.94] ${
                          active ? 'bg-accent text-accent-on' : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        ×{String(m).replace('.', ',')}
                      </button>
                    );
                  })}
                </div>
                <label className="inline-flex items-center gap-1 rounded-full bg-surface-raised px-2 py-0.5 metric-inline text-[11px] text-ink-subtle">
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={gramsText}
                    onChange={(e) => handleManualGrams(e.target.value)}
                    onBlur={() => setGramsText(String(effectiveGrams))}
                    aria-label={`Вес порции для ${recipe.title}`}
                    className="w-11 bg-transparent text-center metric-inline text-[11px] font-semibold text-ink focus:outline-none"
                  />
                  <span>г</span>
                </label>
              </div>
            </div>

            <p className="text-[11px] text-ink-subtle">{recipe.yieldNote}</p>

            <div>
              <p className="text-xs font-semibold text-ink">
                Ингредиенты
                {gramsOverride !== null
                  ? ` (${effectiveGrams} г)`
                  : multiplier !== 1
                    ? ` (×${String(multiplier).replace('.', ',')})`
                    : ''}
              </p>
              <ul className="mt-1.5 space-y-1">
                {recipe.ingredients.map((ing) => (
                  <li key={ing} className="flex gap-2 text-xs text-ink-muted">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent-bright" />
                    <span>{scaleIngredientLine(ing, effectiveRatio)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold text-ink">Приготовление</p>
              <ol className="mt-1.5 space-y-1.5">
                {recipe.steps.map((step, i) => (
                  <li key={step} className="flex gap-2 text-xs leading-relaxed text-ink">
                    <span className="metric-inline text-[11px] font-bold text-accent-bright">
                      {i + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="flex gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleLogClick}
                className={`btn-primary flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold ${
                  loggedJustNow ? 'bg-sage text-sage-on' : 'bg-accent text-accent-on'
                }`}
              >
                {loggedJustNow ? (
                  <>
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                    Записано в день
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                    Приготовил → в дневник
                  </>
                )}
              </button>

              {recipe.timerSeconds && (
                <button
                  type="button"
                  onClick={() =>
                    onStartTimer(recipe.timerSeconds ?? 300, recipe.timerLabel ?? recipe.title)
                  }
                  className="btn-subtle flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-surface-raised px-3.5 text-xs font-bold text-ink"
                  aria-label="Запустить таймер готовки"
                >
                  <Timer className="h-3.5 w-3.5 text-accent-bright" />
                  Таймер
                </button>
              )}
            </div>
          </div>
        )}
      </details>
    </article>
  );
});

export function RecipesSection() {
  const { state, toggleFavoriteRecipe, addFreeFoodEntries } = useApp();
  const { startTimer } = useTimerActions();

  const [filter, setFilter] = useState<RecipeSmartFilter>('all');
  const [sortMode, setSortMode] = useState<RecipeSortMode>('default');
  const [search, setSearch] = useState('');
  // Поэтапный рендер стартовой порции карточек (0 Long Tasks при 4× CPU throttling)
  const [visibleCount, setVisibleCount] = useState(6);

  useEffect(() => {
    const t1 = window.setTimeout(() => setVisibleCount((c) => Math.max(c, 14)), 45);
    const t2 = window.setTimeout(() => setVisibleCount((c) => Math.max(c, 24)), 105);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  const favSet = useMemo(() => new Set(state.favoriteRecipeIds), [state.favoriteRecipeIds]);

  const handleSelectFilter = (next: RecipeSmartFilter) => {
    setFilter(next);
    setVisibleCount(24);
  };

  const handleSelectSort = (next: RecipeSortMode) => {
    setSortMode(next);
    setVisibleCount(24);
  };

  const handleSearchChange = (next: string) => {
    setSearch(next);
    setVisibleCount(24);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = RECIPES.filter((r) => {
      if (filter === 'favorites' && !favSet.has(r.id)) return false;
      if (filter === 'fast15' && parsePrepMinutes(r.prepTime) > 15) return false;
      if (filter === 'highProtein' && r.protein < 30) return false;
      if (filter === 'bulking' && r.kcal < 550) return false;
      if (
        (filter === 'breakfast' ||
          filter === 'snack' ||
          filter === 'main' ||
          filter === 'evening') &&
        r.category !== filter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.ingredientTags.some((t) => t.toLowerCase().includes(q)) ||
        r.ingredients.some((i) => i.toLowerCase().includes(q))
      );
    });

    if (sortMode === 'time') {
      return [...list].sort((a, b) => parsePrepMinutes(a.prepTime) - parsePrepMinutes(b.prepTime));
    }
    if (sortMode === 'kcal') {
      return [...list].sort((a, b) => b.kcal - a.kcal);
    }
    if (sortMode === 'protein') {
      return [...list].sort((a, b) => b.protein - a.protein);
    }
    return list;
  }, [filter, sortMode, search, favSet]);

  const handleStartCookTimer = useCallback(
    (sec: number, label: string) => {
      startTimer('cook', label, sec);
    },
    [startTimer],
  );

  const handleLogRecipe = useCallback(
    (recipe: Recipe, grams: number, ratio: number, e: React.MouseEvent<HTMLButtonElement>) => {
      const kcal = Math.round(recipe.kcal * ratio);
      const hydration = computeLiquidEntryHydration({
        name: recipe.title,
        unit: 'g',
        amount: grams,
        kcal,
      });
      addFreeFoodEntries([
        {
          name: recipe.title,
          grams,
          isLiquid: hydration.hydrationMl > 0,
          unitSummary: `${grams} ${hydration.hydrationMl > 0 ? 'мл' : 'г'}`,
          kcal,
          protein: Math.round(recipe.protein * ratio),
          fat: Math.round(recipe.fat * ratio),
          carbs: Math.round(recipe.carbs * ratio),
          hydrationMl: hydration.hydrationMl > 0 ? hydration.hydrationMl : undefined,
          source: 'recipe',
        },
      ]);
      emitParticlesFromEvent(e, 'meal');
      if (hydration.hydrationMl > 0) {
        emitParticlesFromEvent(e, 'water');
      }
    },
    [addFreeFoodEntries],
  );

  const filterChips: { id: RecipeSmartFilter; label: string }[] = [
    { id: 'all', label: `Все · ${RECIPES.length}` },
    { id: 'favorites', label: `Избранное${favSet.size > 0 ? ` · ${favSet.size}` : ''}` },
    ...RECIPE_CATEGORY_ORDER.map((cat) => ({
      id: cat as RecipeSmartFilter,
      label: RECIPE_CATEGORY_LABELS[cat],
    })),
    { id: 'fast15', label: 'До 15 мин' },
    { id: 'highProtein', label: 'Белок 30+ г' },
    { id: 'bulking', label: 'Набор 550+' },
  ];

  return (
    <div className="space-y-3.5">
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="text"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder={`Поиск среди ${RECIPES.length} рецептов...`}
            className="min-h-11 w-full rounded-2xl bg-surface py-2 pr-9 pl-10 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
          />
          {search && (
            <button
              type="button"
              onClick={() => handleSearchChange('')}
              className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-surface-raised text-ink-muted hover:text-ink"
              aria-label="Очистить поиск"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Умные фильтры (горизонтальный скролл со snap-proximity) */}
        <div className="no-scrollbar flex snap-x snap-proximity gap-1.5 overflow-x-auto pb-0.5">
          {filterChips.map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => handleSelectFilter(chip.id)}
                className={`shrink-0 snap-start rounded-full px-3.5 py-1.5 text-xs font-bold ${
                  active
                    ? 'btn-primary bg-accent text-accent-on'
                    : 'btn-subtle bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Компактная строка количества + сортировка */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold text-ink-muted">
            Показано: <span className="metric-inline text-ink">{filtered.length}</span>
          </p>
          <div className="flex items-center gap-1">
            <ArrowUpDown className="h-3 w-3 text-ink-subtle" />
            {(['default', 'time', 'kcal', 'protein'] as RecipeSortMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleSelectSort(mode)}
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                  sortMode === mode
                    ? 'bg-accent-soft text-accent-bright'
                    : 'text-ink-subtle hover:text-ink'
                }`}
              >
                {SORT_LABELS[mode]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length > 0 ? (
        <div className="space-y-3">
          <div className="divide-y divide-line border-y border-line">
            {filtered.slice(0, visibleCount).map((recipe) => (
              <RecipeAccordionCard
                key={recipe.id}
                recipe={recipe}
                isFavorite={favSet.has(recipe.id)}
                dislikedHits={getRecipeDislikedHits(recipe, state.dislikedFoods)}
                onToggleFavorite={toggleFavoriteRecipe}
                onStartTimer={handleStartCookTimer}
                onLogRecipe={handleLogRecipe}
              />
            ))}
          </div>
          {filtered.length > visibleCount && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 30)}
                className="btn-subtle min-h-11 flex-1 rounded-2xl bg-surface px-4 text-xs font-semibold text-ink"
              >
                Показать ещё · осталось {filtered.length - visibleCount}
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(filtered.length)}
                className="btn-subtle min-h-11 rounded-2xl bg-surface px-3.5 text-xs font-bold text-ink-muted hover:text-ink"
              >
                Все
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-surface p-5 text-center text-xs text-ink-muted">
          {filter === 'favorites'
            ? 'Пока нет избранных рецептов — нажми сердечко на любом блюде.'
            : 'По этому фильтру ничего не нашлось.'}
        </div>
      )}
    </div>
  );
}
