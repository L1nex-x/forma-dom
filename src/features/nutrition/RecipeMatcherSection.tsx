import {
  AlertCircle,
  Check,
  ChevronDown,
  Clock,
  Search,
  ShoppingBasket,
  Sparkles,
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
      ? 'bg-sage-soft text-sage border-sage/35'
      : matchPercent >= 60
        ? 'bg-accent-soft text-accent-bright border-accent/35'
        : 'bg-surface-raised text-ink-muted border-line';

  return (
    <article className="card-contain rounded-2xl border border-line bg-surface px-3.5 py-3">
      <details
        className="disclosure"
        onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${badgeClass}`}
              >
                {matchPercent}%
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-subtle tabular-nums">
                <Clock className="h-3 w-3" />
                {recipe.prepTime}
              </span>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                ~{recipe.kcal} ккал · {recipe.protein} г Б
              </span>
            </div>

            <h3 className="mt-1.5 text-sm leading-snug font-bold text-ink">{recipe.title}</h3>

            {missingTags.length > 0 ? (
              <p className="mt-1 text-[11px] leading-snug text-ink-muted">
                <span className="text-ink-subtle">Не хватает: </span>
                {missingTags.map((tag, i) => {
                  const sub = recipe.substitutes?.[tag];
                  return (
                    <span key={tag}>
                      {i > 0 ? ', ' : ''}
                      <span className="font-semibold text-ink">{tag}</span>
                      {sub ? <span className="text-ink-subtle"> (или {sub})</span> : null}
                    </span>
                  );
                })}
              </p>
            ) : (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-sage">
                <Check className="h-3 w-3" /> Все основные продукты есть дома
              </p>
            )}

            {dislikedHits.length > 0 && (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-terracotta">
                <AlertCircle className="h-3 w-3" />
                Есть нелюбимое: {dislikedHits.join(', ')}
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
                Как приготовить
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
                  Таймер готовки
                </button>
              )}
              <button
                type="button"
                onClick={() => onAddShopping(recipe.id)}
                className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface-raised px-3 text-xs font-semibold text-ink active:scale-[0.97]"
              >
                <ShoppingBasket className="h-3.5 w-3.5 text-accent-bright" />В список покупок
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
    setToast(
      total > 0
        ? `Добавлено в покупки: ${total} поз.`
        : 'Все продукты уже есть в активном списке покупок',
    );
    window.setTimeout(() => setToast(null), 2600);
  };

  return (
    <div className="space-y-3">
      {/* Панель выбора продуктов */}
      <section className="card-contain card-pad space-y-3 rounded-2xl border border-line bg-surface">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-accent-bright" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-ink">Что приготовить из того, что есть</h2>
              <p className="text-[11px] text-ink-muted">
                Выбери продукты дома — сразу подберу лучшие блюда офлайн
              </p>
            </div>
          </div>
          {(selectedTags.length > 0 || searchQuery.trim()) && (
            <button
              type="button"
              onClick={() => {
                setSelectedTags([]);
                setSearchQuery('');
              }}
              className="flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface-raised px-2 py-1 text-[11px] font-medium text-ink-muted hover:text-ink"
            >
              <X className="h-3 w-3" />
              Сброс
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Впиши продукты через запятую (курица, макароны, сыр)..."
            className="min-h-10 w-full rounded-xl border border-line bg-surface-raised py-2 pr-3 pl-9 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
        </div>

        {/* Теги продуктов */}
        <div className="flex flex-wrap gap-1.5">
          {INGREDIENT_CHIPS.map((chip) => {
            const active = selectedTags.includes(chip);
            const isDisliked = state.dislikedFoods.includes(chip.toLowerCase());
            return (
              <button
                key={chip}
                type="button"
                onClick={() => toggleTag(chip)}
                className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-transform duration-100 active:scale-[0.96] ${
                  active
                    ? 'border-accent/60 bg-accent-soft text-accent-bright'
                    : isDisliked
                      ? 'border-terracotta/30 bg-surface-raised/40 text-ink-subtle line-through'
                      : 'border-line bg-surface-raised text-ink-muted hover:text-ink'
                }`}
              >
                {chip}
              </button>
            );
          })}
        </div>

        {/* Фильтр нелюбимого */}
        <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
          <span className="text-xs text-ink-muted">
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
        <div className="rounded-xl border border-sage/40 bg-sage-soft px-3.5 py-2 text-xs font-semibold text-sage">
          {toast}
        </div>
      )}

      {/* Результаты подбора */}
      <div className="flex items-center justify-between px-1">
        <p className="text-xs font-semibold text-ink-muted">
          Подходящих рецептов: <span className="font-mono text-ink">{matches.length}</span>
        </p>
        <p className="text-[11px] text-ink-subtle">От большего совпадения</p>
      </div>

      <div className="space-y-2.5">
        {matches.map((match) => (
          <MatchRecipeCard
            key={match.recipe.id}
            match={match}
            onAddShopping={handleAddShopping}
            onStartTimer={(sec, label) => startTimer('cook', label, sec)}
          />
        ))}

        {matches.length === 0 && (
          <div className="rounded-2xl border border-line bg-surface p-6 text-center">
            <p className="text-sm font-semibold text-ink">Ничего не подошло</p>
            <p className="mt-1 text-xs text-ink-muted">
              Убери пару продуктов или выключи фильтр нелюбимого.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
