import {
  ArrowUpRight,
  BarChart3,
  BedDouble,
  Camera,
  Check,
  Clock,
  Droplets,
  Flame,
  HeartPulse,
  Info,
  Leaf,
  Minus,
  Moon,
  Pill,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { calculateDailyNutritionTotals, MEAL_PLAN_ORDER, MEAL_PLANS } from '../../data/nutrition';
import {
  getSupplementColorMeta,
  getSupplementTimingDetail,
  SUPPLEMENT_TIMING_LABELS,
  SUPPLEMENT_TIMING_ORDER,
  sortSupplementsChronologically,
} from '../../data/supplements';
import { getScheduleForWeekday, WEEKLY_SCHEDULE, WORKOUT_PLANS } from '../../data/workouts';
import { ActivityRings } from '../../design-system/ActivityRings';
import { emitCelebrationBurst, emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { RollingNumber } from '../../design-system/RollingNumber';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import type { SupplementItem, TabId, WorkoutId } from '../../types/app';
import { getLatestWeightKg, getTodayAutoWaterNorm } from '../../utils/autoNorms';
import {
  calculateWeekStreak,
  formatRussianDateLong,
  getLocalWeekdayIndex,
  isActiveSessionFromToday,
  parseDateKey,
  toDateKey,
} from '../../utils/dates';
import { computeDailyReadiness } from '../../utils/readinessEngine';
import {
  formatSleepDuration,
  formatSleepFormula,
  formatSleepIntervalLabel,
  getNapsMinutes,
  getSleepQualityMeta,
} from '../../utils/sleep';
import { shouldPromptWeeklyReviewOnToday } from '../../utils/weeklyReviewEngine';
import { WeeklyReviewSheet } from '../calendar/WeeklyReviewSheet';
import { ReadinessSheet } from './ReadinessSheet';
import { SickModeSheet } from './SickModeSheet';
import { type SleepModalMode, SleepTrackerModal } from './SleepTrackerModal';
import { SupplementProtocolSheet } from './SupplementProtocolSheet';
import { SupplementsCatalogModal } from './SupplementsCatalogModal';

interface TodayPageProps {
  onGoToWorkout: (workoutId: WorkoutId) => void;
  onGoToRestDay: (weekdayIndex: number) => void;
  onGoToTab: (tab: TabId) => void;
  onOpenFreeFood: () => void;
  onOpenPhotoScanner: (file?: File) => void;
}

const WATER_SEGMENTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const WATER_QUICK_AMOUNTS = [{ ml: 150 }, { ml: 250, primary: true }, { ml: 500 }] as const;

export function TodayPage({
  onGoToWorkout,
  onGoToRestDay,
  onGoToTab,
  onOpenFreeFood,
  onOpenPhotoScanner,
}: TodayPageProps) {
  const {
    state,
    todayKey,
    todayLog,
    toggleSupplementDone,
    addWater,
    resetWater,
    setTodaySleep,
    addTodaySleepNap,
    updateTodaySleepNap,
    removeTodaySleepNap,
    clearTodaySleep,
    togglePlanB,
    toggleSickMode,
    setRampUpRemaining,
    setMealPlan,
    startWorkout,
    markWeeklyReviewViewed,
  } = useApp();

  const [waterBounceKey, setWaterBounceKey] = useState(0);
  const [waterInfoOpen, setWaterInfoOpen] = useState(false);
  const [suppAnimKey, setSuppAnimKey] = useState<Record<string, number>>({});
  const [sickSheetOpen, setSickSheetOpen] = useState(false);
  const [sleepModalOpen, setSleepModalOpen] = useState(false);
  const [sleepModalMode, setSleepModalMode] = useState<SleepModalMode>('main');
  const [supplementsModalOpen, setSupplementsModalOpen] = useState(false);
  const [protocolItem, setProtocolItem] = useState<SupplementItem | null>(null);
  const [protocolMounted, setProtocolMounted] = useState(false);
  const [readinessOpen, setReadinessOpen] = useState(false);
  const [readinessMounted, setReadinessMounted] = useState(false);
  const [weeklyReviewOpen, setWeeklyReviewOpen] = useState(false);
  const [weeklyReviewMounted, setWeeklyReviewMounted] = useState(false);
  // 2-кадровый mount нижней полосы питания (ниже первого экрана) для 0 Long Tasks на 4× CPU throttling
  const [belowFoldReady, setBelowFoldReady] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setBelowFoldReady(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const today = useMemo(() => parseDateKey(todayKey), [todayKey]);
  const weekdayIndex = getLocalWeekdayIndex(today);
  const scheduleToday = getScheduleForWeekday(weekdayIndex);
  const sickActive = state.sickMode.active;
  const rampUpRemaining = state.sickMode.rampUpRemaining;
  const profile = state.profile;

  const effectiveWorkoutId: WorkoutId | null = todayLog.planBActive
    ? 'planB'
    : scheduleToday.workoutId;
  const effectivePlan = effectiveWorkoutId ? WORKOUT_PLANS[effectiveWorkoutId] : null;

  const todayWorkouts = state.workoutHistory.filter((w) => w.dateKey === todayKey);
  const latestTodayWorkout = todayWorkouts[0] ?? null;
  const doneToday = todayWorkouts.length > 0;
  const weekStreak = calculateWeekStreak(state.workoutHistory, state.sickMode);

  const completedWeekdays = useMemo(() => {
    const doneSet = new Set<number>();
    const monOffset = (today.getDay() + 6) % 7;
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - monOffset);
    const historyDates = new Set(state.workoutHistory.map((w) => w.dateKey));
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      if (historyDates.has(toDateKey(d))) {
        doneSet.add(d.getDay());
      }
    }
    return doneSet;
  }, [state.workoutHistory, today]);

  const activeSession = isActiveSessionFromToday(state.activeSession, todayKey)
    ? state.activeSession
    : null;
  let activeSetsDone = 0;
  let activeSetsTotal = 0;
  if (activeSession) {
    for (const sets of Object.values(activeSession.sets)) {
      activeSetsTotal += sets.length;
      activeSetsDone += sets.filter((s) => s.completed).length;
    }
  }

  const selectedMealPlan = MEAL_PLANS[todayLog.selectedMealPlanId] ?? MEAL_PLANS.mon;
  const nutritionTotals = calculateDailyNutritionTotals(
    todayLog.selectedMealPlanId,
    todayLog.mealsDone,
    todayLog.freeFoodEntries,
  );
  const mealsDoneCount = selectedMealPlan.meals.filter((m) => todayLog.mealsDone[m.id]).length;
  const kcalMid = Math.round((profile.kcalMin + profile.kcalMax) / 2);
  const mealProgress = Math.min(
    1,
    Math.max(
      selectedMealPlan.meals.length > 0 ? mealsDoneCount / selectedMealPlan.meals.length : 0,
      nutritionTotals.kcal / Math.max(1, kcalMid),
    ),
  );

  const isWorkoutDayToday = Boolean(!sickActive && (doneToday || effectivePlan));
  const autoWater = useMemo(
    () => getTodayAutoWaterNorm(state, isWorkoutDayToday),
    [state, isWorkoutDayToday],
  );
  const currentWeightKg = getLatestWeightKg(state.weightEntries, state.profile.startWeightKg);

  const waterTargetMl = Math.max(500, autoWater.effectiveMl);
  const waterProgress = Math.min(1, todayLog.waterMl / waterTargetMl);
  const waterRemainingMl = Math.max(0, waterTargetMl - todayLog.waterMl);
  const filledWaterSegments = Math.min(10, Math.round(waterProgress * 10));

  const enabledSupplements = useMemo(
    () => sortSupplementsChronologically(state.supplements.filter((s) => s.enabled)),
    [state.supplements],
  );
  const supplementGroups = useMemo(() => {
    const groups: { timing: SupplementItem['timing']; label: string; items: SupplementItem[] }[] =
      [];
    for (const slot of SUPPLEMENT_TIMING_ORDER) {
      const items = enabledSupplements.filter((s) => s.timing === slot);
      if (items.length > 0) {
        groups.push({ timing: slot, label: SUPPLEMENT_TIMING_LABELS[slot], items });
      }
    }
    return groups;
  }, [enabledSupplements]);
  const isSupplementDone = (item: SupplementItem) =>
    item.id === 'creatine'
      ? Boolean(todayLog.creatineDone || todayLog.supplementsDone?.creatine)
      : Boolean(todayLog.supplementsDone?.[item.id]);

  const supplementsDoneCount = enabledSupplements.filter(isSupplementDone).length;
  const supplementsProgress =
    enabledSupplements.length > 0 ? supplementsDoneCount / enabledSupplements.length : 1;

  const sleepLog = todayLog.sleep ?? null;
  const sleepNapsMin = getNapsMinutes(sleepLog);
  const sleepQuality = sleepLog ? getSleepQualityMeta(sleepLog.durationMinutes) : null;
  const openSleepModal = (nextMode: SleepModalMode) => {
    setSleepModalMode(nextMode);
    setSleepModalOpen(true);
  };
  const readiness = useMemo(() => computeDailyReadiness(state, todayKey), [state, todayKey]);
  const weeklyPrompt = useMemo(() => shouldPromptWeeklyReviewOnToday(state, today), [state, today]);

  const outerRingProgress = sickActive
    ? todayLog.sleepChecked
      ? 1
      : 0.35
    : doneToday
      ? 1
      : activeSetsTotal > 0
        ? activeSetsDone / activeSetsTotal
        : effectivePlan
          ? 0
          : 1;

  const innerRingProgress = Math.min(1, supplementsProgress * 0.5 + mealProgress * 0.5);

  const overallDayPct = Math.round(
    ((outerRingProgress + waterProgress + innerRingProgress) / 3) * 100,
  );

  const handleStartTodayWorkout = () => {
    if (!effectiveWorkoutId) {
      onGoToWorkout('planB');
      return;
    }
    if (!activeSession || activeSession.workoutId !== effectiveWorkoutId) {
      startWorkout(effectiveWorkoutId);
    }
    onGoToWorkout(effectiveWorkoutId);
  };

  const handleSupplementTap = (item: SupplementItem, e: React.MouseEvent<HTMLButtonElement>) => {
    const nextDone = toggleSupplementDone(item.id);
    if (nextDone) {
      setSuppAnimKey((prev) => ({ ...prev, [item.id]: (prev[item.id] ?? 0) + 1 }));
      emitParticlesFromEvent(e, 'creatine');
    }
  };

  const handleAddWaterAmount = (ml: number, e: React.MouseEvent<HTMLButtonElement>) => {
    const prevMl = todayLog.waterMl;
    const nextMl = Math.max(0, Math.min(4500, prevMl + ml));
    addWater(ml);
    if (ml > 0) {
      setWaterBounceKey((k) => k + 1);
      if (prevMl < waterTargetMl && nextMl >= waterTargetMl) {
        emitParticlesFromEvent(e, 'waterGoal');
        emitCelebrationBurst('waterGoal');
      } else {
        emitParticlesFromEvent(e, 'water');
      }
    }
  };

  return (
    <div className="pb-4">
      {/* ==================== 1. ЧИСТЫЙ СТУДИЙНЫЙ HERO ==================== */}
      <section className="pb-5">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-[13px] font-medium text-ink-muted">
            {formatRussianDateLong(today)}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setReadinessMounted(true);
                setReadinessOpen(true);
              }}
              aria-label={`Готовность дня: ${readiness.score} — ${readiness.statusLabel}`}
              className={`pressable inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                readiness.tier === 'peak'
                  ? 'bg-sage-soft text-sage-bright'
                  : readiness.tier === 'steady'
                    ? 'bg-surface text-accent-bright'
                    : readiness.tier === 'gentle'
                      ? 'bg-pause-soft text-pause-bright'
                      : 'bg-water-soft text-water-bright'
              }`}
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
              <span className="metric-inline">{readiness.score}</span>
              <span className="hidden min-[380px]:inline">{readiness.shortLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => onGoToTab('progress')}
              className={`pressable inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                sickActive
                  ? 'bg-pause-soft text-pause-bright'
                  : 'bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              {sickActive ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <Flame className="h-3.5 w-3.5 text-accent-bright" />
              )}
              <span className="metric-inline text-ink">{weekStreak}</span>
              <span>{sickActive ? 'пауза' : 'нед.'}</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            {sickActive ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-pause-bright">
                  <HeartPulse className="h-3.5 w-3.5" />
                  Серия на паузе
                </span>
                <h1 className="font-display mt-1.5 text-[clamp(1.28rem,5.2vw,1.68rem)] leading-[1.08] font-bold tracking-[-0.03em] whitespace-nowrap text-ink">
                  Режим паузы
                </h1>
              </>
            ) : doneToday && latestTodayWorkout ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sage-bright">
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                  Выполнено
                </span>
                <h1 className="font-display mt-1.5 text-[clamp(1.28rem,5.2vw,1.68rem)] leading-[1.08] font-bold tracking-[-0.03em] whitespace-nowrap text-ink">
                  {WORKOUT_PLANS[latestTodayWorkout.workoutId]?.title ?? 'Тренировка'}
                </h1>
                <p className="mt-1.5 metric-inline text-xs font-medium text-ink-muted">
                  {latestTodayWorkout.totalSetsDone} подх.
                  {latestTodayWorkout.durationMinutes
                    ? ` · ${latestTodayWorkout.durationMinutes} мин`
                    : ''}
                  {latestTodayWorkout.isPlanB ? ' · План Б' : ''}
                  {latestTodayWorkout.isRampUp ? ' · Плавный возврат' : ''}
                </p>
              </>
            ) : effectivePlan ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-bright">
                  {todayLog.planBActive
                    ? 'План Б · 15 мин'
                    : rampUpRemaining > 0
                      ? `Возврат · ост. ${rampUpRemaining}`
                      : effectivePlan.durationLabel}
                </span>
                <h1 className="font-display mt-1.5 text-[clamp(1.28rem,5.2vw,1.68rem)] leading-[1.08] font-bold tracking-[-0.03em] whitespace-nowrap text-ink">
                  {effectivePlan.title}
                </h1>
                <p className="mt-1.5 text-[13px] text-ink-muted">{effectivePlan.subtitle}</p>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sage-bright">
                  <Leaf className="h-3.5 w-3.5" />
                  Восстановление
                </span>
                <h1 className="font-display mt-1.5 text-[clamp(1.28rem,5.2vw,1.68rem)] leading-[1.08] font-bold tracking-[-0.03em] whitespace-nowrap text-ink">
                  {scheduleToday.label}
                </h1>
              </>
            )}
          </div>

          <ActivityRings
            size={108}
            strokeWidth={6}
            gap={3.5}
            ariaLabel={`Прогресс дня: ${overallDayPct}%`}
            rings={[
              {
                id: 'workout',
                progress: outerRingProgress,
                color: sickActive ? 'var(--pause)' : doneToday ? 'var(--sage)' : 'var(--accent)',
              },
              {
                id: 'water',
                progress: waterProgress,
                color: 'var(--water)',
              },
              {
                id: 'fuel',
                progress: innerRingProgress,
                color: 'var(--creatine)',
              },
            ]}
            center={
              <span className="metric-display text-[15px] leading-none font-bold text-ink">
                {overallDayPct}%
              </span>
            }
          />
        </div>

        {/* Легенда всех 3 колец */}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] font-medium text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                sickActive ? 'bg-pause' : doneToday ? 'bg-sage' : 'bg-accent'
              }`}
            />
            {activeSession ? `${activeSetsDone}/${activeSetsTotal} подх.` : 'Тренировка'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-water" />
            <span className="metric-inline">Вода {Math.round(waterProgress * 100)}%</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-creatine" />
            <span className="metric-inline">Режим {Math.round(innerRingProgress * 100)}%</span>
          </span>
        </div>

        {/* Главный тактильный блок действий: матовая акцентная кнопка + фото еды */}
        <div className="mt-5 flex items-stretch gap-2.5">
          {sickActive ? (
            <button
              type="button"
              onClick={() => setSickSheetOpen(true)}
              className="btn-primary flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-[14.5px] font-semibold"
            >
              <HeartPulse className="h-4 w-4" />
              Выйти из паузы
            </button>
          ) : doneToday && latestTodayWorkout ? (
            <>
              <button
                type="button"
                onClick={() => onGoToTab('progress')}
                className="btn-primary flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-semibold"
              >
                Дневник
                <ArrowUpRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleStartTodayWorkout}
                className="btn-secondary flex min-h-13 shrink-0 items-center justify-center rounded-2xl px-4 text-xs font-semibold"
              >
                Ещё
              </button>
            </>
          ) : effectivePlan ? (
            <button
              type="button"
              onClick={handleStartTodayWorkout}
              className="btn-primary flex min-h-13 flex-1 items-center justify-center gap-2.5 rounded-2xl px-5 text-[15px] font-semibold"
            >
              <Play className="h-4 w-4 fill-current" />
              {activeSession?.workoutId === effectiveWorkoutId
                ? `Продолжить · ${activeSetsDone}/${activeSetsTotal}`
                : rampUpRemaining > 0
                  ? 'Начать возврат'
                  : todayLog.planBActive
                    ? 'Начать План Б'
                    : 'Начать тренировку'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                startWorkout('planB');
                onGoToWorkout('planB');
              }}
              className="btn-secondary flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-[14px] font-semibold"
            >
              <Zap className="h-4 w-4 text-accent-bright" />
              План Б · 15 мин
            </button>
          )}

          {/* Быстрая кнопка камеры — распознать еду по фото в 1 тап */}
          <button
            type="button"
            onClick={() => onOpenPhotoScanner()}
            className="btn-secondary flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl text-ink"
            aria-label="Сфоткать еду для подсчёта КБЖУ"
            title="Сфоткать еду"
          >
            <Camera className="h-5 w-5" />
          </button>
        </div>

        {/* Бесшовные переключатели дня */}
        {!sickActive && (
          <div className="mt-4 divide-y divide-line border-t border-line pt-1">
            {scheduleToday.workoutId && !doneToday && (
              <div className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Zap className="h-4 w-4 shrink-0 text-accent-bright" />
                  <p className="text-[13px] font-bold text-ink">План Б · 15 мин</p>
                </div>
                <ToggleSwitch
                  checked={todayLog.planBActive}
                  onChange={togglePlanB}
                  label="Переключить на План Б"
                />
              </div>
            )}

            {rampUpRemaining > 0 && (
              <div className="flex items-center justify-between gap-3 py-2.5">
                <p className="text-[13px] font-bold text-pause-bright">
                  Возврат · ост. {rampUpRemaining}
                </p>
                <button
                  type="button"
                  onClick={() => setRampUpRemaining(0)}
                  className="btn-subtle shrink-0 rounded-full bg-surface px-3 py-1 text-[11px] font-bold text-ink-muted hover:text-ink"
                >
                  Снять
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <HeartPulse className="h-4 w-4 shrink-0 text-pause-bright" />
                <p className="text-[13px] font-semibold text-ink-muted">Пауза</p>
              </div>
              <button
                type="button"
                onClick={() => setSickSheetOpen(true)}
                className="btn-subtle shrink-0 rounded-full bg-surface px-3.5 py-1.5 text-[11px] font-bold text-ink"
              >
                Заморозить
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Баннер «Итог недели готов» (воскресенье вечер / понедельник, пока не просмотрен) */}
      {weeklyPrompt.shouldShow && (
        <section className="animate-reveal mt-3 flex items-center justify-between gap-2.5 rounded-[22px] bg-accent-soft px-3.5 py-3">
          <button
            type="button"
            onClick={() => {
              setWeeklyReviewMounted(true);
              setWeeklyReviewOpen(true);
            }}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-on">
              <BarChart3 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink">Итог недели готов</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => markWeeklyReviewViewed(weeklyPrompt.weekKey)}
            aria-label="Скрыть итог недели"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-ink-subtle hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {/* ==================== 2. НЕДЕЛЬНАЯ ПОЛОСА-ТРЕК ==================== */}
      <section aria-label="Ритм недели" className="mt-2 grid grid-cols-7 gap-1.5">
        {WEEKLY_SCHEDULE.map((item) => {
          const isToday = item.weekdayIndex === weekdayIndex;
          const isDone = completedWeekdays.has(item.weekdayIndex);
          const hasWorkout = item.workoutId !== null;
          return (
            <button
              key={item.weekdayIndex}
              type="button"
              onClick={() => {
                if (item.workoutId) {
                  onGoToWorkout(item.workoutId);
                } else {
                  onGoToRestDay(item.weekdayIndex);
                }
              }}
              className={`pressable flex min-w-0 flex-col items-center justify-center rounded-2xl py-2.5 ${
                isToday
                  ? 'btn-primary border-transparent bg-accent text-accent-on'
                  : isDone
                    ? 'bg-sage-soft text-sage'
                    : 'bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              <span className="text-[11px] font-semibold">{item.shortDay}</span>
              <span className="mt-1.5 flex h-2 w-2 items-center justify-center">
                {isDone && !isToday ? (
                  <Check className="h-2.5 w-2.5 stroke-[3.5] text-sage" />
                ) : (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isToday
                        ? 'bg-accent-on'
                        : hasWorkout
                          ? item.workoutId === 'bonus'
                            ? 'bg-water'
                            : 'bg-accent'
                          : 'bg-ink-subtle/35'
                    }`}
                  />
                )}
              </span>
            </button>
          );
        })}
      </section>

      {/* ==================== 3. ПРИВЫЧКИ ДНЯ: ВОДА + ДОБАВКИ + СОН (v4.2) ==================== */}
      <section className="mt-5 space-y-3">
        {/* Чистый матовый блок Воды: без волн и градиентов, с 10-сегментной шкалой */}
        <div className="surface-card card-contain rounded-[22px] p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  key={`drop-${waterBounceKey}`}
                  className={`inline-flex ${waterBounceKey > 0 ? 'animate-droplet-bounce' : ''}`}
                >
                  <Droplets className="h-4 w-4 text-water" />
                </span>
                <span className="text-[13px] font-semibold text-ink">Вода</span>
                <span className="text-ink-subtle">·</span>
                <span
                  className={`metric-inline text-xs font-medium ${
                    waterRemainingMl === 0 ? 'text-sage' : 'text-ink-muted'
                  }`}
                >
                  {waterRemainingMl === 0
                    ? 'цель закрыта'
                    : `ост. ${(waterRemainingMl / 1000).toFixed(2).replace('.', ',')} л`}
                </span>
              </div>

              <div className="mt-2 flex items-baseline gap-1.5">
                <RollingNumber
                  value={todayLog.waterMl / 1000}
                  decimals={2}
                  className="metric-display text-[34px] leading-none font-bold text-ink"
                />
                <button
                  type="button"
                  onClick={() => setWaterInfoOpen((v) => !v)}
                  aria-expanded={waterInfoOpen}
                  title="Как рассчитана норма воды"
                  className="metric-inline inline-flex items-center gap-1 rounded-full py-0.5 text-[13px] font-medium text-ink-muted hover:text-ink"
                >
                  <span>/ {autoWater.effectiveLiters.toFixed(1).replace('.', ',')} л</span>
                  <Info className="h-3 w-3 text-ink-subtle" />
                </button>
              </div>
              {waterInfoOpen && (
                <p className="animate-reveal mt-1 text-[11px] text-ink-subtle">
                  {autoWater.reasonShort}
                </p>
              )}
            </div>

            {todayLog.waterMl > 0 && (
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => handleAddWaterAmount(-250, e)}
                  className="btn-secondary inline-flex h-8 items-center gap-0.5 rounded-full px-2.5 metric-inline text-[11px] font-semibold text-ink-muted hover:text-ink"
                  aria-label="Убрать 250 мл воды"
                >
                  <Minus className="h-3 w-3" />
                  250
                </button>
                <button
                  type="button"
                  onClick={resetWater}
                  className="btn-secondary flex h-8 w-8 items-center justify-center rounded-full text-ink-subtle hover:text-ink"
                  aria-label="Сбросить воду"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* 10-сегментная плоская шкала заполнения */}
          <div className="mt-3.5 grid grid-cols-10 gap-1" aria-hidden="true">
            {WATER_SEGMENTS.map((seg) => {
              const filled = seg <= filledWaterSegments;
              return (
                <span
                  key={seg}
                  className={`h-1.5 rounded-full transition-colors duration-150 ${
                    filled ? 'bg-water' : 'bg-surface-raised'
                  }`}
                />
              );
            })}
          </div>

          {/* 3 матовые кнопки объёма: +150 / +250 / +500 мл */}
          <div className="mt-3.5 grid grid-cols-3 gap-2">
            {WATER_QUICK_AMOUNTS.map((opt) => {
              const isPrimary = 'primary' in opt && opt.primary;
              return (
                <button
                  key={opt.ml}
                  type="button"
                  onClick={(e) => handleAddWaterAmount(opt.ml, e)}
                  className={`flex min-h-10 items-center justify-center rounded-xl px-2 py-2 tabular-nums ${
                    isPrimary
                      ? 'btn-primary border-transparent bg-water text-water-on'
                      : 'btn-secondary'
                  }`}
                >
                  <span className="metric-inline text-xs leading-tight font-semibold">
                    +{opt.ml} мл
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Блок Добавок + Сна: ультракомпактная пара при 1 добавке или раскрытый чек-лист при 2+ */}
        {enabledSupplements.length <= 1 ? (
          <div className={`grid gap-3 ${state.tips.showSleepHint ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {enabledSupplements.length === 1 ? (
              (() => {
                const single = enabledSupplements[0];
                const done = isSupplementDone(single);
                const cMeta = getSupplementColorMeta(single.color);
                const animTick = suppAnimKey[single.id] ?? 0;
                return (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => handleSupplementTap(single, e)}
                      className={`card-contain relative flex min-h-[112px] w-full flex-col justify-between overflow-hidden rounded-[24px] p-4 text-left ${
                        done
                          ? `btn-primary border-transparent ${cMeta.activeClass}`
                          : 'btn-subtle bg-surface text-ink'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1 pr-7">
                        <span
                          key={`supp-icon-${single.id}-${animTick}-${done ? '1' : '0'}`}
                          className={`relative flex h-9 w-9 items-center justify-center rounded-2xl ${
                            done
                              ? 'animate-pill-celebrate bg-black/15 text-current'
                              : cMeta.softClass
                          }`}
                        >
                          <Pill className="h-4.5 w-4.5" />
                          {done && (
                            <span className="animate-check-pop absolute -right-1 -bottom-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-canvas text-creatine">
                              <svg
                                viewBox="0 0 16 16"
                                className="h-2.5 w-2.5"
                                fill="none"
                                aria-hidden="true"
                              >
                                <path
                                  d="M3.2 8.4 L6.5 11.6 L12.8 4.8"
                                  stroke="currentColor"
                                  strokeWidth="2.8"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  className="check-draw-path animate-check-draw"
                                />
                              </svg>
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="mt-2.5">
                        <div className="flex items-baseline justify-between gap-1">
                          <p className="truncate text-[15px] leading-tight font-semibold">
                            {single.name}
                          </p>
                          <span
                            className={`shrink-0 metric-inline text-[11px] font-bold ${
                              done ? 'opacity-90' : 'text-ink-subtle'
                            }`}
                          >
                            {single.id === 'creatine' ? `${profile.creatineGrams} г` : single.dose}
                          </span>
                        </div>
                        <p
                          className={`mt-0.5 truncate text-[10.5px] font-semibold ${
                            done ? 'opacity-90' : 'text-ink-muted'
                          }`}
                        >
                          {done ? 'Принят' : getSupplementTimingDetail(single)}
                        </p>
                      </div>
                    </button>

                    {/* Мини-кнопки «Как пить» и «+» для добавок */}
                    <div className="absolute top-3 right-3 z-10 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setProtocolMounted(true);
                          setProtocolItem(single);
                        }}
                        aria-label={`Как правильно пить ${single.name}`}
                        title="Как правильно пить"
                        className={`flex h-7 w-7 items-center justify-center rounded-full transition-transform duration-100 active:scale-90 ${
                          done
                            ? 'bg-black/15 text-current'
                            : 'bg-surface-raised text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSupplementsModalOpen(true)}
                        aria-label="Настроить добавки"
                        title="Все добавки"
                        className={`flex h-7 w-7 items-center justify-center rounded-full transition-transform duration-100 active:scale-90 ${
                          done
                            ? 'bg-black/15 text-current'
                            : 'bg-surface-raised text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : (
              <button
                type="button"
                onClick={() => setSupplementsModalOpen(true)}
                className="btn-subtle card-contain flex min-h-[112px] flex-col justify-between rounded-[24px] bg-surface p-4 text-left"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-creatine-soft text-creatine-bright">
                  <Plus className="h-4.5 w-4.5" />
                </span>
                <div className="mt-2.5">
                  <p className="text-[15px] leading-tight font-semibold text-ink">Добавки</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-ink-muted">Настроить</p>
                </div>
              </button>
            )}

            {state.tips.showSleepHint && (
              <div
                className={`card-contain flex min-h-[112px] flex-col justify-between rounded-[24px] p-4 ${
                  sleepLog ? 'bg-sleep-soft' : 'bg-surface'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => openSleepModal('main')}
                    aria-label="Открыть настройки сна"
                    className={`pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${
                      sleepLog
                        ? 'animate-check-pop bg-sleep text-sleep-on'
                        : 'bg-sleep-soft text-sleep-bright'
                    }`}
                  >
                    {sleepLog ? (
                      <BedDouble className="h-4.5 w-4.5" />
                    ) : (
                      <Moon className="h-4.5 w-4.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openSleepModal('nap')}
                    className="pressable inline-flex h-7 shrink-0 items-center gap-0.5 rounded-full bg-surface-raised px-2 text-[10.5px] font-semibold text-sleep-bright"
                    aria-label="Добавить дневной сон или досып"
                  >
                    <Plus className="h-3 w-3 stroke-[2.5]" />
                    Доспал
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => openSleepModal('main')}
                  className="mt-2.5 w-full text-left"
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <p className="font-display truncate text-[15.5px] leading-tight font-bold text-ink tabular-nums">
                      {sleepLog ? formatSleepDuration(sleepLog.durationMinutes, true) : 'Сон'}
                    </p>
                    {sleepQuality && (
                      <span
                        className={`shrink-0 text-[10px] font-semibold ${sleepQuality.textClass}`}
                      >
                        {sleepQuality.label}
                      </span>
                    )}
                  </div>
                  <p
                    className={`mt-0.5 truncate metric-inline text-[11px] font-medium ${
                      sleepLog ? 'text-sleep-bright' : 'text-ink-muted'
                    }`}
                  >
                    {sleepLog
                      ? sleepNapsMin > 0
                        ? formatSleepFormula(sleepLog)
                        : formatSleepIntervalLabel(sleepLog)
                      : 'Записать'}
                  </p>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Расширенный блок «Добавки» (когда включено 2+ добавок) */}
            <div className="card-contain space-y-3 rounded-[26px] bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-creatine-soft text-creatine-bright">
                    <Pill className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm leading-tight font-semibold text-ink">Добавки</p>
                    <p className="metric-inline text-[11px] font-bold text-ink-muted">
                      {supplementsDoneCount} из {enabledSupplements.length} сегодня
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSupplementsModalOpen(true)}
                  className="btn-subtle inline-flex min-h-8 items-center gap-1 rounded-full bg-surface-raised px-3 text-[11px] font-bold text-ink-muted hover:text-ink"
                  aria-label="Настроить добавки"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  Список
                </button>
              </div>

              <div className="h-1.5 overflow-hidden rounded-full bg-surface-raised">
                <div
                  className={`bar-scale-smooth h-full w-full rounded-full ${
                    supplementsDoneCount === enabledSupplements.length ? 'bg-sage' : 'bg-creatine'
                  }`}
                  style={{ transform: `scaleX(${supplementsProgress})` }}
                />
              </div>

              <div className="space-y-3">
                {supplementGroups.map((group) => (
                  <div key={group.timing} className="space-y-1.5">
                    {supplementGroups.length > 1 && (
                      <p className="inline-flex items-center gap-1 px-0.5 text-[10.5px] font-bold text-ink-subtle">
                        <Clock className="h-3 w-3 text-accent-bright" />
                        {group.label}
                      </p>
                    )}
                    <div className="space-y-1.5">
                      {group.items.map((item) => {
                        const done = isSupplementDone(item);
                        const cMeta = getSupplementColorMeta(item.color);
                        const animTick = suppAnimKey[item.id] ?? 0;
                        const doseLabel =
                          item.id === 'creatine' ? `${profile.creatineGrams} г` : item.dose;
                        const timingDetail = getSupplementTimingDetail(item);
                        return (
                          <div key={item.id} className="relative">
                            <button
                              type="button"
                              onClick={(e) => handleSupplementTap(item, e)}
                              className={`flex min-h-14 w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left ${
                                done
                                  ? `btn-primary border-transparent ${cMeta.activeClass}`
                                  : 'btn-subtle bg-surface-raised text-ink'
                              }`}
                            >
                              <div className="min-w-0 flex-1 pr-8">
                                <div className="flex items-baseline gap-1.5">
                                  <p className="truncate text-xs font-semibold">{item.name}</p>
                                  <span
                                    className={`shrink-0 metric-inline text-[10.5px] font-bold ${
                                      done ? 'opacity-90' : 'text-ink-muted'
                                    }`}
                                  >
                                    {doseLabel}
                                  </span>
                                </div>
                                <p
                                  className={`mt-0.5 truncate text-[10.5px] font-semibold ${
                                    done ? 'opacity-90' : 'text-ink-subtle'
                                  }`}
                                >
                                  {done ? `Принят ✓ · ${timingDetail}` : timingDetail}
                                </p>
                              </div>
                              <span
                                key={`chip-chk-${item.id}-${animTick}`}
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                                  done
                                    ? 'animate-check-pop bg-black/15 text-current'
                                    : `${cMeta.softClass}`
                                }`}
                              >
                                {done ? (
                                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                                ) : (
                                  <Pill className="h-3.5 w-3.5" />
                                )}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setProtocolMounted(true);
                                setProtocolItem(item);
                              }}
                              aria-label={`Как правильно принимать ${item.name}`}
                              title="Как правильно принимать"
                              className={`absolute top-1/2 right-12 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full ${
                                done
                                  ? 'bg-black/15 text-current'
                                  : 'bg-surface text-ink-subtle hover:text-ink'
                              }`}
                            >
                              <Info className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Широкая карточка Сна (когда добавок 2+) */}
            {state.tips.showSleepHint && (
              <div
                className={`card-contain flex w-full items-center justify-between gap-2.5 rounded-[24px] p-4 ${
                  sleepLog ? 'bg-sleep-soft' : 'bg-surface'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openSleepModal('main')}
                  className="pressable flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                      sleepLog
                        ? 'animate-check-pop bg-sleep text-sleep-on'
                        : 'bg-sleep-soft text-sleep-bright'
                    }`}
                  >
                    {sleepLog ? <BedDouble className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold text-ink">
                      {sleepLog
                        ? `Сон · ${formatSleepDuration(sleepLog.durationMinutes, true)}`
                        : 'Сон'}
                    </p>
                    <p
                      className={`mt-0.5 truncate metric-inline text-xs font-medium ${
                        sleepLog ? 'text-sleep-bright' : 'text-ink-muted'
                      }`}
                    >
                      {sleepLog
                        ? sleepNapsMin > 0
                          ? formatSleepFormula(sleepLog)
                          : formatSleepIntervalLabel(sleepLog)
                        : 'Записать время'}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => openSleepModal('nap')}
                  className="pressable inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-surface-raised px-3 text-xs font-semibold text-sleep-bright"
                >
                  <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                  Поспал ещё
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ==================== 4. ПОЛОСА ПИТАНИЯ ==================== */}
      {belowFoldReady && (
        <section className="mt-6 border-t border-line pt-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-[19px] leading-tight font-bold tracking-[-0.025em] whitespace-nowrap text-ink">
                Питание
              </h2>
              <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 metric-inline text-[12px] text-ink-muted">
                <span className="whitespace-nowrap">
                  <RollingNumber value={nutritionTotals.kcal} className="font-semibold text-ink" />{' '}
                  / {profile.kcalMin}–{profile.kcalMax} ккал
                </span>
                <span className="text-ink-subtle">·</span>
                <span className="whitespace-nowrap">
                  Б <strong className="text-accent-bright">{nutritionTotals.protein}</strong>/
                  {profile.proteinMax} г
                </span>
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenPhotoScanner()}
                className="btn-subtle flex h-9 w-9 items-center justify-center rounded-full bg-surface text-accent-bright"
                aria-label="Сфоткать еду"
              >
                <Camera className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenFreeFood}
                className="btn-primary inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                Еда
              </button>
              <button
                type="button"
                onClick={() => onGoToTab('nutrition')}
                className="btn-subtle flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink-muted hover:text-ink"
                aria-label="Открыть Питание"
              >
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            className="mt-3.5 grid grid-cols-5 gap-1.5"
            role="img"
            aria-label={`Приёмы пищи: ${mealsDoneCount} из ${selectedMealPlan.meals.length}`}
          >
            {selectedMealPlan.meals.map((meal) => {
              const isDone = Boolean(todayLog.mealsDone[meal.id]);
              return (
                <div key={meal.id} className="space-y-1">
                  <div
                    className={`h-2.5 rounded-full transition-transform duration-150 ${
                      isDone ? 'bg-accent' : 'bg-surface-raised'
                    }`}
                  />
                  <p className="truncate metric-inline text-[10px] text-ink-subtle">{meal.time}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-3.5 grid grid-cols-7 gap-1.5">
            {MEAL_PLAN_ORDER.map((id) => {
              const p = MEAL_PLANS[id];
              const active = todayLog.selectedMealPlanId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMealPlan(id)}
                  aria-label={p.name}
                  className={`pressable flex min-h-9 items-center justify-center rounded-2xl text-xs font-semibold ${
                    active
                      ? 'btn-primary border-transparent bg-accent text-accent-on'
                      : 'btn-subtle bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  {p.shortName}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Плавная шторка паузы / заморозки серии */}
      {belowFoldReady && (
        <>
          <SickModeSheet
            open={sickSheetOpen}
            isActive={sickActive}
            onClose={() => setSickSheetOpen(false)}
            onConfirmFreeze={() => toggleSickMode(false)}
            onResumeWithRampUp={() => toggleSickMode(true)}
            onResumeNormal={() => toggleSickMode(false)}
          />

          {/* Шторка трекера сна (барабан-пикер + «Поспал ещё») */}
          <SleepTrackerModal
            open={sleepModalOpen}
            initialMode={sleepModalMode}
            currentSleep={sleepLog}
            onSave={setTodaySleep}
            onAddNap={addTodaySleepNap}
            onUpdateNap={updateTodaySleepNap}
            onRemoveNap={removeTodaySleepNap}
            onClear={clearTodaySleep}
            onClose={() => setSleepModalOpen(false)}
          />

          {/* Шторка каталога и добавления своих добавок */}
          <SupplementsCatalogModal
            open={supplementsModalOpen}
            onClose={() => setSupplementsModalOpen(false)}
          />
        </>
      )}

      {/* Шторка расшифровки индекса готовности дня (ленивый mount) */}
      {readinessMounted && (
        <ReadinessSheet
          open={readinessOpen}
          report={readiness}
          onClose={() => setReadinessOpen(false)}
        />
      )}

      {/* Шторка «Как правильно пить» для активных добавок */}
      {protocolMounted && (
        <SupplementProtocolSheet
          item={protocolItem}
          weightKg={currentWeightKg}
          age={profile.age}
          onClose={() => setProtocolItem(null)}
        />
      )}

      {/* Шторка подробного «Итога недели» (ленивый mount) */}
      {weeklyReviewMounted && (
        <WeeklyReviewSheet
          open={weeklyReviewOpen}
          initialWeekOffset={weeklyPrompt.weekOffset}
          onClose={() => setWeeklyReviewOpen(false)}
        />
      )}
    </div>
  );
}
