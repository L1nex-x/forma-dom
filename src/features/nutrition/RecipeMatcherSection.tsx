import {
  AlertCircle,
  Check,
  ChevronDown,
  Clock,
  Search,
  ShoppingBasket,
  Timer,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useTimerActions } from '../../context/TimerContext';
import { INGREDIENT_CHIPS, RECIPES } from '../../data/recipes';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import { matchRecipesByIngredients, type RecipeMatchResult } from '../../utils/recipeMatcher';

function MatchRecipeCard({
  match,
  onAddShopping,
  onStartTimer,
}: {
  match: RecipeMatchResult;
  onAddShopping: (recipeId: string) => void;
  onStartTimer: (sec: number, label: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const { recipe, matchPercent, missingTags, dislikedHits } = match;

  const badgeClass =
    matchPercent === 100
      ? 'bg-sage-soft text-sage'
      : matchPercent >= 60
        ? 'bg-accent-soft text-accent-bright'
        : 'bg-surface-raised text-ink-muted';

  return (
    <article className="card-contain py-3.5">
      <details
        className="disclosure"
        onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span
                className={`rounded-full px-2 py-0.5 font-mono font-extrabold tabular-nums ${badgeClass}`}
              >
                {matchPercent}%
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-ink-subtle tabular-nums">
                <Clock className="h-3 w-3" />
                {recipe.prepTime}
              </span>
              <span className="font-mono text-ink-muted tabular-nums">
                {recipe.kcal} ккал · Б {recipe.protein} г
              </span>
            </div>

            <h3 className="mt-1.5 text-[15px] leading-snug font-extrabold text-ink">
              {recipe.title}
            </h3>

            {missingTags.length > 0 ? (
              <p className="mt-1 text-[11px] leading-snug text-ink-muted">
                <span className="text-ink-subtle">Нет: </span>
                {missingTags.map((tag, i) => {
                  const sub = recipe.substitutes?.[tag];
                  return (
                    <span key={tag}>
                      {i > 0 ? ', ' : ''}
                      <span className="font-semibold text-ink">{tag}</span>
                      {sub ? <span className="text-ink-subtle"> ({sub})</span> : null}
                    </span>
                  );
                })}
              </p>
            ) : (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-sage">
                <Check className="h-3 w-3" /> Всё есть дома
              </p>
            )}

            {dislikedHits.length > 0 && (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-terracotta">
                <AlertCircle className="h-3 w-3" />
                {dislikedHits.join(', ')}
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

            <div className="flex flex-wrap gap-2">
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
                onClick={() => onAddShopping(recipe.id)}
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

export function RecipeMatcherSection() {
  const { state, addRecipeIngredientsToShopping } = useApp();
  const { startTimer } = useTimerActions();

  const [selectedTags, setSelectedTags] = useState<string[]>(['курица', 'сыр']);
  const [searchQuery, setSearchQuery] = useState('');
  const [hideDisliked, setHideDisliked] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const matches = useMemo(
    () =>
      matchRecipesByIngredients(
        RECIPES,
        selectedTags,
        searchQuery,
        state.dislikedFoods,
        hideDisliked,
      ),
    [selectedTags, searchQuery, state.dislikedFoods, hideDisliked],
  );

  const handleAddShopping = (recipeId: string) => {
    const recipe = RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return;
    const { added, unchecked } = addRecipeIngredientsToShopping(recipe.shoppingEntries);
    const total = added + unchecked;
    setToast(total > 0 ? `В покупки: +${total}` : 'Уже в списке покупок');
    window.setTimeout(() => setToast(null), 2400);
  };

  return (
    <div className="space-y-4">
      <section className="card-contain space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold text-ink">Что есть дома</h2>
          {(selectedTags.length > 0 || searchQuery.trim()) && (
            <button
              type="button"
              onClick={() => {
                setSelectedTags([]);
                setSearchQuery('');
              }}
              className="flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-[11px] font-bold text-ink-muted hover:text-ink"
            >
              <X className="h-3 w-3" />
              Сброс
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="курица, макароны, сыр..."
            className="min-h-11 w-full rounded-2xl bg-surface py-2 pr-3 pl-10 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {INGREDIENT_CHIPS.map((chip) => {
            const active = selectedTags.includes(chip);
            const isDisliked = state.dislikedFoods.includes(chip.toLowerCase());
            return (
              <button
                key={chip}
                type="button"
                onClick={() => toggleTag(chip)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition-transform duration-100 active:scale-[0.95] ${
                  active
                    ? 'bg-accent text-accent-on'
                    : isDisliked
                      ? 'bg-surface/50 text-ink-subtle line-through'
                      : 'bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                {chip}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
          <span className="text-xs font-semibold text-ink-muted">
            Скрывать нелюбимое ({state.dislikedFoods.length})
          </span>
          <ToggleSwitch
            checked={hideDisliked}
            onChange={() => setHideDisliked((v) => !v)}
            label="Скрывать рецепты с нелюбимыми продуктами"
          />
        </div>
      </section>

      {toast && (
        <div className="animate-reveal rounded-2xl bg-sage-soft px-3.5 py-2 text-xs font-bold text-sage">
          {toast}
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-ink-muted">
          Найдено: <span className="font-mono text-ink tabular-nums">{matches.length}</span>
        </p>
      </div>

      {matches.length > 0 ? (
        <div className="divide-y divide-line border-y border-line">
          {matches.map((match) => (
            <MatchRecipeCard
              key={match.recipe.id}
              match={match}
              onAddShopping={handleAddShopping}
              onStartTimer={(sec, label) => startTimer('cook', label, sec)}
            />
          ))}
        </div>
      ) : (
        <p className="py-4 text-center text-xs text-ink-muted">
          Ничего не подошло — убери пару тегов или выключи фильтр.
        </p>
      )}
    </div>
  );
}
