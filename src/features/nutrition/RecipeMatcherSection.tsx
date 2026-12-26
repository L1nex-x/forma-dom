import {
  AlertCircle,
  Ban,
  Check,
  ChefHat,
  ChevronDown,
  Clock,
  Heart,
  Plus,
  RefreshCw,
  Timer,
  Utensils,
  X,
} from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useTimerActions } from '../../context/TimerContext';
import { INGREDIENT_CHIPS, RECIPES, scaleIngredientLine } from '../../data/recipes';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import type { Recipe } from '../../types/app';
import { type GeneratedDishResult, generateDishFromIngredients } from '../../utils/foodVision';
import { computeLiquidEntryHydration } from '../../utils/hydration';
import { matchRecipesByIngredients, type RecipeMatchResult } from '../../utils/recipeMatcher';

const PORTION_OPTIONS = [1, 1.5, 2] as const;
const DEFAULT_RECIPE_GRAMS = 300;

/** Извлекает слова-теги из свободного текста состава для мгновенного офлайн-матчинга */
function extractFreeTextTags(raw: string): string[] {
  return raw
    .toLowerCase()
    .split(/[,;+\n/]+|\s+и\s+|\s+с\s+|\s+в\s+|\s+на\s+/)
    .map((s) => s.replace(/\d+\s*(г|гр|мл|кг|л|шт)\b/gi, '').trim())
    .filter((s) => s.length >= 2);
}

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
  onLogRecipe: (
    recipe: Recipe,
    grams: number,
    multiplier: number,
    e: React.MouseEvent<HTMLButtonElement>,
  ) => void;
}) {
  const [open, setOpen] = useState(false);
  const [multiplier, setMultiplier] = useState<number>(1);
  const [gramsOverride, setGramsOverride] = useState<number | null>(null);
  const [gramsText, setGramsText] = useState(String(DEFAULT_RECIPE_GRAMS));
  const [loggedJustNow, setLoggedJustNow] = useState(false);
  const { recipe, matchPercent, missingTags, dislikedHits } = match;

  const badgeClass =
    matchPercent === 100
      ? 'bg-sage-soft text-sage'
      : matchPercent >= 60
        ? 'bg-accent-soft text-accent-bright'
        : 'bg-surface-raised text-ink-muted';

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
                className={`rounded-full px-2 py-0.5 metric-inline font-semibold ${badgeClass}`}
              >
                {matchPercent}%
              </span>
              <span className="inline-flex items-center gap-1 metric-inline text-ink-subtle">
                <Clock className="h-3 w-3" />
                {recipe.prepTime}
              </span>
              <span className="metric-inline text-ink-muted">
                {recipe.kcal} ккал · Б {recipe.protein} г
              </span>
            </div>

            <h3 className="mt-1.5 text-[15px] leading-snug font-semibold text-ink">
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
                  {PORTION_OPTIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSelectMultiplier(m)}
                      className={`rounded-full px-2 py-1 metric-inline text-[11px] font-semibold ${
                        gramsOverride === null && multiplier === m
                          ? 'bg-accent text-accent-on'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      ×{String(m).replace('.', ',')}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1 rounded-full bg-surface-raised px-2 py-0.5 metric-inline text-[11px] text-ink-subtle">
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={gramsText}
                    onChange={(e) => handleManualGrams(e.target.value)}
                    onBlur={() => setGramsText(String(effectiveGrams))}
                    aria-label="Вес порции рецепта в граммах"
                    className="w-11 bg-transparent text-center metric-inline text-[11px] font-semibold text-ink focus:outline-none"
                  />
                  <span>г</span>
                </label>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-ink">Ингредиенты</p>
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

            <div className="flex gap-2">
              <button
                type="button"
                onClick={(e) => {
                  onLogRecipe(recipe, effectiveGrams, effectiveRatio, e);
                  setLoggedJustNow(true);
                  window.setTimeout(() => setLoggedJustNow(false), 1800);
                }}
                className={`btn-primary flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold ${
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
                    Приготовил · {effectiveGrams} г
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

  const [compositionInput, setCompositionInput] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(['курица', 'сыр']);
  const [hideDisliked, setHideDisliked] = useState(true);
  const [showAllChips, setShowAllChips] = useState(false);

  // Состояние генерации блюда по текстовому составу
  const [aiStatus, setAiStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiDish, setAiDish] = useState<GeneratedDishResult | null>(null);
  const [aiGramsText, setAiGramsText] = useState('');
  const [aiGramsOverride, setAiGramsOverride] = useState<number | null>(null);
  const [aiLoggedJustNow, setAiLoggedJustNow] = useState(false);

  const favSet = useMemo(() => new Set(state.favoriteRecipeIds), [state.favoriteRecipeIds]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  // Объединяем выбранные чипсы и слова из свободного поля состава для мгновенного офлайн-подбора
  const combinedTags = useMemo(() => {
    const freeTags = extractFreeTextTags(compositionInput);
    return Array.from(new Set([...selectedTags, ...freeTags]));
  }, [selectedTags, compositionInput]);

  const matches = useMemo(
    () =>
      matchRecipesByIngredients(
        RECIPES,
        combinedTags,
        compositionInput,
        state.dislikedFoods,
        hideDisliked,
      ),
    [combinedTags, compositionInput, state.dislikedFoods, hideDisliked],
  );

  const handleLogRecipe = (
    recipe: Recipe,
    grams: number,
    ratio: number,
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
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
  };

  const handleGenerateFromComposition = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const query = compositionInput.trim() || selectedTags.join(', ');
    if (!query) return;

    setAiError(null);
    setAiDish(null);
    setAiGramsOverride(null);
    setAiLoggedJustNow(false);
    setAiStatus('loading');
    try {
      const generated = await generateDishFromIngredients(query, state.dislikedFoods);
      setAiDish(generated);
      if (generated.isEdible) {
        setAiGramsText(String(generated.grams));
      }
      setAiStatus('ready');
    } catch (err) {
      setAiStatus('error');
      setAiError(err instanceof Error ? err.message : 'Не удалось собрать блюдо.');
    }
  };

  const aiBaseGrams = aiDish?.isEdible ? Math.max(20, aiDish.grams) : 0;
  const aiGrams = aiDish?.isEdible
    ? Math.max(10, Math.min(3000, aiGramsOverride ?? aiBaseGrams))
    : 0;
  const aiRatio = aiBaseGrams > 0 ? aiGrams / aiBaseGrams : 1;
  const aiKcal = aiDish?.isEdible ? Math.round(aiDish.kcal * aiRatio) : 0;
  const aiProtein = aiDish?.isEdible ? Math.round(aiDish.protein * aiRatio) : 0;
  const aiFat = aiDish?.isEdible ? Math.round(aiDish.fat * aiRatio) : 0;
  const aiCarbs = aiDish?.isEdible ? Math.round(aiDish.carbs * aiRatio) : 0;

  const handleAiManualGrams = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 4);
    setAiGramsText(digits);
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      setAiGramsOverride(Math.max(10, Math.min(3000, parsed)));
    }
  };

  const nudgeAiGrams = (delta: number) => {
    const next = Math.max(10, Math.min(3000, aiGrams + delta));
    setAiGramsOverride(next);
    setAiGramsText(String(next));
  };

  const handleLogAiDish = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!aiDish?.isEdible) return;
    const hydration = computeLiquidEntryHydration({
      name: aiDish.dishName,
      unit: 'g',
      amount: aiGrams,
      kcal: aiKcal,
    });
    addFreeFoodEntries([
      {
        name: aiDish.dishName,
        grams: aiGrams,
        isLiquid: hydration.hydrationMl > 0,
        unitSummary: `${aiGrams} ${hydration.hydrationMl > 0 ? 'мл' : 'г'}`,
        kcal: aiKcal,
        protein: aiProtein,
        fat: aiFat,
        carbs: aiCarbs,
        hydrationMl: hydration.hydrationMl > 0 ? hydration.hydrationMl : undefined,
        source: 'recipe',
        components: aiDish.ingredients.slice(0, 6),
      },
    ]);
    emitParticlesFromEvent(e, 'meal');
    if (hydration.hydrationMl > 0) {
      emitParticlesFromEvent(e, 'water');
    }
    setAiLoggedJustNow(true);
    window.setTimeout(() => setAiLoggedJustNow(false), 2000);
  };

  const visibleChips = showAllChips ? INGREDIENT_CHIPS : INGREDIENT_CHIPS.slice(0, 14);
  const canGenerate = Boolean(compositionInput.trim() || selectedTags.length > 0);

  return (
    <div className="space-y-4">
      {/* ==================== 1. СВОБОДНЫЙ ВВОД СОСТАВА + КНОПКА СБОРКИ БЛЮДА ==================== */}
      <form
        onSubmit={(e) => void handleGenerateFromComposition(e)}
        className="space-y-3 rounded-[24px] bg-surface p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
            <ChefHat className="h-4 w-4 text-accent-bright" />
            Блюдо из моих продуктов
          </span>
          {(compositionInput || selectedTags.length > 0) && (
            <button
              type="button"
              onClick={() => {
                setCompositionInput('');
                setSelectedTags([]);
                setAiDish(null);
                setAiStatus('idle');
                setAiError(null);
              }}
              className="text-[11px] font-bold text-ink-subtle hover:text-ink"
            >
              Сбросить
            </button>
          )}
        </div>

        <div className="relative">
          <textarea
            rows={2}
            value={compositionInput}
            onChange={(e) => setCompositionInput(e.target.value)}
            placeholder="Напиши продукты или состав: напр. курица, рис, сметана, чеснок, сыр…"
            aria-label="Состав блюда или продукты под рукой"
            className="w-full resize-y rounded-2xl bg-surface-raised py-2.5 pr-9 pl-3.5 text-xs leading-relaxed text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
          />
          {compositionInput && (
            <button
              type="button"
              onClick={() => setCompositionInput('')}
              className="absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-surface text-ink-muted hover:text-ink"
              aria-label="Очистить состав"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Быстрые чипсы продуктов */}
        <div className="flex flex-wrap gap-1.5">
          {visibleChips.map((chip) => {
            const active = selectedTags.includes(chip);
            return (
              <button
                key={chip}
                type="button"
                onClick={() => toggleTag(chip)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-transform duration-100 active:scale-[0.95] ${
                  active
                    ? 'btn-primary bg-accent text-accent-on'
                    : 'btn-subtle bg-surface-raised text-ink-muted hover:text-ink'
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
              className="rounded-full bg-surface-raised/60 px-3 py-1 text-xs font-bold text-accent-bright"
            >
              {showAllChips ? 'Свернуть' : `Ещё +${INGREDIENT_CHIPS.length - 14}`}
            </button>
          )}
        </div>

        {/* Главная кнопка генерации/разбора блюда через встроенный ИИ */}
        <button
          type="submit"
          disabled={!canGenerate || aiStatus === 'loading'}
          className="btn-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-xs font-semibold text-accent-on disabled:opacity-45"
        >
          {aiStatus === 'loading' ? (
            <>
              <RefreshCw className="h-4 w-4 animate-spin" />
              Собираю рецепт и считаю КБЖУ…
            </>
          ) : (
            <>
              <Utensils className="h-4 w-4" />
              Собрать рецепт / разобрать блюдо
            </>
          )}
        </button>

        <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
          <span className="text-[11px] font-semibold text-ink-muted">
            Скрывать нелюбимые ({state.dislikedFoods.length})
          </span>
          <ToggleSwitch
            checked={hideDisliked}
            onChange={() => setHideDisliked((v) => !v)}
            label="Скрывать рецепты с нелюбимыми продуктами"
          />
        </div>
      </form>

      {/* Ошибка генерации */}
      {aiStatus === 'error' && aiError && (
        <div className="animate-reveal flex items-start gap-2 rounded-2xl bg-terracotta-soft p-3.5 text-xs text-terracotta">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="font-bold">{aiError}</p>
        </div>
      )}

      {/* Отказ по несъедобному тексту */}
      {aiStatus === 'ready' && aiDish && !aiDish.isEdible && (
        <div className="animate-reveal flex items-start gap-2.5 rounded-2xl bg-terracotta-soft p-3.5 text-xs text-terracotta">
          <Ban className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="font-bold">
            {aiDish.rejectionReason ?? 'Не похоже на съедобные продукты — уточни состав.'}
          </p>
        </div>
      )}

      {/* ==================== 2. КАРТОЧКА СОБРАННОГО РЕЦЕПТА С ТОЧНЫМИ ГРАММАМИ ==================== */}
      {aiStatus === 'ready' && aiDish && aiDish.isEdible && (
        <section className="animate-reveal space-y-3.5 rounded-[24px] bg-surface p-4 ring-1 ring-accent/35">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent-bright">
                  <Utensils className="h-3 w-3" />
                  Собрано под тебя
                </span>
                <span className="inline-flex items-center gap-1 metric-inline text-ink-muted">
                  <Clock className="h-3 w-3" />~{aiDish.prepMinutes} мин
                </span>
              </div>
              <h3 className="font-display mt-1.5 text-base leading-snug font-bold text-ink">
                {aiDish.dishName}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setAiDish(null);
                setAiStatus('idle');
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-raised text-ink-muted hover:text-ink"
              aria-label="Скрыть собранный рецепт"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* КБЖУ с мгновенным пересчётом от граммов */}
          <div className="grid grid-cols-4 divide-x divide-line rounded-2xl bg-surface-raised/70 py-2.5 text-center metric-inline">
            <div>
              <p className="text-base font-semibold text-accent-bright">{aiKcal}</p>
              <p className="text-[10px] text-ink-subtle">ккал</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-ink">{aiProtein} г</p>
              <p className="text-[10px] text-ink-subtle">белки</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-ink">{aiFat} г</p>
              <p className="text-[10px] text-ink-subtle">жиры</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-ink">{aiCarbs} г</p>
              <p className="text-[10px] text-ink-subtle">углев.</p>
            </div>
          </div>

          {/* Ручной ввод граммовки */}
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-surface-raised/55 px-3 py-2">
            <span className="text-xs font-bold text-ink">Порция (г)</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => nudgeAiGrams(-50)}
                className="btn-subtle h-8 rounded-full bg-surface px-2 metric-inline text-[11px] font-bold text-ink-muted hover:text-ink"
              >
                -50
              </button>
              <button
                type="button"
                onClick={() => nudgeAiGrams(-25)}
                className="btn-subtle h-8 rounded-full bg-surface px-2 metric-inline text-[11px] font-bold text-ink-muted hover:text-ink"
              >
                -25
              </button>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={aiGramsText}
                onChange={(e) => handleAiManualGrams(e.target.value)}
                onBlur={() => setAiGramsText(String(aiGrams))}
                aria-label="Точный вес собранного блюда в граммах"
                className="h-8 w-16 rounded-xl bg-surface px-2 text-center metric-inline text-xs font-semibold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <button
                type="button"
                onClick={() => nudgeAiGrams(25)}
                className="btn-subtle h-8 rounded-full bg-surface px-2 metric-inline text-[11px] font-bold text-ink-muted hover:text-ink"
              >
                +25
              </button>
              <button
                type="button"
                onClick={() => nudgeAiGrams(50)}
                className="btn-subtle h-8 rounded-full bg-surface px-2 metric-inline text-[11px] font-bold text-ink-muted hover:text-ink"
              >
                +50
              </button>
            </div>
          </div>

          {aiDish.ingredients.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-ink">Ингредиенты</p>
              <ul className="mt-1.5 space-y-1">
                {aiDish.ingredients.map((ing) => (
                  <li key={ing} className="flex gap-2 text-xs text-ink-muted">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent-bright" />
                    <span>{ing}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {aiDish.steps.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-ink">Как приготовить</p>
              <ol className="mt-1.5 space-y-1.5">
                {aiDish.steps.map((step, i) => (
                  <li key={step} className="flex gap-2 text-xs leading-relaxed text-ink">
                    <span className="metric-inline text-[11px] font-bold text-accent-bright">
                      {i + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {aiDish.tip && <p className="text-[11px] text-ink-subtle">{aiDish.tip}</p>}

          <button
            type="button"
            onClick={handleLogAiDish}
            className={`btn-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold ${
              aiLoggedJustNow ? 'bg-sage text-sage-on' : 'bg-accent text-accent-on'
            }`}
          >
            {aiLoggedJustNow ? (
              <>
                <Check className="h-4 w-4 stroke-[3]" />
                Добавлено в дневник
              </>
            ) : (
              <>
                <Plus className="h-4 w-4 stroke-[2.5]" />
                Добавить в дневник · +{aiKcal} ккал
              </>
            )}
          </button>
        </section>
      )}

      {/* ==================== 3. МГНОВЕННЫЕ СОВПАДЕНИЯ ИЗ ОФЛАЙН-БАЗЫ (80 РЕЦЕПТОВ) ==================== */}
      <div className="space-y-1">
        <p className="text-[11px] font-bold text-ink-muted">
          Из офлайн-базы: <span className="metric-inline text-ink">{matches.length}</span>{' '}
          совпадений
        </p>

        {matches.length > 0 ? (
          <div className="divide-y divide-line border-y border-line">
            {matches.slice(0, 20).map((m) => (
              <MatchRecipeCard
                key={m.recipe.id}
                match={m}
                isFavorite={favSet.has(m.recipe.id)}
                onToggleFavorite={toggleFavoriteRecipe}
                onStartTimer={(sec, label) => startTimer('cook', label, sec)}
                onLogRecipe={handleLogRecipe}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface p-4 text-center text-xs text-ink-muted">
            В локальной базе точных совпадений нет — нажми «Собрать рецепт / разобрать блюдо» выше.
          </div>
        )}
      </div>
    </div>
  );
}
