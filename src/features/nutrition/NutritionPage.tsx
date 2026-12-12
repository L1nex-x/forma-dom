import {
  Ban,
  BookOpen,
  Camera,
  Check,
  ChefHat,
  ChevronDown,
  PenLine,
  Pill,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  calculateDailyNutritionTotals,
  MEAL_PLAN_ORDER,
  MEAL_PLANS,
  SUBSTITUTIONS,
} from '../../data/nutrition';
import { RECIPES } from '../../data/recipes';
import { ModalDialog } from '../../design-system/ModalDialog';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { RollingNumber } from '../../design-system/RollingNumber';
import { SegmentedControl, type SegmentOption } from '../../design-system/SegmentedControl';
import { DislikesEditor } from './DislikesEditor';
import { FreeFoodSection } from './FreeFoodSection';
import { RecipeMatcherSection } from './RecipeMatcherSection';
import { RecipesSection } from './RecipesSection';

export type NutritionTab = 'log' | 'plans' | 'recipes';
type RecipesMode = 'all' | 'matcher';

interface NutritionPageProps {
  subTab: NutritionTab;
  onSelectSubTab: (tab: NutritionTab) => void;
  focusSignal?: number;
  onOpenPhotoScanner: (file?: File) => void;
}

const NUTRITION_TABS: SegmentOption<NutritionTab>[] = [
  { id: 'log', label: 'Еда дня', icon: PenLine },
  { id: 'plans', label: 'Рационы', icon: BookOpen },
  { id: 'recipes', label: 'Рецепты', icon: ChefHat },
];

/**
 * Экран «Питание» v4.0:
 * — чистые 3 вкладки без лишнего шума (Еда дня · Рационы · Рецепты);
 * — ИИ-сканер блюд по фото + офлайн-учёт КБЖУ в 1 тап;
 * — полностью следует активной теме и кастомному RGB-акценту.
 */
export function NutritionPage({
  subTab,
  onSelectSubTab,
  focusSignal = 0,
  onOpenPhotoScanner,
}: NutritionPageProps) {
  const { state, todayLog, setMealPlan, toggleMealDone } = useApp();

  const [recipesMode, setRecipesMode] = useState<RecipesMode>('all');
  const [dislikesOpen, setDislikesOpen] = useState(false);

  const profile = state.profile;
  const activePlan = MEAL_PLANS[todayLog.selectedMealPlanId] ?? MEAL_PLANS.classic;
  const totals = calculateDailyNutritionTotals(
    todayLog.selectedMealPlanId,
    todayLog.mealsDone,
    todayLog.freeFoodEntries,
  );
  const kcalMid = Math.round((profile.kcalMin + profile.kcalMax) / 2);
  const kcalRatio = Math.min(1, totals.kcal / Math.max(1, kcalMid));
  const proteinRatio = Math.min(1, totals.protein / Math.max(1, profile.proteinMax));
  const fatRatio = Math.min(1, totals.fat / Math.max(1, profile.fatMax));
  const carbsRatio = Math.min(1, totals.carbs / Math.max(1, profile.carbsMax));

  return (
    <div className="pb-6">
      {/* ==================== 1. FULL-BLEED HERO ПИТАНИЯ ==================== */}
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
            <button
              type="button"
              onClick={() => onOpenPhotoScanner()}
              className="btn-primary inline-flex min-h-9 items-center gap-1.5 rounded-full bg-accent px-3 text-xs font-extrabold text-accent-on"
              aria-label="Сфоткать блюдо"
            >
              <Camera className="h-3.5 w-3.5" />
              Фото
            </button>
          </div>
        </div>

        {/* Полосы Б / Ж / У */}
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

        {/* Скользящий 3-вкладочный переключатель */}
        <div className="mt-5">
          <SegmentedControl
            options={NUTRITION_TABS}
            value={subTab}
            onChange={onSelectSubTab}
            ariaLabel="Разделы питания"
          />
        </div>
      </section>

      {/* ==================== 2. КОНТЕНТ ПОДРАЗДЕЛА ==================== */}
      <div key={subTab} className="animate-reveal mt-3">
        {subTab === 'log' && (
          <FreeFoodSection autoFocus={focusSignal > 0} onOpenPhotoScanner={onOpenPhotoScanner} />
        )}

        {subTab === 'plans' && (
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
                    className={`shrink-0 rounded-2xl px-4 py-2.5 text-left ${
                      active
                        ? 'btn-primary bg-accent text-accent-on'
                        : 'btn-subtle bg-surface text-ink-muted hover:text-ink'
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

        {subTab === 'recipes' && (
          <div className="space-y-4">
            {/* Режим рецептов: Все / По продуктам дома + компактная шторка нелюбимых */}
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-full bg-surface p-1">
                <button
                  type="button"
                  onClick={() => setRecipesMode('all')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold ${
                    recipesMode === 'all'
                      ? 'btn-primary bg-accent text-accent-on'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Все · {RECIPES.length}
                </button>
                <button
                  type="button"
                  onClick={() => setRecipesMode('matcher')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold ${
                    recipesMode === 'matcher'
                      ? 'btn-primary bg-accent text-accent-on'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  Из того, что есть
                </button>
              </div>

              <button
                type="button"
                onClick={() => setDislikesOpen(true)}
                className="btn-subtle inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-3 py-2 text-[11px] font-bold text-ink-muted hover:text-ink"
                aria-label="Настроить нелюбимые продукты"
              >
                <Ban className="h-3.5 w-3.5 text-terracotta" />
                <span className="font-mono tabular-nums">{state.dislikedFoods.length}</span>
              </button>
            </div>

            {recipesMode === 'all' ? <RecipesSection /> : <RecipeMatcherSection />}
          </div>
        )}
      </div>

      {/* Шторка списка нелюбимых продуктов */}
      <ModalDialog
        open={dislikesOpen}
        onClose={() => setDislikesOpen(false)}
        title="Нелюбимые продукты"
        subtitle="Подсвечиваются и скрываются в подборе рецептов"
      >
        <DislikesEditor compact />
      </ModalDialog>
    </div>
  );
}
