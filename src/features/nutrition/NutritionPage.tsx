import {
  AlertTriangle,
  BookOpen,
  Check,
  ChefHat,
  Pill,
  Plus,
  RotateCcw,
  ShoppingCart,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  calculateDailyNutritionTotals,
  MEAL_PLAN_ORDER,
  MEAL_PLANS,
  SHOPPING_CATEGORY_LABELS,
  SHOPPING_CATEGORY_ORDER,
  SUBSTITUTIONS,
} from '../../data/nutrition';
import { ProgressRing } from '../../design-system/ProgressRing';
import { SegmentedControl, type SegmentOption } from '../../design-system/SegmentedControl';
import type { ShoppingCategory } from '../../types/app';
import { CafeteriaSection } from './CafeteriaSection';
import { RecipeMatcherSection } from './RecipeMatcherSection';
import { RecipesSection } from './RecipesSection';

type NutritionTab = 'meals' | 'matcher' | 'cafeteria' | 'recipes' | 'shopping';

export function NutritionPage() {
  const {
    state,
    todayLog,
    setMealPlan,
    toggleMealDone,
    toggleShoppingItem,
    addShoppingItem,
    removeShoppingItem,
    resetShoppingChecks,
  } = useApp();

  const [subTab, setSubTab] = useState<NutritionTab>('meals');
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<ShoppingCategory>('snacks');

  const profile = state.profile;
  const activePlan = MEAL_PLANS[todayLog.selectedMealPlanId] ?? MEAL_PLANS.classic;
  const totals = calculateDailyNutritionTotals(
    todayLog.selectedMealPlanId,
    todayLog.mealsDone,
    todayLog.cafeteriaEntries,
  );
  const kcalMid = Math.round((profile.kcalMin + profile.kcalMax) / 2);
  const kcalRatio = Math.min(1, totals.kcal / Math.max(1, kcalMid));

  const handleAddShopping = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    addShoppingItem(newItemCategory, newItemName);
    setNewItemName('');
  };

  const tabOptions: SegmentOption<NutritionTab>[] = [
    { id: 'meals', label: 'Рацион', icon: BookOpen },
    { id: 'matcher', label: 'Подбор', icon: Sparkles },
    {
      id: 'cafeteria',
      label: 'Столовая',
      icon: Utensils,
      badge: todayLog.cafeteriaEntries.length,
    },
    { id: 'recipes', label: 'Рецепты', icon: ChefHat },
    {
      id: 'shopping',
      label: 'Покупки',
      icon: ShoppingCart,
      badge: state.shoppingItems.filter((i) => !i.checked).length,
    },
  ];

  return (
    <div className="app-stack pb-6">
      {/* Компактная Bento-шапка дневных целей с SVG-кольцом */}
      <section className="card-contain flex items-center justify-between gap-3.5 rounded-[26px] bg-surface p-4">
        <ProgressRing
          progress={kcalRatio}
          size={62}
          strokeWidth={5.5}
          color="var(--accent)"
          trackColor="var(--bg-surface-raised)"
          ariaLabel="Прогресс калорий за день"
        >
          <span className="font-mono text-xs font-extrabold text-accent-bright tabular-nums">
            {Math.round(kcalRatio * 100)}%
          </span>
        </ProgressRing>

        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold tracking-wider text-ink-subtle uppercase">
            Ориентир дня
          </p>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
            <span className="font-mono text-[22px] leading-none font-extrabold text-ink tabular-nums">
              {totals.kcal}
            </span>
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              / {profile.kcalMin}–{profile.kcalMax} ккал
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
            <span>
              Б <strong className="text-accent-bright">{totals.protein}</strong>/
              {profile.proteinMin}–{profile.proteinMax} г
            </span>
            <span>
              Ж {profile.fatMin}–{profile.fatMax}
            </span>
            <span>
              У {profile.carbsMin}–{profile.carbsMax}
            </span>
          </div>
        </div>
      </section>

      {/* Скользящий сегментированный переключатель (GPU translateX, 120 Гц) */}
      <SegmentedControl
        options={tabOptions}
        value={subTab}
        onChange={setSubTab}
        ariaLabel="Разделы питания"
        stacked
      />

      {/* 1. РАЦИОН */}
      {subTab === 'meals' && (
        <div className="space-y-3">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {MEAL_PLAN_ORDER.map((id) => {
              const plan = MEAL_PLANS[id];
              const active = todayLog.selectedMealPlanId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMealPlan(id)}
                  className={`shrink-0 rounded-2xl px-3.5 py-2 text-left transition-transform duration-100 active:scale-[0.96] ${
                    active ? 'bg-accent text-accent-on' : 'bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  <p className="text-xs font-extrabold">{plan.shortName}</p>
                  <p className="mt-0.5 text-[10px] opacity-80">{plan.tag}</p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-sm font-extrabold text-ink">{activePlan.name}</h2>
            <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums">
              {activePlan.totals}
            </span>
          </div>

          <div className="space-y-2.5">
            {activePlan.meals.map((meal) => {
              const done = Boolean(todayLog.mealsDone[meal.id]);
              return (
                <button
                  key={meal.id}
                  type="button"
                  onClick={() => toggleMealDone(meal.id)}
                  className={`card-contain card-pad flex w-full items-start gap-3 rounded-[22px] text-left transition-transform duration-100 active:scale-[0.985] ${
                    done ? 'bg-sage-soft' : 'bg-surface'
                  }`}
                >
                  <span
                    key={`${meal.id}-${done ? '1' : '0'}`}
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                      done ? 'animate-check-pop bg-sage text-sage-on' : 'bg-surface-raised'
                    }`}
                  >
                    {done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-extrabold text-accent-bright tabular-nums">
                          {meal.time}
                        </span>
                        <span
                          className={`text-sm font-bold ${
                            done ? 'text-ink-muted line-through' : 'text-ink'
                          }`}
                        >
                          {meal.label}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-ink-subtle tabular-nums">
                        {meal.approxMacros}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                      {meal.description}
                    </p>

                    {(meal.hasCreatine || meal.tip) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {meal.hasCreatine && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-bold text-accent-bright">
                            <Pill className="h-3 w-3" /> + {profile.creatineGrams} г креатина
                          </span>
                        )}
                        {meal.tip && (
                          <span className="rounded-full bg-surface-raised px-2.5 py-0.5 text-[11px] text-ink-muted">
                            {meal.tip}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSubTab('cafeteria')}
            className="flex min-h-13 w-full items-center justify-between gap-3 rounded-[22px] bg-surface-raised px-4 py-3 text-left active:scale-[0.985]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Utensils className="h-4 w-4 shrink-0 text-accent-bright" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">Записать обед в столовой по граммам</p>
                <p className="text-[11px] text-ink-muted">
                  {todayLog.cafeteriaEntries.length > 0
                    ? `Записано позиций: ${todayLog.cafeteriaEntries.length}`
                    : 'Суп, гарнир, куриная котлета, салат, хлеб...'}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-surface px-3 py-1 text-xs font-bold text-accent-bright">
              Открыть
            </span>
          </button>

          {state.tips.showCafeteriaWarning && (
            <div className="card-contain card-pad rounded-[22px] bg-terracotta-soft">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ink">
                    {SUBSTITUTIONS.cafeteriaRescue.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    {SUBSTITUTIONS.cafeteriaRescue.text}
                  </p>
                </div>
              </div>
            </div>
          )}

          <section className="card-contain card-pad space-y-3 rounded-[24px] bg-surface">
            <h3 className="text-xs font-bold tracking-wider text-ink-subtle uppercase">
              Шпаргалка быстрых замен
            </h3>
            <div className="space-y-2.5 text-xs">
              <div>
                <p className="font-bold text-ink">Взаимозаменяемые гарниры</p>
                <p className="mt-0.5 leading-relaxed text-ink-muted">
                  {SUBSTITUTIONS.carbs.join(' · ')}
                </p>
              </div>
              <div>
                <p className="font-bold text-ink">Равноценный белок</p>
                <ul className="mt-1 space-y-1 text-ink-muted">
                  {SUBSTITUTIONS.proteins.map((line) => (
                    <li key={line}>• {line}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-bold text-ink">Быстрый добор +350–450 ккал</p>
                <ul className="mt-1 space-y-1 text-ink-muted">
                  {SUBSTITUTIONS.quickCalories.map((line) => (
                    <li key={line}>• {line}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 2. ПОДБОР ПО ИНГРЕДИЕНТАМ */}
      {subTab === 'matcher' && <RecipeMatcherSection />}

      {/* 3. СТОЛОВАЯ */}
      {subTab === 'cafeteria' && <CafeteriaSection />}

      {/* 4. РЕЦЕПТЫ */}
      {subTab === 'recipes' && <RecipesSection />}

      {/* 5. СПИСОК ПОКУПОК */}
      {subTab === 'shopping' && (
        <div className="space-y-3">
          <div className="card-contain card-pad space-y-3 rounded-[24px] bg-surface">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-ink">Список покупок</h2>
              <button
                type="button"
                onClick={resetShoppingChecks}
                className="flex items-center gap-1 rounded-full bg-surface-raised px-3 py-1.5 text-xs font-semibold text-ink-muted hover:text-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Сбросить
              </button>
            </div>

            <form onSubmit={handleAddShopping} className="flex flex-wrap gap-1.5">
              <input
                type="text"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="Добавить свой продукт..."
                className="min-h-10 min-w-0 flex-1 rounded-2xl bg-surface-raised px-3.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <select
                value={newItemCategory}
                onChange={(e) => setNewItemCategory(e.target.value as ShoppingCategory)}
                aria-label="Категория продукта"
                className="min-h-10 rounded-2xl bg-surface-raised px-2.5 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-accent"
              >
                {SHOPPING_CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {SHOPPING_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="flex min-h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-on active:scale-[0.95]"
                aria-label="Добавить в покупки"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>
          </div>

          {SHOPPING_CATEGORY_ORDER.map((cat) => {
            const items = state.shoppingItems.filter((i) => i.category === cat);
            if (items.length === 0) return null;
            return (
              <section key={cat} className="card-contain card-pad rounded-[24px] bg-surface">
                <h3 className="text-xs font-bold tracking-wider text-ink-subtle uppercase">
                  {SHOPPING_CATEGORY_LABELS[cat]}
                </h3>
                <ul className="mt-2.5 space-y-1.5">
                  {items.map((item) => (
                    <li key={item.id} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleShoppingItem(item.id)}
                        className={`flex min-h-11 min-w-0 flex-1 items-start gap-2.5 rounded-2xl px-3.5 py-2.5 text-left transition-transform duration-100 active:scale-[0.985] ${
                          item.checked
                            ? 'bg-sage-soft/75 text-ink-muted line-through'
                            : 'bg-surface-raised/60 text-ink'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                            item.checked ? 'animate-check-pop bg-sage text-sage-on' : 'bg-surface'
                          }`}
                        >
                          {item.checked && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs leading-snug font-semibold">
                            {item.name}
                          </span>
                          {item.note && (
                            <span className="mt-0.5 block text-[11px] text-ink-subtle no-underline">
                              {item.note}
                            </span>
                          )}
                        </span>
                      </button>
                      {item.isCustom && (
                        <button
                          type="button"
                          onClick={() => removeShoppingItem(item.id)}
                          className="flex h-10 w-9 shrink-0 items-center justify-center rounded-2xl bg-surface-raised text-ink-subtle hover:text-terracotta"
                          aria-label={`Удалить ${item.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
