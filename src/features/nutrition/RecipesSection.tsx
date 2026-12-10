import { AlertCircle, ChevronDown, Clock, Search, ShoppingBasket, Timer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useTimerActions } from '../../context/TimerContext';
import { RECIPE_CATEGORY_LABELS, RECIPE_CATEGORY_ORDER, RECIPES } from '../../data/recipes';
import type { Recipe, RecipeCategory } from '../../types/app';
import { getRecipeDislikedHits } from '../../utils/recipeMatcher';
import { DislikesEditor } from './DislikesEditor';

function RecipeAccordionCard({
  recipe,
  dislikedHits,
  onStartTimer,
  onAddToShopping,
}: {
  recipe: Recipe;
  dislikedHits: string[];
  onStartTimer: (sec: number, label: string) => void;
  onAddToShopping: (recipe: Recipe) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <article className="card-contain rounded-2xl border border-line bg-surface px-3.5 py-3">
      <details
        className="disclosure"
        onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-surface-raised px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                {RECIPE_CATEGORY_LABELS[recipe.category]}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-subtle tabular-nums">
                <Clock className="h-3 w-3" />
                {recipe.prepTime}
              </span>
              <span className="font-mono text-[11px] font-semibold text-accent-bright tabular-nums">
                ~{recipe.kcal} ккал · {recipe.protein} г Б
              </span>
            </div>
            <h3 className="mt-1.5 text-sm leading-snug font-bold text-ink">{recipe.title}</h3>
            <p className="mt-0.5 text-xs text-ink-muted">{recipe.yieldNote}</p>
            {dislikedHits.length > 0 && (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-terracotta">
                <AlertCircle className="h-3 w-3" /> Содержит: {dislikedHits.join(', ')}
              </p>
            )}
          </div>
          <ChevronDown className="disclosure-chevron mt-1 h-4 w-4 shrink-0 text-ink-subtle" />
        </summary>

        {open && (
          <div className="mt-3 space-y-3 border-t border-line pt-3">
            <div className="flex flex-wrap gap-2 font-mono text-[11px] text-ink-muted tabular-nums">
              <span className="rounded-lg bg-surface-raised px-2 py-1">Б {recipe.protein} г</span>
              <span className="rounded-lg bg-surface-raised px-2 py-1">Ж {recipe.fat} г</span>
              <span className="rounded-lg bg-surface-raised px-2 py-1">У {recipe.carbs} г</span>
            </div>

            <div>
              <p className="text-[11px] font-bold tracking-wider text-ink-subtle uppercase">
                Ингредиенты
              </p>
              <ul className="mt-1.5 space-y-1">
                {recipe.ingredients.map((ing) => (
                  <li key={ing} className="flex gap-2 text-xs text-ink">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent-bright" />
                    <span>{ing}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-[11px] font-bold tracking-wider text-ink-subtle uppercase">
                Приготовление
              </p>
              <ol className="mt-1.5 space-y-1.5">
                {recipe.steps.map((step, i) => (
                  <li key={step} className="flex gap-2 text-xs leading-relaxed text-ink">
                    <span className="font-mono text-[11px] font-bold text-accent-bright">
                      {i + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="flex flex-wrap gap-2">
              {recipe.timerSeconds && (
                <button
                  type="button"
                  onClick={() =>
                    onStartTimer(recipe.timerSeconds ?? 300, recipe.timerLabel ?? recipe.title)
                  }
                  className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-steel px-3 text-xs font-bold text-steel-on active:scale-[0.97]"
                >
                  <Timer className="h-3.5 w-3.5" />
                  Таймер
                </button>
              )}
              <button
                type="button"
                onClick={() => onAddToShopping(recipe)}
                className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface-raised px-3 text-xs font-semibold text-ink active:scale-[0.97]"
              >
                <ShoppingBasket className="h-3.5 w-3.5 text-accent-bright" />В покупки
              </button>
            </div>
          </div>
        )}
      </details>
    </article>
  );
}

export function RecipesSection() {
  const { state, addRecipeIngredientsToShopping } = useApp();
  const { startTimer } = useTimerActions();

  const [category, setCategory] = useState<RecipeCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return RECIPES.filter((r) => {
      if (category !== 'all' && r.category !== category) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.ingredientTags.some((t) => t.toLowerCase().includes(q)) ||
        r.ingredients.some((i) => i.toLowerCase().includes(q))
      );
    });
  }, [category, search]);

  const handleAddToShopping = (recipe: Recipe) => {
    const { added, unchecked } = addRecipeIngredientsToShopping(recipe.shoppingEntries);
    const total = added + unchecked;
    setToast(
      total > 0
        ? `В список покупок добавлено: ${total} поз.`
        : 'Все продукты уже в активном списке покупок',
    );
    window.setTimeout(() => setToast(null), 2600);
  };

  return (
    <div className="space-y-3">
      {/* Поиск и категории */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск среди 24 рецептов без блендера..."
            className="min-h-10 w-full rounded-xl border border-line bg-surface py-2 pr-3 pl-9 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
        </div>

        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
              category === 'all'
                ? 'border-accent bg-accent-soft text-accent-bright'
                : 'border-line bg-surface text-ink-muted'
            }`}
          >
            Все ({RECIPES.length})
          </button>
          {RECIPE_CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                category === cat
                  ? 'border-accent bg-accent-soft text-accent-bright'
                  : 'border-line bg-surface text-ink-muted'
              }`}
            >
              {RECIPE_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-sage/40 bg-sage-soft px-3.5 py-2 text-xs font-semibold text-sage">
          {toast}
        </div>
      )}

      {/* Список рецептов */}
      <div className="space-y-2.5">
        {filtered.map((recipe) => (
          <RecipeAccordionCard
            key={recipe.id}
            recipe={recipe}
            dislikedHits={getRecipeDislikedHits(recipe, state.dislikedFoods)}
            onStartTimer={(sec, label) => startTimer('cook', label, sec)}
            onAddToShopping={handleAddToShopping}
          />
        ))}
      </div>

      {/* Быстрый редактор нелюбимых продуктов */}
      <DislikesEditor />
    </div>
  );
}
