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
  MACRO_TARGETS,
  MEAL_PLAN_ORDER,
  MEAL_PLANS,
  SHOPPING_CATEGORY_LABELS,
  SHOPPING_CATEGORY_ORDER,
  SUBSTITUTIONS,
} from '../../data/nutrition';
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

  const activePlan = MEAL_PLANS[todayLog.selectedMealPlanId] ?? MEAL_PLANS.classic;
  const totals = calculateDailyNutritionTotals(
    todayLog.selectedMealPlanId,
    todayLog.mealsDone,
    todayLog.cafeteriaEntries,
  );
  const kcalRatio = Math.min(1, totals.kcal / MACRO_TARGETS.kcalNumeric);

  const handleAddShopping = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    addShoppingItem(newItemCategory, newItemName);
    setNewItemName('');
  };

  const navButtons: { id: NutritionTab; label: string; icon: typeof BookOpen; badge?: number }[] = [
    { id: 'meals', label: 'Рацион', icon: BookOpen },
    { id: 'matcher', label: 'Подбор', icon: Sparkles },
    {
      id: 'cafeteria',
      label: 'Столовая',
      icon: Utensils,
      badge: todayLog.cafeteriaEntries.length || undefined,
    },
    { id: 'recipes', label: 'Рецепты', icon: ChefHat },
    {
      id: 'shopping',
      label: 'Покупки',
      icon: ShoppingCart,
      badge: state.shoppingItems.filter((i) => !i.checked).length || undefined,
    },
  ];

  return (
    <div className="app-stack pb-6">
      {/* Компактная плашка дневных ориентиров + живой подсчёт */}
      <section className="card-contain card-pad rounded-2xl border border-line bg-surface">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold tracking-wider text-ink-subtle uppercase">
              Ориентир дня
            </p>
            <p className="mt-0.5 font-mono text-base font-bold text-ink tabular-nums">
              {totals.kcal}{' '}
              <span className="text-xs font-normal text-ink-muted">
                / {MACRO_TARGETS.kcal} ккал
              </span>
            </p>
          </div>
          <div className="text-right font-mono text-xs tabular-nums">
            <span className="font-bold text-accent-bright">{totals.protein} г</span>
            <span className="text-ink-muted"> / {MACRO_TARGETS.protein} Б</span>
          </div>
        </div>

        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-raised">
          <div
            className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-200"
            style={{ transform: `scaleX(${kcalRatio})` }}
          />
        </div>

        <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-ink-subtle tabular-nums">
          <span>Жиры {MACRO_TARGETS.fat}</span>
          <span>Углеводы {MACRO_TARGETS.carbs}</span>
          <span>Вода {MACRO_TARGETS.waterLiters} л</span>
        </div>
      </section>

      {/* Переключатель подразделов — скроллируемый на узких экранах */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
        {navButtons.map((btn) => {
          const Icon = btn.icon;
          const active = subTab === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => setSubTab(btn.id)}
              className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-transform duration-100 active:scale-[0.97] ${
                active
                  ? 'border-accent/60 bg-accent-soft text-accent-bright'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{btn.label}</span>
              {btn.badge !== undefined && (
                <span className="rounded-md bg-ghost px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums">
                  {btn.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 1. РАЦИОН */}
      {subTab === 'meals' && (
        <div className="space-y-3">
          {/* Выбор одного из 4 конструкторов рациона */}
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {MEAL_PLAN_ORDER.map((id) => {
              const plan = MEAL_PLANS[id];
              const active = todayLog.selectedMealPlanId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMealPlan(id)}
                  className={`shrink-0 rounded-xl border px-3 py-2 text-left transition-transform duration-100 active:scale-[0.97] ${
                    active
                      ? 'border-accent/55 bg-accent-soft text-accent-bright'
                      : 'border-line bg-surface text-ink-muted'
                  }`}
                >
                  <p className="text-xs font-bold">{plan.shortName}</p>
                  <p className="mt-0.5 text-[10px] opacity-80">{plan.tag}</p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-sm font-bold text-ink">{activePlan.name}</h2>
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {activePlan.totals}
            </span>
          </div>

          {/* Список приёмов пищи */}
          <div className="space-y-2.5">
            {activePlan.meals.map((meal) => {
              const done = Boolean(todayLog.mealsDone[meal.id]);
              return (
                <button
                  key={meal.id}
                  type="button"
                  onClick={() => toggleMealDone(meal.id)}
                  className={`card-contain card-pad flex w-full items-start gap-3 rounded-2xl border text-left transition-transform duration-100 active:scale-[0.99] ${
                    done
                      ? 'border-sage/40 bg-sage-soft/80'
                      : 'border-line bg-surface hover:border-line-strong'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                      done
                        ? 'border-sage bg-sage text-sage-on'
                        : 'border-line-strong bg-surface-raised'
                    }`}
                  >
                    {done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-accent-bright tabular-nums">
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
                      <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
                        {meal.approxMacros}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                      {meal.description}
                    </p>

                    {(meal.hasCreatine || meal.tip) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {meal.hasCreatine && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-bright">
                            <Pill className="h-3 w-3" /> + 5 г креатина
                          </span>
                        )}
                        {meal.tip && (
                          <span className="rounded-md bg-surface-raised px-2 py-0.5 text-[11px] text-ink-muted">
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

          {/* Быстрая карточка перехода в Столовую */}
          <button
            type="button"
            onClick={() => setSubTab('cafeteria')}
            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-line-strong bg-surface-raised px-4 py-3 text-left active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Utensils className="h-4 w-4 shrink-0 text-accent-bright" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">Записать обед в столовой по граммам</p>
                <p className="text-[11px] text-ink-muted">
                  {todayLog.cafeteriaEntries.length > 0
                    ? `Уже записано позиций: ${todayLog.cafeteriaEntries.length}`
                    : 'Суп, гарнир, куриная котлета, салат, хлеб...'}
                </p>
              </div>
            </div>
            <span className="shrink-0 text-xs font-bold text-accent-bright">Открыть</span>
          </button>

          {/* Выручалка про столовую (скрывается в настройках) */}
          {state.tips.showCafeteriaWarning && (
            <div className="card-contain card-pad rounded-2xl border border-terracotta/35 bg-terracotta-soft">
              <div className="flex items-start gap-2">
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

          {/* Быстрые замены */}
          <section className="card-contain card-pad space-y-3 rounded-2xl border border-line bg-surface">
            <h3 className="text-xs font-bold tracking-wider text-ink-subtle uppercase">
              Шпаргалка быстрых замен
            </h3>
            <div className="space-y-2.5 text-xs">
              <div>
                <p className="font-semibold text-ink">Взаимозаменяемые гарниры</p>
                <p className="mt-0.5 leading-relaxed text-ink-muted">
                  {SUBSTITUTIONS.carbs.join(' · ')}
                </p>
              </div>
              <div>
                <p className="font-semibold text-ink">Равноценный белок</p>
                <ul className="mt-1 space-y-1 text-ink-muted">
                  {SUBSTITUTIONS.proteins.map((line) => (
                    <li key={line}>• {line}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-ink">Быстрый добор +350–450 ккал</p>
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
          <div className="card-contain card-pad space-y-2.5 rounded-2xl border border-line bg-surface">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-ink">Список покупок</h2>
              <button
                type="button"
                onClick={resetShoppingChecks}
                className="flex items-center gap-1 rounded-lg border border-line bg-surface-raised px-2.5 py-1 text-xs font-semibold text-ink-muted hover:text-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Сбросить галочки
              </button>
            </div>

            <form onSubmit={handleAddShopping} className="flex flex-wrap gap-1.5">
              <input
                type="text"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="Добавить свой продукт..."
                className="min-h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface-raised px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
              />
              <select
                value={newItemCategory}
                onChange={(e) => setNewItemCategory(e.target.value as ShoppingCategory)}
                aria-label="Категория продукта"
                className="min-h-10 rounded-xl border border-line bg-surface-raised px-2 text-xs text-ink focus:border-accent focus:outline-none"
              >
                {SHOPPING_CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {SHOPPING_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-accent px-3 text-xs font-bold text-accent-on active:scale-[0.97]"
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
              <section
                key={cat}
                className="card-contain card-pad rounded-2xl border border-line bg-surface"
              >
                <h3 className="text-xs font-bold tracking-wider text-ink-subtle uppercase">
                  {SHOPPING_CATEGORY_LABELS[cat]}
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {items.map((item) => (
                    <li key={item.id} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleShoppingItem(item.id)}
                        className={`flex min-h-11 min-w-0 flex-1 items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition-transform duration-100 active:scale-[0.99] ${
                          item.checked
                            ? 'border-sage/35 bg-sage-soft/65 text-ink-muted line-through'
                            : 'border-line bg-surface-raised/50 text-ink'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            item.checked
                              ? 'border-sage bg-sage text-sage-on'
                              : 'border-line-strong bg-surface'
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
                          className="flex h-10 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-raised text-ink-subtle hover:text-terracotta"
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
