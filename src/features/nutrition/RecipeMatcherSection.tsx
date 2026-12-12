import {
  AlertCircle,
  Check,
  ChevronDown,
  Clock,
  Heart,
  Plus,
  Search,
  Timer,
  X,
} from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useTimerActions } from '../../context/TimerContext';
import { INGREDIENT_CHIPS, RECIPES, scaleIngredientLine } from '../../data/recipes';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import type { Recipe } from '../../types/app';
import { matchRecipesByIngredients, type RecipeMatchResult } from '../../utils/recipeMatcher';

const PORTION_OPTIONS = [1, 1.5, 2] as const;

const MatchRecipeCard = memo(function MatchRecipeCard({
  match,
  isFavorite,
  onToggleFavorite,
  onStartTimer,
  onLogRecipe,
}: {
  match: RecipeMatchResult;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onStartTimer: (sec: number, label: string) => void;
  onLogRecipe: (recipe: Recipe, multiplier: number, e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [multiplier, setMultiplier] = useState<number>(1);
  const [loggedJustNow, setLoggedJustNow] = useState(false);
  const { recipe, matchPercent, missingTags, dislikedHits } = match;

  const badgeClass =
    matchPercent === 100
      ? 'bg-sage-soft text-sage'
      : matchPercent >= 60
        ? 'bg-accent-soft text-accent-bright'
        : 'bg-surface-raised text-ink-muted';

  const scaledKcal = Math.round(recipe.kcal * multiplier);
  const scaledProtein = Math.round(recipe.protein * multiplier);
  const scaledFat = Math.round(recipe.fat * multiplier);
  const scaledCarbs = Math.round(recipe.carbs * multiplier);

  return (
    <article className="card-contain py-3.5">
      <details
        className="disclosure"
        onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="flex items-start justify-between gap-2">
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

          <div className="flex shrink-0 items-center gap-1 pt-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleFavorite(recipe.id);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-full ${
                isFavorite
                  ? 'bg-creatine-soft text-creatine-bright'
                  : 'text-ink-subtle hover:text-ink'
              }`}
              aria-label={isFavorite ? 'Убрать из избранного' : 'В избранное'}
            >
              <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
            <ChevronDown className="disclosure-chevron h-4 w-4 text-ink-subtle" />
          </div>
        </summary>

        {open && (
          <div className="mt-3 space-y-3 rounded-[20px] bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5 font-mono text-[11px] text-ink-muted tabular-nums">
                <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-extrabold text-accent-bright">
                  {scaledKcal} ккал
                </span>
                <span className="rounded-full bg-surface-raised px-2 py-0.5">
                  Б {scaledProtein}
                </span>
                <span className="rounded-full bg-surface-raised px-2 py-0.5">Ж {scaledFat}</span>
                <span className="rounded-full bg-surface-raised px-2 py-0.5">У {scaledCarbs}</span>
              </div>

              <div className="inline-flex rounded-full bg-surface-raised p-0.5">
                {PORTION_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMultiplier(m)}
                    className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-extrabold tabular-nums ${
                      multiplier === m
                        ? 'bg-accent text-accent-on'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    ×{String(m).replace('.', ',')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-extrabold text-ink">Ингредиенты</p>
              <ul className="mt-1.5 space-y-1">
                {recipe.ingredients.map((ing) => (
                  <li key={ing} className="flex gap-2 text-xs text-ink-muted">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent-bright" />
                    <span>{scaleIngredientLine(ing, multiplier)}</span>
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

            <div className="flex gap-2">
              <button
                type="button"
                onClick={(e) => {
                  onLogRecipe(recipe, multiplier, e);
                  setLoggedJustNow(true);
                  window.setTimeout(() => setLoggedJustNow(false), 1800);
                }}
                className={`btn-primary flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold ${
                  loggedJustNow ? 'bg-sage text-sage-on' : 'bg-accent text-accent-on'
                }`}
              >
                {loggedJustNow ? (
                  <>
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                    Записано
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
                  className="btn-subtle flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-surface-raised px-3 text-xs font-bold text-ink"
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

export function RecipeMatcherSection() {
  const { state, toggleFavoriteRecipe, addFreeFoodEntries } = useApp();
  const { startTimer } = useTimerActions();

  const [selectedTags, setSelectedTags] = useState<string[]>(['курица', 'сыр']);
  const [searchQuery, setSearchQuery] = useState('');
  const [hideDisliked, setHideDisliked] = useState(true);
  const [showAllChips, setShowAllChips] = useState(false);

  const favSet = useMemo(() => new Set(state.favoriteRecipeIds), [state.favoriteRecipeIds]);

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

  const handleLogRecipe = (
    recipe: Recipe,
    multiplier: number,
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    const multLabel =
      multiplier === 1 ? '1 порц.' : `×${String(multiplier).replace('.', ',')} порц.`;
    addFreeFoodEntries([
      {
        name: recipe.title,
        grams: Math.round(300 * multiplier),
        unitSummary: multLabel,
        kcal: Math.round(recipe.kcal * multiplier),
        protein: Math.round(recipe.protein * multiplier),
        fat: Math.round(recipe.fat * multiplier),
        carbs: Math.round(recipe.carbs * multiplier),
        source: 'recipe',
      },
    ]);
    emitParticlesFromEvent(e, 'meal');
  };

  const visibleChips = showAllChips ? INGREDIENT_CHIPS : INGREDIENT_CHIPS.slice(0, 14);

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
              className="btn-subtle flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-[11px] font-bold text-ink-muted hover:text-ink"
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
            placeholder="Впиши продукты через запятую..."
            className="min-h-11 w-full rounded-2xl bg-surface py-2 pr-3 pl-10 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {visibleChips.map((chip) => {
            const active = selectedTags.includes(chip);
            const isDisliked = state.dislikedFoods.includes(chip.toLowerCase());
            return (
              <button
                key={chip}
                type="button"
                onClick={() => toggleTag(chip)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition-transform duration-100 active:scale-[0.95] ${
                  active
                    ? 'btn-primary bg-accent text-accent-on'
                    : isDisliked
                      ? 'bg-surface/50 text-ink-subtle line-through'
                      : 'btn-subtle bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                {chip}
              </button>
            );
          })}
          {INGREDIENT_CHIPS.length > 14 && (
            <button
              type="button"
              onClick={() => setShowAllChips((v) => !v)}
              className="rounded-full bg-surface-raised px-3 py-1.5 text-xs font-bold text-accent-bright"
            >
              {showAllChips ? 'Свернуть' : `Ещё +${INGREDIENT_CHIPS.length - 14}`}
            </button>
          )}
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

      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-ink-muted">
          Подобрано из {RECIPES.length}:{' '}
          <span className="font-mono text-ink tabular-nums">{matches.length}</span>
        </p>
      </div>

      {matches.length > 0 ? (
        <div className="divide-y divide-line border-y border-line">
          {matches.slice(0, 35).map((match) => (
            <MatchRecipeCard
              key={match.recipe.id}
              match={match}
              isFavorite={favSet.has(match.recipe.id)}
              onToggleFavorite={toggleFavoriteRecipe}
              onStartTimer={(sec, label) => startTimer('cook', label, sec)}
              onLogRecipe={handleLogRecipe}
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
