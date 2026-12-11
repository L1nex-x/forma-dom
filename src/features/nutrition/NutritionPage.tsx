import {
  AlertTriangle,
  BookOpen,
  Check,
  ChefHat,
  ChevronDown,
  PenLine,
  Pill,
  Plus,
  RotateCcw,
  ShoppingCart,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import { type ComponentType, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  calculateDailyNutritionTotals,
  MEAL_PLAN_ORDER,
  MEAL_PLANS,
  SHOPPING_CATEGORY_LABELS,
  SHOPPING_CATEGORY_ORDER,
  SUBSTITUTIONS,
} from '../../data/nutrition';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { RollingNumber } from '../../design-system/RollingNumber';
import type { ShoppingCategory } from '../../types/app';
import { CafeteriaSection } from './CafeteriaSection';
import { FreeFoodSection } from './FreeFoodSection';
import { RecipeMatcherSection } from './RecipeMatcherSection';
import { RecipesSection } from './RecipesSection';

export type NutritionTab = 'meals' | 'free' | 'cafeteria' | 'matcher' | 'recipes' | 'shopping';

interface NutritionPageProps {
  subTab: NutritionTab;
  onSelectSubTab: (tab: NutritionTab) => void;
  focusSignal?: number;
}

/**
 * Экран «Питание» v3.5 в едином студийном стиле Hero:
 * — полностью следует активной теме и акценту (0 «залипшего жёлтого»);
 * — реальные КБЖУ за день (план + столовая + свободный офлайн-ввод);
 * — лаконичный интерфейс и быстрый ввод любой еды в 1 тап.
 */
export function NutritionPage({ subTab, onSelectSubTab, focusSignal = 0 }: NutritionPageProps) {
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

  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<ShoppingCategory>('snacks');

  const profile = state.profile;
  const activePlan = MEAL_PLANS[todayLog.selectedMealPlanId] ?? MEAL_PLANS.classic;
  const totals = calculateDailyNutritionTotals(
    todayLog.selectedMealPlanId,
    todayLog.mealsDone,
    todayLog.cafeteriaEntries,
    todayLog.freeFoodEntries,
  );
  const kcalMid = Math.round((profile.kcalMin + profile.kcalMax) / 2);
  const kcalRatio = Math.min(1, totals.kcal / Math.max(1, kcalMid));
  const proteinRatio = Math.min(1, totals.protein / Math.max(1, profile.proteinMax));
  const fatRatio = Math.min(1, totals.fat / Math.max(1, profile.fatMax));
  const carbsRatio = Math.min(1, totals.carbs / Math.max(1, profile.carbsMax));

  const handleAddShopping = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    addShoppingItem(newItemCategory, newItemName);
    setNewItemName('');
  };

  const tabs: {
    id: NutritionTab;
    label: string;
    icon: ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'meals', label: 'Рацион', icon: BookOpen },
    {
      id: 'free',
      label: 'Записать',
      icon: PenLine,
      badge: todayLog.freeFoodEntries.length,
    },
    {
      id: 'cafeteria',
      label: 'Столовая',
      icon: Utensils,
      badge: todayLog.cafeteriaEntries.length,
    },
    { id: 'matcher', label: 'Подбор', icon: Sparkles },
    { id: 'recipes', label: 'Рецепты', icon: ChefHat },
    {
      id: 'shopping',
      label: 'Покупки',
      icon: ShoppingCart,
      badge: state.shoppingItems.filter((i) => !i.checked).length,
    },
  ];

  return (
    <div className="pb-6">
      {/* ==================== 1. FULL-BLEED HERO ПИТАНИЯ (единый язык с «Сегодня») ==================== */}
      <section className="-mx-4 -mt-2 px-4 pt-2 pb-5 hero-aura-accent">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-ink-muted">Энергия за день</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <RollingNumber
                value={totals.kcal}
                className="font-mono text-[40px] leading-none font-extrabold tracking-[-0.03em] text-ink"
              />
              <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums">
                / {profile.kcalMin}–{profile.kcalMax}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="rounded-full bg-accent-soft px-2.5 py-1.5 font-mono text-xs font-extrabold text-accent-bright tabular-nums">
              {Math.round(kcalRatio * 100)}%
            </span>
            {subTab !== 'free' && (
              <button
                type="button"
                onClick={() => onSelectSubTab('free')}
                className="btn-primary inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1.5 text-xs font-extrabold text-accent-on"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                Еда
              </button>
            )}
          </div>
        </div>

        {/* Полосы Б / Ж / У — адаптируются к теме и режиму палитры */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-ink">Белок</p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-raised">
              <div
                className={`bar-scale-smooth h-full w-full rounded-full ${
                  proteinRatio >= 0.9 ? 'bg-sage' : 'bg-accent'
                }`}
                style={{ transform: `scaleX(${proteinRatio})` }}
              />
            </div>
            <p className="mt-1 font-mono text-[10.5px] font-bold text-accent-bright tabular-nums">
              {totals.protein}/{profile.proteinMax} г
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-[11px] font-bold text-ink">Жиры</p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-raised">
              <div
                className="bar-scale-smooth h-full w-full rounded-full bg-sleep"
                style={{ transform: `scaleX(${fatRatio})` }}
              />
            </div>
            <p className="mt-1 font-mono text-[10.5px] font-semibold text-ink-muted tabular-nums">
              {totals.fat}/{profile.fatMax} г
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-[11px] font-bold text-ink">Углеводы</p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-raised">
              <div
                className="bar-scale-smooth h-full w-full rounded-full bg-water"
                style={{ transform: `scaleX(${carbsRatio})` }}
              />
            </div>
            <p className="mt-1 font-mono text-[10.5px] font-semibold text-ink-muted tabular-nums">
              {totals.carbs}/{profile.carbsMax} г
            </p>
          </div>
        </div>

        {/* Свободная горизонтальная полоса разделов (без тесноты на 360px) */}
        <div
          role="tablist"
          aria-label="Разделы питания"
          className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto pb-0.5"
        >
          {tabs.map((tab) => {
            const active = tab.id === subTab;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectSubTab(tab.id)}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-100 active:scale-[0.95] ${
                  active ? 'bg-accent text-accent-on' : 'bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none font-extrabold tabular-nums ${
                      active ? 'bg-black/15 text-accent-on' : 'bg-accent-soft text-accent-bright'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* ==================== 2. КОНТЕНТ ПОДРАЗДЕЛА ==================== */}
      <div key={subTab} className="animate-reveal mt-2">
        {subTab === 'meals' && (
          <div className="space-y-5">
            {/* Конструкторы рациона */}
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
              {MEAL_PLAN_ORDER.map((id) => {
                const plan = MEAL_PLANS[id];
                const active = todayLog.selectedMealPlanId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMealPlan(id)}
                    className={`shrink-0 rounded-2xl px-4 py-2.5 text-left transition-transform duration-100 active:scale-[0.96] ${
                      active
                        ? 'bg-accent text-accent-on'
                        : 'bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    <p className="text-xs font-extrabold">{plan.shortName}</p>
                    <p className="mt-0.5 text-[10.5px] opacity-80">{plan.tag}</p>
                  </button>
                );
              })}
            </div>

            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2">
                <h2 className="font-display text-lg font-extrabold text-ink">{activePlan.name}</h2>
                <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums">
                  {activePlan.totals}
                </span>
              </div>

              <div className="divide-y divide-line border-y border-line">
                {activePlan.meals.map((meal) => {
                  const done = Boolean(todayLog.mealsDone[meal.id]);
                  return (
                    <button
                      key={meal.id}
                      type="button"
                      onClick={(e) => {
                        toggleMealDone(meal.id);
                        if (!done) emitParticlesFromEvent(e, 'meal');
                      }}
                      className={`flex w-full items-start gap-3 py-3.5 text-left transition-transform duration-100 active:scale-[0.99] ${
                        done ? '-mx-2 rounded-2xl bg-sage-soft/50 px-2' : ''
                      }`}
                    >
                      <span
                        key={`${meal.id}-${done ? '1' : '0'}`}
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                          done
                            ? 'animate-check-pop bg-sage text-sage-on'
                            : 'border border-line-strong bg-surface'
                        }`}
                      >
                        {done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono text-xs font-extrabold text-accent-bright tabular-nums">
                              {meal.time}
                            </span>
                            <span
                              className={`text-[15px] font-bold ${
                                done ? 'text-ink-subtle line-through' : 'text-ink'
                              }`}
                            >
                              {meal.label}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] font-semibold text-ink-subtle tabular-nums">
                            {meal.approxMacros}
                          </span>
                        </div>

                        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                          {meal.description}
                        </p>

                        {(meal.hasCreatine || meal.tip) && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {meal.hasCreatine && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-creatine-soft px-2.5 py-0.5 text-[11px] font-bold text-creatine-bright">
                                <Pill className="h-3 w-3" /> +{profile.creatineGrams} г креатина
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
            </div>

            {/* Быстрые переходы: свободный ввод и столовая */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onSelectSubTab('free')}
                className="btn-subtle flex items-center gap-2.5 rounded-[22px] bg-surface p-3.5 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-bright">
                  <PenLine className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-ink">Вне плана</p>
                  <p className="font-mono text-[10.5px] text-ink-muted tabular-nums">
                    {todayLog.freeFoodEntries.length > 0
                      ? `${todayLog.freeFoodEntries.length} поз.`
                      : 'Записать'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectSubTab('cafeteria')}
                className="btn-subtle flex items-center gap-2.5 rounded-[22px] bg-surface p-3.5 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-bright">
                  <Utensils className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-ink">Столовая</p>
                  <p className="font-mono text-[10.5px] text-ink-muted tabular-nums">
                    {todayLog.cafeteriaEntries.length > 0
                      ? `${todayLog.cafeteriaEntries.length} поз.`
                      : 'Обед'}
                  </p>
                </div>
              </button>
            </div>

            {state.tips.showCafeteriaWarning && (
              <div className="rounded-[22px] bg-terracotta-soft p-4">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-ink">
                      {SUBSTITUTIONS.cafeteriaRescue.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                      {SUBSTITUTIONS.cafeteriaRescue.text}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <section className="border-t border-line pt-3">
              <details className="disclosure">
                <summary className="flex min-h-10 items-center justify-between gap-2 text-sm font-extrabold text-ink">
                  <span>Быстрые замены</span>
                  <ChevronDown className="disclosure-chevron h-4 w-4 text-ink-subtle" />
                </summary>
                <div className="mt-3 space-y-3 text-xs">
                  <div>
                    <p className="font-bold text-ink">Гарниры</p>
                    <p className="mt-0.5 leading-relaxed text-ink-muted">
                      {SUBSTITUTIONS.carbs.join(' · ')}
                    </p>
                  </div>
                  <div>
                    <p className="font-bold text-ink">Белок</p>
                    <ul className="mt-1 space-y-1 text-ink-muted">
                      {SUBSTITUTIONS.proteins.map((line) => (
                        <li key={line}>• {line}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-bold text-ink">Добор +350–450 ккал</p>
                    <ul className="mt-1 space-y-1 text-ink-muted">
                      {SUBSTITUTIONS.quickCalories.map((line) => (
                        <li key={line}>• {line}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </details>
            </section>
          </div>
        )}

        {subTab === 'free' && <FreeFoodSection autoFocus={focusSignal > 0} />}
        {subTab === 'cafeteria' && <CafeteriaSection />}
        {subTab === 'matcher' && <RecipeMatcherSection />}
        {subTab === 'recipes' && <RecipesSection />}

        {subTab === 'shopping' && (
          <div className="space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold text-ink">Покупки</h2>
                <button
                  type="button"
                  onClick={resetShoppingChecks}
                  className="btn-subtle flex items-center gap-1 rounded-full bg-surface px-3 py-1.5 text-xs font-bold text-ink-muted hover:text-ink"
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
                  placeholder="Добавить продукт..."
                  className="min-h-11 min-w-0 flex-1 rounded-2xl bg-surface px-3.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <select
                  value={newItemCategory}
                  onChange={(e) => setNewItemCategory(e.target.value as ShoppingCategory)}
                  aria-label="Категория продукта"
                  className="min-h-11 rounded-2xl bg-surface px-2.5 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                >
                  {SHOPPING_CATEGORY_ORDER.map((cat) => (
                    <option key={cat} value={cat}>
                      {SHOPPING_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="btn-primary flex min-h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-on"
                  aria-label="Добавить в покупки"
                >
                  <Plus className="h-4.5 w-4.5" />
                </button>
              </form>
            </div>

            {SHOPPING_CATEGORY_ORDER.map((cat) => {
              const items = state.shoppingItems.filter((i) => i.category === cat);
              if (items.length === 0) return null;
              return (
                <section key={cat} className="card-contain border-t border-line pt-4">
                  <h3 className="text-xs font-extrabold text-ink-muted">
                    {SHOPPING_CATEGORY_LABELS[cat]}
                  </h3>
                  <ul className="mt-2 divide-y divide-line">
                    {items.map((item) => (
                      <li key={item.id} className="flex items-center gap-2 py-1">
                        <button
                          type="button"
                          onClick={() => toggleShoppingItem(item.id)}
                          className="flex min-h-11 min-w-0 flex-1 items-start gap-3 py-1.5 text-left"
                        >
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                              item.checked
                                ? 'animate-check-pop bg-sage text-sage-on'
                                : 'border border-line-strong bg-surface'
                            }`}
                          >
                            {item.checked && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={`block text-[13px] leading-snug font-semibold ${
                                item.checked ? 'text-ink-subtle line-through' : 'text-ink'
                              }`}
                            >
                              {item.name}
                            </span>
                            {item.note && (
                              <span className="mt-0.5 block text-[11px] text-ink-subtle">
                                {item.note}
                              </span>
                            )}
                          </span>
                        </button>
                        {item.isCustom && (
                          <button
                            type="button"
                            onClick={() => removeShoppingItem(item.id)}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-subtle hover:text-terracotta"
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
    </div>
  );
}
