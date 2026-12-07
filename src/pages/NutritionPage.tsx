import {
  AlertCircle,
  BookOpenCheck,
  Check,
  ChefHat,
  ChevronDown,
  Clock,
  FishOff,
  Pill,
  Plus,
  RefreshCw,
  RotateCcw,
  ShoppingBasket,
  Timer,
  Trash2,
  Utensils,
} from 'lucide-react';
import { type FormEvent, memo, useCallback, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useTimerActions } from '../context/TimerContext';
import {
  MACRO_TARGETS,
  MEAL_PLAN_ORDER,
  MEAL_PLANS,
  RECIPES,
  SHOPPING_CATEGORY_LABELS,
  SHOPPING_CATEGORY_ORDER,
  SUBSTITUTIONS,
} from '../data/nutrition';
import type {
  MealItem,
  Recipe,
  RecipeShoppingEntry,
  ShoppingCategory,
  ShoppingItem,
} from '../types/app';

type NutritionSubTab = 'plan' | 'recipes' | 'swaps' | 'shopping';

const MealCard = memo(function MealCard({
  meal,
  checked,
  cafeteriaFallback,
  onToggle,
}: {
  meal: MealItem;
  checked: boolean;
  cafeteriaFallback: boolean;
  onToggle: (mealId: string) => void;
}) {
  const isCafeteriaLunch = meal.label.toLowerCase().includes('столовой');
  const isEveningProteinSlot =
    meal.label.toLowerCase().includes('полдник') || meal.label.toLowerCase().includes('ужин');

  return (
    <button
      type="button"
      onClick={() => onToggle(meal.id)}
      className={`card-contain flex w-full items-start justify-between gap-3 rounded-2xl border p-4 text-left transition-transform duration-100 active:scale-[0.99] ${
        checked ? 'border-sage/40 bg-sage-soft' : 'border-white/10 bg-surface'
      }`}
    >
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md bg-white/8 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-bright tabular-nums">
            {meal.time}
          </span>
          <span className="text-sm font-bold text-ink">{meal.label}</span>
          {meal.hasCreatine ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber px-2 py-0.5 text-[10px] font-extrabold text-[#14120E]">
              <Pill className="h-3 w-3" />+ 5 г креатина
            </span>
          ) : null}
        </div>
        <p className={`text-xs leading-relaxed text-ink-muted ${checked ? 'line-through' : ''}`}>
          {meal.description}
        </p>

        {cafeteriaFallback && isCafeteriaLunch ? (
          <p className="rounded-lg border border-terracotta/35 bg-terracotta-soft px-2.5 py-1.5 text-[11px] font-semibold text-ink">
            В столовой возьми только гарнир, суп, хлеб и компот — белок компенсируем дома.
          </p>
        ) : null}

        {cafeteriaFallback && isEveningProteinSlot ? (
          <p className="rounded-lg border border-amber/35 bg-amber-soft px-2.5 py-1.5 text-[11px] font-bold text-amber-bright">
            Добор за столовую: добавь +50 г курицы или 1 баночку греческого йогурта.
          </p>
        ) : null}

        <p className="font-mono text-[11px] font-semibold text-ink-subtle">
          {meal.approxMacros}
          {meal.tip ? ` · ${meal.tip}` : ''}
        </p>
      </div>

      <div
        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
          checked
            ? 'border-sage bg-sage text-[#101712]'
            : 'border-white/20 bg-surface-raised text-transparent'
        }`}
      >
        <Check className="h-4 w-4" strokeWidth={3} />
      </div>
    </button>
  );
});

const RecipeCard = memo(function RecipeCard({
  recipe,
  defaultOpen,
  onStartCookTimer,
  onAddIngredients,
}: {
  recipe: Recipe;
  defaultOpen: boolean;
  onStartCookTimer: (label: string, seconds: number) => void;
  onAddIngredients: (entries: RecipeShoppingEntry[]) => { added: number; reactivated: number };
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [addedHint, setAddedHint] = useState<string | null>(null);

  const handleAddClick = () => {
    const { added, reactivated } = onAddIngredients(recipe.shoppingEntries);
    const total = added + reactivated;
    setAddedHint(total > 0 ? `Добавлено в покупки (${total})` : 'Всё уже есть в списке');
    window.setTimeout(() => setAddedHint(null), 2600);
  };

  return (
    <details
      className="disclosure card-contain rounded-2xl border border-white/10 bg-surface"
      open={defaultOpen}
      onToggle={(e) => setIsOpen(e.currentTarget.open)}
    >
      <summary className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-soft px-2 py-0.5 font-mono text-[11px] font-bold text-amber-bright">
              <Clock className="h-3 w-3" />
              {recipe.prepTime}
            </span>
            <span className="text-[11px] text-ink-muted">{recipe.yieldNote}</span>
          </div>
          <p className="mt-1 text-sm font-bold text-ink">{recipe.title}</p>
        </div>
        <ChevronDown className="disclosure-chevron h-4 w-4 shrink-0 text-ink-muted" />
      </summary>

      {isOpen ? (
        <div className="space-y-3 border-t border-white/8 px-4 py-3.5 text-xs">
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Ингредиенты
            </p>
            <ul className="space-y-1 text-ink">
              {recipe.ingredients.map((ing) => (
                <li key={ing} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber" />
                  <span>{ing}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Как готовить
            </p>
            <ol className="space-y-1.5 text-ink-muted">
              {recipe.steps.map((step, i) => (
                <li key={step} className="flex items-start gap-2 leading-relaxed">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-white/8 font-mono text-[10px] font-bold text-ink">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {recipe.timerSeconds ? (
              <button
                type="button"
                onClick={() =>
                  onStartCookTimer(recipe.timerLabel ?? recipe.title, recipe.timerSeconds ?? 300)
                }
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-steel px-3.5 text-xs font-extrabold text-[#0E161E] transition-transform duration-100 active:scale-95"
              >
                <Timer className="h-4 w-4 shrink-0" />
                <span className="truncate">{recipe.timerLabel ?? `Засечь ${recipe.prepTime}`}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleAddClick}
              className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-transform duration-100 active:scale-95 ${
                addedHint
                  ? 'border-sage/45 bg-sage-soft text-sage'
                  : 'border-white/15 bg-surface-raised text-ink'
              } ${!recipe.timerSeconds ? 'sm:col-span-2' : ''}`}
            >
              {addedHint ? (
                <>
                  <Check className="h-4 w-4 shrink-0" />
                  <span>{addedHint}</span>
                </>
              ) : (
                <>
                  <ShoppingBasket className="h-4 w-4 shrink-0 text-amber" />
                  <span>Ингредиенты в покупки</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : null}
    </details>
  );
});

const ShoppingCategoryCard = memo(function ShoppingCategoryCard({
  category,
  items,
  onToggle,
  onDelete,
}: {
  category: ShoppingCategory;
  items: ShoppingItem[];
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  if (items.length === 0) return null;

  return (
    <section className="card-contain rounded-2xl border border-white/10 bg-surface p-3.5">
      <h2 className="mb-2.5 px-1 text-xs font-bold uppercase tracking-wider text-amber-bright">
        {SHOPPING_CATEGORY_LABELS[category]}
      </h2>
      <div className="space-y-1.5">
        {items.map((item) => (
          <div
            key={item.id}
            className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 ${
              item.checked ? 'bg-sage-soft' : 'bg-surface-raised'
            }`}
          >
            <button
              type="button"
              onClick={() => onToggle(item.id)}
              className="flex min-h-[36px] min-w-0 flex-1 items-center gap-3 text-left"
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                  item.checked
                    ? 'border-sage bg-sage text-[#101712]'
                    : 'border-white/20 bg-canvas text-transparent'
                }`}
              >
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              </span>
              <div className="min-w-0">
                <p
                  className={`text-sm font-semibold ${
                    item.checked ? 'text-ink-muted line-through' : 'text-ink'
                  }`}
                >
                  {item.name}
                </p>
                {item.note ? <p className="text-[11px] text-ink-muted">{item.note}</p> : null}
              </div>
            </button>

            {item.isCustom ? (
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                aria-label={`Удалить ${item.name}`}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-transform duration-100 active:scale-95"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
});

export function NutritionPage() {
  const {
    state,
    todayLog,
    selectMealPlan,
    toggleMealDone,
    toggleCafeteriaFallback,
    toggleShoppingItem,
    resetShoppingChecks,
    addShoppingItem,
    addRecipeToShopping,
    deleteShoppingItem,
  } = useApp();
  const { startTimer } = useTimerActions();

  const [subTab, setSubTab] = useState<NutritionSubTab>('plan');
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<ShoppingCategory>('snacks');

  const currentPlan = MEAL_PLANS[todayLog.selectedMealPlanId];
  const doneMealsCount = currentPlan.meals.filter((m) => todayLog.mealsDone[m.id]).length;
  const checkedShopCount = state.shoppingItems.filter((i) => i.checked).length;
  const hasCafeteriaInPlan = todayLog.selectedMealPlanId !== 'weekend';
  const cafeteriaFallback = Boolean(todayLog.cafeteriaFallback) && hasCafeteriaInPlan;

  const handleStartCookTimer = useCallback(
    (label: string, seconds: number) => {
      startTimer('cook', label, seconds);
    },
    [startTimer],
  );

  const handleAddShopping = (e: FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    addShoppingItem(newItemCategory, newItemName);
    setNewItemName('');
  };

  return (
    <div className="space-y-4">
      {/* Заголовок */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-bright">
          Без рыбы, колбасы и блендера
        </p>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-ink">
          Питание и готовка
        </h1>
      </div>

      {/* Компактная плашка ориентиров КБЖУ */}
      <section className="card-contain grid grid-cols-4 gap-2 rounded-2xl border border-white/10 bg-surface p-3">
        <div className="rounded-xl bg-canvas px-2 py-2 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Ккал</p>
          <p className="mt-0.5 font-mono text-xs font-extrabold text-amber-bright tabular-nums">
            {MACRO_TARGETS.kcal}
          </p>
        </div>
        <div className="rounded-xl bg-canvas px-2 py-2 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Белок</p>
          <p className="mt-0.5 font-mono text-xs font-extrabold text-ink tabular-nums">
            {MACRO_TARGETS.protein}
          </p>
        </div>
        <div className="rounded-xl bg-canvas px-2 py-2 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Жиры</p>
          <p className="mt-0.5 font-mono text-xs font-extrabold text-ink tabular-nums">
            {MACRO_TARGETS.fat}
          </p>
        </div>
        <div className="rounded-xl bg-canvas px-2 py-2 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Углев.
          </p>
          <p className="mt-0.5 font-mono text-xs font-extrabold text-ink tabular-nums">
            {MACRO_TARGETS.carbs}
          </p>
        </div>
      </section>

      {/* Переключатель подразделов */}
      <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-white/10 bg-surface p-1.5">
        {(
          [
            { id: 'plan', label: 'Рацион', icon: Utensils },
            { id: 'recipes', label: 'Рецепты', icon: ChefHat },
            { id: 'swaps', label: 'Замены', icon: RefreshCw },
            { id: 'shopping', label: 'Покупки', icon: ShoppingBasket },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-bold transition-transform duration-100 active:scale-95 sm:flex-row sm:gap-1.5 sm:text-xs ${
                active ? 'bg-amber text-[#14120E]' : 'text-ink-muted'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* ПОДРАЗДЕЛ 1: 4 конструктора рациона */}
      {subTab === 'plan' ? (
        <div className="space-y-3.5">
          {/* Выбор одного из 4 вариантов */}
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {MEAL_PLAN_ORDER.map((planId) => {
              const plan = MEAL_PLANS[planId];
              const selected = planId === todayLog.selectedMealPlanId;
              return (
                <button
                  key={planId}
                  type="button"
                  onClick={() => selectMealPlan(planId)}
                  className={`flex min-h-[44px] shrink-0 flex-col justify-center rounded-2xl border px-3.5 py-2 text-left transition-transform duration-100 active:scale-95 ${
                    selected
                      ? 'border-amber bg-amber-soft text-amber-bright'
                      : 'border-white/10 bg-surface text-ink-muted'
                  }`}
                >
                  <span className="text-xs font-bold">{plan.shortName}</span>
                  <span className="text-[10px] opacity-80">{plan.tag}</span>
                </button>
              );
            })}
          </div>

          {/* Быстрый переключатель на день, если в столовой дали рыбу или сосиски */}
          {hasCafeteriaInPlan ? (
            <button
              type="button"
              role="switch"
              aria-checked={cafeteriaFallback}
              onClick={toggleCafeteriaFallback}
              className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-transform duration-100 active:scale-[0.99] ${
                cafeteriaFallback
                  ? 'border-terracotta/50 bg-terracotta-soft'
                  : 'border-white/10 bg-surface'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <FishOff
                  className={`h-4 w-4 shrink-0 ${
                    cafeteriaFallback ? 'text-terracotta' : 'text-ink-muted'
                  }`}
                />
                <div>
                  <p className="text-xs font-bold text-ink">В столовой была рыба / сосиски</p>
                  <p className="text-[11px] text-ink-muted">
                    Подсветит, чем добрать белок вечером дома
                  </p>
                </div>
              </div>
              <div
                className={`relative h-6 w-11 shrink-0 rounded-full ${
                  cafeteriaFallback ? 'bg-terracotta' : 'bg-white/15'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-ink transition-transform duration-150 ${
                    cafeteriaFallback ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </div>
            </button>
          ) : null}

          {/* Шапка выбранного дня */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-surface px-4 py-3">
            <div>
              <h2 className="text-sm font-extrabold text-ink">{currentPlan.name}</h2>
              <p className="font-mono text-xs text-ink-muted">{currentPlan.totals}</p>
            </div>
            <span className="rounded-xl bg-amber-soft px-2.5 py-1 font-mono text-xs font-bold text-amber-bright tabular-nums">
              {doneMealsCount} / {currentPlan.meals.length}
            </span>
          </div>

          {/* Список приёмов пищи с чекбоксами */}
          <div className="space-y-2.5">
            {currentPlan.meals.map((meal) => (
              <MealCard
                key={meal.id}
                meal={meal}
                checked={Boolean(todayLog.mealsDone[meal.id])}
                cafeteriaFallback={cafeteriaFallback}
                onToggle={toggleMealDone}
              />
            ))}
          </div>
        </div>
      ) : null}

      {/* ПОДРАЗДЕЛ 2: Рецепты и готовка без блендера */}
      {subTab === 'recipes' ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-amber/25 bg-amber-soft px-4 py-3 text-xs leading-relaxed text-ink">
            <strong className="text-amber-bright">Экономия времени:</strong> раз в 2–3 дня сделай
            заготовку 800 г курицы и кастрюлю гарнира — тогда после колледжа полдник собирается за 2
            минуты.
          </div>

          {RECIPES.map((recipe, idx) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              defaultOpen={idx < 2}
              onStartCookTimer={handleStartCookTimer}
              onAddIngredients={addRecipeToShopping}
            />
          ))}
        </div>
      ) : null}

      {/* ПОДРАЗДЕЛ 3: Шпаргалка «Быстрые замены» */}
      {subTab === 'swaps' ? (
        <div className="space-y-3">
          {/* Карточка-выручалка про столовую */}
          <section className="card-contain rounded-3xl border border-terracotta/40 bg-terracotta-soft p-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-terracotta" />
              <div>
                <h2 className="text-sm font-extrabold text-ink">
                  {SUBSTITUTIONS.cafeteriaRescue.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-ink">
                  {SUBSTITUTIONS.cafeteriaRescue.text}
                </p>
              </div>
            </div>
          </section>

          <section className="card-contain rounded-2xl border border-white/10 bg-surface p-4">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink">
              <BookOpenCheck className="h-4 w-4 text-amber" />
              Гарниры (меняй 1 к 1)
            </h2>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {SUBSTITUTIONS.carbs.map((item) => (
                <span
                  key={item}
                  className="rounded-xl border border-white/10 bg-surface-raised px-3 py-2 text-xs font-semibold text-ink"
                >
                  {item}
                </span>
              ))}
            </div>
          </section>

          <section className="card-contain rounded-2xl border border-white/10 bg-surface p-4">
            <h2 className="text-sm font-extrabold text-ink">Белок (равноценные порции)</h2>
            <ul className="mt-2.5 space-y-2 text-xs text-ink-muted">
              {SUBSTITUTIONS.proteins.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 rounded-xl border border-white/8 bg-canvas px-3 py-2.5 text-ink"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sage" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card-contain rounded-2xl border border-white/10 bg-surface p-4">
            <h2 className="text-sm font-extrabold text-ink">
              Быстрый добор +350–450 ккал (если не лезет еда)
            </h2>
            <ul className="mt-2.5 space-y-2 text-xs">
              {SUBSTITUTIONS.quickCalories.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 rounded-xl border border-amber/20 bg-amber-soft px-3 py-2.5 text-ink"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}

      {/* ПОДРАЗДЕЛ 4: Интерактивный список покупок */}
      {subTab === 'shopping' ? (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-surface px-4 py-3">
            <div>
              <p className="text-sm font-extrabold text-ink">Список в магазин</p>
              <p className="font-mono text-xs text-ink-muted tabular-nums">
                В корзине: {checkedShopCount} из {state.shoppingItems.length}
              </p>
            </div>
            <button
              type="button"
              onClick={resetShoppingChecks}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-surface-raised px-3 text-xs font-bold text-ink-muted transition-transform duration-100 active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Сбросить галочки</span>
            </button>
          </div>

          {/* Форма добавления своего продукта */}
          <form
            onSubmit={handleAddShopping}
            className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-surface p-3 sm:flex-row"
          >
            <select
              aria-label="Категория продукта"
              value={newItemCategory}
              onChange={(e) => setNewItemCategory(e.target.value as ShoppingCategory)}
              className="min-h-[44px] rounded-xl border border-white/12 bg-canvas px-3 text-xs font-semibold text-ink focus:border-amber focus:outline-none"
            >
              {SHOPPING_CATEGORY_ORDER.map((cat) => (
                <option key={cat} value={cat}>
                  {SHOPPING_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <div className="flex flex-1 gap-2">
              <input
                type="text"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="Добавить свой продукт..."
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/12 bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-amber focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Добавить продукт"
                className="flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-xl bg-amber px-4 text-xs font-extrabold text-[#14120E] transition-transform duration-100 active:scale-95"
              >
                <Plus className="h-4 w-4" />
                <span>Добавить</span>
              </button>
            </div>
          </form>

          {/* Категории покупок */}
          {SHOPPING_CATEGORY_ORDER.map((category) => (
            <ShoppingCategoryCard
              key={category}
              category={category}
              items={state.shoppingItems.filter((item) => item.category === category)}
              onToggle={toggleShoppingItem}
              onDelete={deleteShoppingItem}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
