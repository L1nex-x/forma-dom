import {
  Ban,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  Layers,
  Pencil,
  PenLine,
  Pill,
  Plus,
  Repeat2,
  ScanLine,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  calculateDailyNutritionTotals,
  MEAL_PLAN_ORDER,
  MEAL_PLANS,
  SUBSTITUTIONS,
} from '../../data/nutrition';
import { RECIPES } from '../../data/recipes';
import { getScheduleForWeekday } from '../../data/workouts';
import { ActivityRings } from '../../design-system/ActivityRings';
import { ModalDialog } from '../../design-system/ModalDialog';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { RollingNumber } from '../../design-system/RollingNumber';
import { SegmentedControl, type SegmentOption } from '../../design-system/SegmentedControl';
import type { FreeFoodEntry, MealCombo } from '../../types/app';
import { computeCalorieCoach } from '../../utils/calorieCoach';
import { findDislikedFoodHitsInText } from '../../utils/dislikedFoodsMatcher';
import { CalorieCoachBanner } from './CalorieCoachBanner';
import { DislikesEditor } from './DislikesEditor';
import { EveningTopUpSheet } from './EveningTopUpSheet';
import { FreeFoodSection } from './FreeFoodSection';
import { MealComboBuilderModal, MealComboPreviewModal } from './MealComboModal';
import { QuickRepeatFoodModal } from './QuickRepeatFoodModal';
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
  { id: 'log', label: 'Дневник', icon: PenLine },
  { id: 'plans', label: 'Рационы', icon: BookOpen },
  { id: 'recipes', label: 'Рецепты', icon: ChefHat },
];

/**
 * Экран «Питание» v4.1 (перекомпоновка в духе MacroFactor / Yazio / Apple Health):
 * — компактный баланс ккал с кольцом прогресса, остатком и тремя полосами Б/Ж/У;
 * — быстрая 4-кнопочная полоса действий (Фото · Текст · Повторить · Рецепты);
 * — 80 домашних рецептов с умными фильтрами, порциями и 1-тап записью.
 */
export function NutritionPage({
  subTab,
  onSelectSubTab,
  focusSignal = 0,
  onOpenPhotoScanner,
}: NutritionPageProps) {
  const {
    state,
    todayKey,
    todayLog,
    setMealPlan,
    toggleMealDone,
    updateProfile,
    applyCalorieCoachAdjustment,
    dismissCalorieCoach,
  } = useApp();

  const [recipesMode, setRecipesMode] = useState<RecipesMode>('all');
  const [dislikesOpen, setDislikesOpen] = useState(false);
  const [dislikesMounted, setDislikesMounted] = useState(false);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [repeatMounted, setRepeatMounted] = useState(false);
  const [goalEditorOpen, setGoalEditorOpen] = useState(false);
  const [goalEditorMounted, setGoalEditorMounted] = useState(false);
  const [goalKcalMin, setGoalKcalMin] = useState('');
  const [goalKcalMax, setGoalKcalMax] = useState('');
  const [goalProtMin, setGoalProtMin] = useState('');
  const [goalProtMax, setGoalProtMax] = useState('');
  const [localFocusTick, setLocalFocusTick] = useState(0);
  // Комбо-блюда и Добор дня (ленивый mount — 0 нагрузки на переключение вкладки)
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [topUpMounted, setTopUpMounted] = useState(false);
  const [previewCombo, setPreviewCombo] = useState<MealCombo | null>(null);
  const [previewComboMounted, setPreviewComboMounted] = useState(false);
  const [builderComboOpen, setBuilderComboOpen] = useState(false);
  const [builderComboMounted, setBuilderComboMounted] = useState(false);
  const [editingCombo, setEditingCombo] = useState<MealCombo | null>(null);
  const [prefillComboEntries, setPrefillComboEntries] = useState<FreeFoodEntry[] | null>(null);
  // Поэтапный mount нижней секции дневника и коуча калорий для 0 Long Tasks на 4× CPU throttling
  const [logReady, setLogReady] = useState(false);
  const [coachReady, setCoachReady] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => setLogReady(true), 60);
    const t2 = window.setTimeout(() => setCoachReady(true), 130);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  const profile = state.profile;
  const calorieCoach = useMemo(
    () => (coachReady ? computeCalorieCoach(state, todayKey) : null),
    [coachReady, state, todayKey],
  );

  const openGoalEditor = () => {
    setGoalKcalMin(String(profile.kcalMin));
    setGoalKcalMax(String(profile.kcalMax));
    setGoalProtMin(String(profile.proteinMin));
    setGoalProtMax(String(profile.proteinMax));
    setGoalEditorMounted(true);
    setGoalEditorOpen(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const kMin = Math.max(
      1400,
      Math.min(4500, Number.parseInt(goalKcalMin, 10) || profile.kcalMin),
    );
    const kMax = Math.max(
      kMin + 50,
      Math.min(4800, Number.parseInt(goalKcalMax, 10) || kMin + 150),
    );
    const pMin = Math.max(
      50,
      Math.min(240, Number.parseInt(goalProtMin, 10) || profile.proteinMin),
    );
    const pMax = Math.max(pMin + 5, Math.min(260, Number.parseInt(goalProtMax, 10) || pMin + 15));
    updateProfile({
      kcalMin: kMin,
      kcalMax: kMax,
      proteinMin: pMin,
      proteinMax: pMax,
    });
    setGoalEditorOpen(false);
  };
  const activePlan = MEAL_PLANS[todayLog.selectedMealPlanId] ?? MEAL_PLANS.mon;
  const activePlanSchedule = getScheduleForWeekday(activePlan.weekdayIndex);
  const activePlanIsWorkoutDay = activePlanSchedule.workoutId !== null;
  const totals = calculateDailyNutritionTotals(
    todayLog.selectedMealPlanId,
    todayLog.mealsDone,
    todayLog.freeFoodEntries,
  );
  const kcalMid = Math.round((profile.kcalMin + profile.kcalMax) / 2);
  const kcalRemaining = Math.max(0, profile.kcalMin - totals.kcal);
  const proteinRemaining = Math.max(0, profile.proteinMin - totals.protein);
  const isDailyGoalClosed = kcalRemaining <= 90 && proteinRemaining <= 10;
  const kcalRatio = Math.min(1, totals.kcal / Math.max(1, kcalMid));
  const proteinRatio = Math.min(1, totals.protein / Math.max(1, profile.proteinMax));
  const fatRatio = Math.min(1, totals.fat / Math.max(1, profile.fatMax));
  const carbsRatio = Math.min(1, totals.carbs / Math.max(1, profile.carbsMax));

  const handleQuickTextFocus = () => {
    onSelectSubTab('log');
    setLocalFocusTick((n) => n + 1);
  };

  return (
    <div className="pb-6">
      {/* ==================== 1. ОТКРЫТЫЙ МОНУМЕНТАЛЬНЫЙ БАЛАНС КБЖУ (КОНЦЕПТ B × ФОРМА) ==================== */}
      <section className="pb-4">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold">
              <span className="text-ink-muted">Баланс КБЖУ</span>
              <span className="text-ink-subtle">·</span>
              <span
                className={`metric-inline ${
                  kcalRemaining === 0 ? 'text-sage' : 'text-accent-bright'
                }`}
              >
                {kcalRemaining === 0 ? 'В цели' : `остаток ${kcalRemaining} ккал`}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
              <RollingNumber
                value={totals.kcal}
                className="metric-display text-[48px] leading-none font-bold text-ink"
              />
              <button
                type="button"
                onClick={openGoalEditor}
                className="metric-inline inline-flex items-center gap-1 py-0.5 text-[13px] font-medium text-ink-muted hover:text-ink"
                title="Изменить цель по ккал и белку"
              >
                <span>
                  / {profile.kcalMin}–{profile.kcalMax} ккал
                </span>
                <Pencil className="h-3 w-3 text-ink-subtle" />
              </button>
            </div>
          </div>

          <ActivityRings
            size={72}
            strokeWidth={5}
            gap={3}
            ariaLabel={`Калории за день: ${Math.round(kcalRatio * 100)}%`}
            rings={[
              {
                id: 'kcal',
                progress: kcalRatio,
                color: kcalRemaining === 0 ? 'var(--sage)' : 'var(--accent)',
              },
            ]}
            center={
              <span className="metric-display text-[17px] font-bold text-ink">
                {Math.round(kcalRatio * 100)}
                <span className="text-[10.5px] font-medium text-ink-muted">%</span>
              </span>
            }
          />
        </div>

        {/* Тонкая сплошная шкала калорий */}
        <div className="mt-3.5 h-[3.5px] w-full overflow-hidden rounded-full bg-line">
          <div
            className={`bar-scale-smooth h-full w-full rounded-full ${
              kcalRemaining === 0 ? 'bg-sage' : 'bg-accent'
            }`}
            style={{ transform: `scaleX(${kcalRatio})` }}
          />
        </div>

        {/* 3 открытые колонки Б / Ж / У через вертикальные 1px линии (Концепт B) */}
        <div className="mt-4 grid grid-cols-3 divide-x divide-line border-b border-line pb-4">
          <div className="min-w-0 pr-3">
            <span className="block text-[11.5px] font-medium text-ink-muted">Белки</span>
            <p className="mt-1 metric-display text-[26px] leading-none font-bold text-ink">
              {totals.protein}
              <span className="ml-0.5 font-sans text-[12px] font-medium text-ink-muted">г</span>
            </p>
            <p className="mt-1 metric-inline text-[11px] text-ink-subtle">
              цель {profile.proteinMax} г
            </p>
            <div className="mt-2 h-[2.5px] overflow-hidden rounded-full bg-line">
              <div
                className={`bar-scale-smooth h-full w-full rounded-full ${
                  proteinRatio >= 0.9 ? 'bg-sage' : 'bg-accent'
                }`}
                style={{ transform: `scaleX(${proteinRatio})` }}
              />
            </div>
          </div>

          <div className="min-w-0 px-3">
            <span className="block text-[11.5px] font-medium text-ink-muted">Жиры</span>
            <p className="mt-1 metric-display text-[26px] leading-none font-bold text-ink">
              {totals.fat}
              <span className="ml-0.5 font-sans text-[12px] font-medium text-ink-muted">г</span>
            </p>
            <p className="mt-1 metric-inline text-[11px] text-ink-subtle">
              цель {profile.fatMax} г
            </p>
            <div className="mt-2 h-[2.5px] overflow-hidden rounded-full bg-line">
              <div
                className="bar-scale-smooth h-full w-full rounded-full bg-sleep"
                style={{ transform: `scaleX(${fatRatio})` }}
              />
            </div>
          </div>

          <div className="min-w-0 pl-3">
            <span className="block text-[11.5px] font-medium text-ink-muted">Углеводы</span>
            <p className="mt-1 metric-display text-[26px] leading-none font-bold text-ink">
              {totals.carbs}
              <span className="ml-0.5 font-sans text-[12px] font-medium text-ink-muted">г</span>
            </p>
            <p className="mt-1 metric-inline text-[11px] text-ink-subtle">
              цель {profile.carbsMax} г
            </p>
            <div className="mt-2 h-[2.5px] overflow-hidden rounded-full bg-line">
              <div
                className="bar-scale-smooth h-full w-full rounded-full bg-water"
                style={{ transform: `scaleX(${carbsRatio})` }}
              />
            </div>
          </div>
        </div>

        {/* Полоса из 4 быстрых действий: акцентная капсула «Камера» + 3 контурные кнопки */}
        <div className="mt-4 grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => onOpenPhotoScanner()}
            className="btn-primary flex flex-col items-center justify-center gap-1 rounded-full py-2.5"
          >
            <Camera className="h-4 w-4" />
            <span className="font-display text-[11.5px] font-semibold tracking-[0.02em] uppercase">
              Камера
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRecipesMode('matcher');
              onSelectSubTab('recipes');
            }}
            className="btn-outline flex flex-col items-center justify-center gap-1 rounded-full py-2.5 text-ink"
          >
            <ScanLine className="h-4 w-4 text-accent-bright" />
            <span className="font-display text-[11.5px] font-semibold tracking-[0.02em] uppercase">
              Состав
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRepeatMounted(true);
              setRepeatOpen(true);
            }}
            className="btn-outline flex flex-col items-center justify-center gap-1 rounded-full py-2.5 text-ink"
          >
            <Repeat2 className="h-4 w-4 text-sage" />
            <span className="font-display text-[11.5px] font-semibold tracking-[0.02em] uppercase">
              Повтор
            </span>
          </button>

          <button
            type="button"
            onClick={handleQuickTextFocus}
            className="btn-outline flex flex-col items-center justify-center gap-1 rounded-full py-2.5 text-ink"
          >
            <PenLine className="h-4 w-4 text-creatine-bright" />
            <span className="font-display text-[11.5px] font-semibold tracking-[0.02em] uppercase">
              Текст
            </span>
          </button>
        </div>

        {/* Открытые editorial-вкладки разделов */}
        <div className="mt-4">
          <SegmentedControl
            options={NUTRITION_TABS}
            value={subTab}
            onChange={onSelectSubTab}
            ariaLabel="Разделы питания"
          />
        </div>
      </section>

      {/* ==================== АДАПТИВНЫЙ КОУЧ КАЛОРИЙ (только когда нужна поправка) ==================== */}
      {calorieCoach?.actionable && !calorieCoach.dismissedToday && (
        <div className="mt-3">
          <CalorieCoachBanner
            insight={calorieCoach}
            onApply={applyCalorieCoachAdjustment}
            onDismiss={dismissCalorieCoach}
          />
        </div>
      )}

      {/* ==================== 2. КОНТЕНТ ПОДРАЗДЕЛА ==================== */}
      <div key={subTab} className="animate-reveal mt-3">
        {subTab === 'log' && (
          <div className="space-y-4">
            {/* Открытая строка «Добор дня» */}
            {isDailyGoalClosed ? (
              <div className="flex items-center justify-between gap-2 border-b border-line pb-3.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-sage">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Цель дня закрыта
                </span>
                <span className="metric-inline text-[11.5px] font-semibold text-ink-muted">
                  {totals.kcal} ккал · Б {totals.protein} г
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2.5 border-b border-line pb-3.5">
                <div className="min-w-0">
                  <p className="text-[11.5px] font-medium text-ink-muted">Добор дня</p>
                  <p className="mt-0.5 metric-inline text-[13px] leading-snug font-semibold text-ink">
                    {kcalRemaining > 0 && proteinRemaining > 0
                      ? `${kcalRemaining} ккал · Б ${proteinRemaining} г`
                      : kcalRemaining > 0
                        ? `Осталось ${kcalRemaining} ккал`
                        : `Добрать Б ${proteinRemaining} г`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTopUpMounted(true);
                    setTopUpOpen(true);
                  }}
                  className="btn-outline inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border-accent/55 px-3.5 text-xs font-semibold text-accent-bright"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Подобрать
                </button>
              </div>
            )}

            {/* Полоса «Мои комбо» в 1 тап + быстрое создание */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
                  <Layers className="h-3.5 w-3.5 text-accent-bright" />
                  Мои комбо
                  {state.mealCombos.length > 0 && (
                    <span className="metric-inline text-[11px] text-ink-subtle">
                      ({state.mealCombos.length})
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCombo(null);
                    setPrefillComboEntries(null);
                    setBuilderComboMounted(true);
                    setBuilderComboOpen(true);
                  }}
                  className="btn-outline inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-[11.5px] font-semibold text-accent-bright"
                >
                  <Plus className="h-3 w-3 stroke-[2.75]" />
                  Комбо
                </button>
              </div>

              {state.mealCombos.length > 0 && (
                <div className="no-scrollbar -mx-4 flex snap-x snap-proximity gap-2 overflow-x-auto px-4 pb-0.5">
                  {state.mealCombos.map((combo) => (
                    <button
                      key={combo.id}
                      type="button"
                      onClick={() => {
                        setPreviewComboMounted(true);
                        setPreviewCombo(combo);
                      }}
                      className="btn-subtle flex max-w-[14rem] shrink-0 snap-start flex-col rounded-2xl bg-surface px-3.5 py-2.5 text-left"
                    >
                      <span className="w-full truncate text-xs font-semibold text-ink">
                        {combo.name}
                      </span>
                      <span className="mt-0.5 metric-inline text-[10.5px] font-bold text-accent-bright">
                        {combo.kcal} ккал · Б {combo.protein} · {combo.totalGrams}г
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {logReady && (
              <FreeFoodSection
                autoFocus={focusSignal + localFocusTick > 0}
                focusKey={focusSignal + localFocusTick}
                onOpenPhotoScanner={onOpenPhotoScanner}
                onOpenRepeat={() => {
                  setRepeatMounted(true);
                  setRepeatOpen(true);
                }}
                onSaveTodayAsCombo={(entries) => {
                  setEditingCombo(null);
                  setPrefillComboEntries(entries);
                  setBuilderComboMounted(true);
                  setBuilderComboOpen(true);
                }}
              />
            )}
          </div>
        )}

        {subTab === 'plans' && (
          <div className="space-y-5">
            {/* Чистая 7-дневная открытая полоса Пн–Вс (в едином стиле с «Тренировкой») */}
            <div
              className="grid grid-cols-7 gap-1 border-b border-line pb-3"
              role="tablist"
              aria-label="Дни недели"
            >
              {MEAL_PLAN_ORDER.map((id) => {
                const plan = MEAL_PLANS[id];
                const active = todayLog.selectedMealPlanId === id;
                const isWorkoutDay = getScheduleForWeekday(plan.weekdayIndex).workoutId !== null;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={plan.name}
                    onClick={() => setMealPlan(id)}
                    className={`pressable flex min-h-11 flex-col items-center justify-center rounded-full py-1.5 ${
                      active
                        ? 'btn-primary bg-accent text-accent-on'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <span className="font-display text-[13.5px] leading-none font-semibold tracking-[0.02em] uppercase">
                      {plan.shortName}
                    </span>
                    <span className="mt-1.5 flex h-1.5 w-1.5 items-center justify-center">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isWorkoutDay
                            ? active
                              ? 'bg-accent-on'
                              : 'bg-accent'
                            : active
                              ? 'bg-accent-on/55'
                              : 'bg-ink-subtle/35'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold text-ink">{activePlan.name}</h2>
                  <p className="mt-0.5 metric-inline text-xs font-semibold text-ink-muted">
                    {activePlan.totals}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${
                    activePlanIsWorkoutDay
                      ? 'bg-accent-soft text-accent-bright'
                      : 'bg-sage-soft text-sage'
                  }`}
                >
                  {activePlanIsWorkoutDay ? 'Тренировка' : 'Отдых'}
                </span>
              </div>

              <div className="divide-y divide-line border-y border-line">
                {activePlan.meals.map((meal) => {
                  const done = Boolean(todayLog.mealsDone[meal.id]);
                  const dislikedHits = findDislikedFoodHitsInText(
                    meal.description,
                    state.dislikedFoods,
                  );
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
                            <span className="metric-inline text-xs font-semibold text-accent-bright">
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
                          <span className="metric-inline text-[11px] font-semibold text-ink-subtle">
                            {meal.approxMacros}
                          </span>
                        </div>

                        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                          {meal.description}
                        </p>

                        {(meal.hasCreatine || meal.tip || dislikedHits.length > 0) && (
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
                            {dislikedHits.length > 0 && (
                              <span className="rounded-full bg-terracotta-soft px-2.5 py-0.5 text-[11px] font-bold text-terracotta">
                                Исключить: {dislikedHits.join(', ')}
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
                <summary className="flex min-h-10 items-center justify-between gap-2 text-sm font-semibold text-ink">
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
            {/* Переключатель каталога 80 рецептов и офлайн-подбора + шторка нелюбимых */}
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-full bg-surface p-1">
                <button
                  type="button"
                  onClick={() => setRecipesMode('all')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold ${
                    recipesMode === 'all'
                      ? 'btn-primary border-transparent bg-accent text-accent-on'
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
                      ? 'btn-primary border-transparent bg-accent text-accent-on'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  По продуктам
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setDislikesMounted(true);
                  setDislikesOpen(true);
                }}
                className="btn-subtle inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-3 py-2 text-[11px] font-bold text-ink-muted hover:text-ink"
                aria-label="Настроить нелюбимые продукты"
              >
                <Ban className="h-3.5 w-3.5 text-terracotta" />
                <span className="metric-inline">{state.dislikedFoods.length}</span>
              </button>
            </div>

            {recipesMode === 'all' ? <RecipesSection /> : <RecipeMatcherSection />}
          </div>
        )}
      </div>

      {/* Шторка 1-тап повтора вчерашних и частых блюд (монтируется только при открытии) */}
      {repeatMounted && (
        <QuickRepeatFoodModal open={repeatOpen} onClose={() => setRepeatOpen(false)} />
      )}

      {/* Шторка списка нелюбимых продуктов */}
      {dislikesMounted && (
        <ModalDialog
          open={dislikesOpen}
          onClose={() => setDislikesOpen(false)}
          title="Нелюбимые продукты"
        >
          <DislikesEditor compact />
        </ModalDialog>
      )}

      {/* Компактная шторка правки цели по калориям и белку */}
      {goalEditorMounted && (
        <ModalDialog
          open={goalEditorOpen}
          onClose={() => setGoalEditorOpen(false)}
          title="Цель питания"
        >
          <form onSubmit={handleSaveGoal} className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="text-xs font-bold text-ink-muted">
                Ккал от
                <input
                  type="text"
                  inputMode="numeric"
                  value={goalKcalMin}
                  onChange={(e) => setGoalKcalMin(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                  className="mt-1.5 min-h-11 w-full rounded-2xl bg-surface-raised px-3 metric-inline text-sm font-semibold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </label>
              <label className="text-xs font-bold text-ink-muted">
                Ккал до
                <input
                  type="text"
                  inputMode="numeric"
                  value={goalKcalMax}
                  onChange={(e) => setGoalKcalMax(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                  className="mt-1.5 min-h-11 w-full rounded-2xl bg-surface-raised px-3 metric-inline text-sm font-semibold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </label>
              <label className="text-xs font-bold text-ink-muted">
                Белок от (г)
                <input
                  type="text"
                  inputMode="numeric"
                  value={goalProtMin}
                  onChange={(e) => setGoalProtMin(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
                  className="mt-1.5 min-h-11 w-full rounded-2xl bg-surface-raised px-3 metric-inline text-sm font-semibold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </label>
              <label className="text-xs font-bold text-ink-muted">
                Белок до (г)
                <input
                  type="text"
                  inputMode="numeric"
                  value={goalProtMax}
                  onChange={(e) => setGoalProtMax(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
                  className="mt-1.5 min-h-11 w-full rounded-2xl bg-surface-raised px-3 metric-inline text-sm font-semibold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </label>
            </div>
            <button
              type="submit"
              className="btn-primary flex min-h-12 w-full items-center justify-center rounded-2xl text-sm font-semibold"
            >
              Сохранить
            </button>
          </form>
        </ModalDialog>
      )}

      {/* Умный офлайн-подбор «Добор дня» */}
      {topUpMounted && <EveningTopUpSheet open={topUpOpen} onClose={() => setTopUpOpen(false)} />}

      {/* 1-тап предпросмотр и запись комбо-блюда */}
      {previewComboMounted && (
        <MealComboPreviewModal
          combo={previewCombo}
          onClose={() => setPreviewCombo(null)}
          onEdit={(c) => {
            setEditingCombo(c);
            setPrefillComboEntries(null);
            setBuilderComboMounted(true);
            setBuilderComboOpen(true);
          }}
        />
      )}

      {/* Конструктор / редактирование комбо-блюда */}
      {builderComboMounted && (
        <MealComboBuilderModal
          open={builderComboOpen}
          editingCombo={editingCombo}
          prefillFromToday={prefillComboEntries}
          onClose={() => setBuilderComboOpen(false)}
        />
      )}
    </div>
  );
}
