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
    <article className="card-contain py-3.5">
      <details
        className="disclosure"
        onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
              <span className="font-bold text-ink-muted">
                {RECIPE_CATEGORY_LABELS[recipe.category]}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-ink-subtle tabular-nums">
                <Clock className="h-3 w-3" />
                {recipe.prepTime}
              </span>
              <span className="font-mono font-bold text-accent-bright tabular-nums">
                {recipe.kcal} ккал · Б {recipe.protein} г
              </span>
            </div>
            <h3 className="mt-1 text-[15px] leading-snug font-extrabold text-ink">
              {recipe.title}
            </h3>
            {dislikedHits.length > 0 && (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-terracotta">
                <AlertCircle className="h-3 w-3" /> {dislikedHits.join(', ')}
              </p>
            )}
          </div>
          <ChevronDown className="disclosure-chevron mt-1 h-4 w-4 shrink-0 text-ink-subtle" />
        </summary>

        {open && (
          <div className="mt-3 space-y-3 rounded-[20px] bg-surface p-3.5">
            <div className="flex flex-wrap gap-2 font-mono text-[11px] text-ink-muted tabular-nums">
              <span className="rounded-full bg-surface-raised px-2.5 py-0.5">
                Б {recipe.protein} г
              </span>
              <span className="rounded-full bg-surface-raised px-2.5 py-0.5">Ж {recipe.fat} г</span>
              <span className="rounded-full bg-surface-raised px-2.5 py-0.5">
                У {recipe.carbs} г
              </span>
              <span className="rounded-full bg-surface-raised px-2.5 py-0.5 text-ink-subtle">
                {recipe.yieldNote}
              </span>
            </div>

            <div>
              <p className="text-xs font-extrabold text-ink">Ингредиенты</p>
              <ul className="mt-1.5 space-y-1">
                {recipe.ingredients.map((ing) => (
                  <li key={ing} className="flex gap-2 text-xs text-ink-muted">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent-bright" />
                    <span>{ing}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-xs font-extrabold text-ink">Приготовление</p>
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

            <div className="flex flex-wrap gap-2 pt-0.5">
              {recipe.timerSeconds && (
                <button
                  type="button"
                  onClick={() =>
                    onStartTimer(recipe.timerSeconds ?? 300, recipe.timerLabel ?? recipe.title)
                  }
                  className="btn-primary flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-extrabold text-accent-on"
                >
                  <Timer className="h-3.5 w-3.5" />
                  Таймер
                </button>
              )}
              <button
                type="button"
                onClick={() => onAddToShopping(recipe)}
                className="btn-subtle flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-surface-raised px-3 text-xs font-bold text-ink"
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
    setToast(total > 0 ? `В покупки: +${total}` : 'Уже в списке покупок');
    window.setTimeout(() => setToast(null), 2400);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск рецепта..."
            className="min-h-11 w-full rounded-2xl bg-surface py-2 pr-3 pl-10 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold ${
              category === 'all'
                ? 'bg-accent text-accent-on'
                : 'bg-surface text-ink-muted hover:text-ink'
            }`}
          >
            Все · {RECIPES.length}
          </button>
          {RECIPE_CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold ${
                category === cat
                  ? 'bg-accent text-accent-on'
                  : 'bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              {RECIPE_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div className="animate-reveal rounded-2xl bg-sage-soft px-3.5 py-2 text-xs font-bold text-sage">
          {toast}
        </div>
      )}

      <div className="divide-y divide-line border-y border-line">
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

      <DislikesEditor />
    </div>
  );
}
