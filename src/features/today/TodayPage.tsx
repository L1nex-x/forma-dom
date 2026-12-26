import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Camera,
  Check,
  Clock,
  Flame,
  HeartPulse,
  Info,
  Leaf,
  Minus,
  Moon,
  Pencil,
  Pill,
  Plus,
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
import { WaterDropIcon } from '../../design-system/WaterDropIcon';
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
  DEFAULT_SLEEP_TARGET_MINUTES,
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
import { WaterInputModal } from './WaterInputModal';

interface TodayPageProps {
  onGoToWorkout: (workoutId: WorkoutId) => void;
  onGoToRestDay: (weekdayIndex: number) => void;
  onGoToTab: (tab: TabId) => void;
  onOpenFreeFood: () => void;
  onOpenPhotoScanner: (file?: File) => void;
}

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
    setWater,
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
  const [waterModalOpen, setWaterModalOpen] = useState(false);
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
  const sleepTargetMinutes = sleepLog?.targetMinutes ?? DEFAULT_SLEEP_TARGET_MINUTES;
  const sleepProgress = sleepLog
    ? Math.min(1, sleepLog.durationMinutes / Math.max(1, sleepTargetMinutes))
    : 0;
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

  const handleSetExactWater = (totalMl: number, e: React.MouseEvent<HTMLButtonElement>) => {
    const prevMl = todayLog.waterMl;
    const nextMl = Math.max(0, Math.min(4500, Math.round(totalMl)));
    setWater(nextMl);
    if (nextMl > prevMl) {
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
    <div className="pb-6">
      {/* ==================== 1. ОТКРЫТЫЙ EDITORIAL HERO (КОНЦЕПТ B × ФОРМА) ==================== */}
      <section className="pb-5">
        <div className="flex items-center justify-between gap-2 pb-3.5">
          <p className="min-w-0 truncate text-[13px] font-medium text-ink-muted">
            {formatRussianDateLong(today)}
          </p>
          <div className="flex shrink-0 items-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                setReadinessMounted(true);
                setReadinessOpen(true);
              }}
              aria-label={`Готовность дня: ${readiness.score} — ${readiness.statusLabel}`}
              className="pressable inline-flex shrink-0 items-center gap-1.5 text-[12.5px] font-semibold text-ink"
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  readiness.tier === 'peak'
                    ? 'bg-sage'
                    : readiness.tier === 'steady'
                      ? 'bg-accent'
                      : readiness.tier === 'gentle'
                        ? 'bg-pause'
                        : 'bg-water'
                }`}
              />
              <span className="hidden text-ink-muted min-[370px]:inline">Готовность</span>
              <span className="metric-inline font-bold">{readiness.score}</span>
            </button>

            <button
              type="button"
              onClick={() => onGoToTab('progress')}
              className={`pressable inline-flex shrink-0 items-center gap-1 text-[12.5px] font-semibold ${
                sickActive ? 'text-pause-bright' : 'text-accent-bright'
              }`}
            >
              {sickActive ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <Flame className="h-3.5 w-3.5" />
              )}
              <span className="metric-inline font-bold">{weekStreak}</span>
              <span>{sickActive ? 'пауза' : 'нед.'}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          <div className="min-w-0 flex-1">
            {sickActive ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-pause-bright">
                  <HeartPulse className="h-3.5 w-3.5" />
                  Серия на паузе
                </span>
                <h1 className="font-display mt-1.5 text-[clamp(1.75rem,7.8vw,2.3rem)] leading-[0.96] font-bold tracking-[-0.015em] text-ink uppercase">
                  Режим паузы
                </h1>
              </>
            ) : doneToday && latestTodayWorkout ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sage-bright">
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                  Выполнено
                </span>
                <h1 className="font-display mt-1.5 text-[clamp(1.75rem,7.8vw,2.3rem)] leading-[0.96] font-bold tracking-[-0.015em] text-ink uppercase">
                  {WORKOUT_PLANS[latestTodayWorkout.workoutId]?.title ?? 'Тренировка'}
                </h1>
                <p className="mt-2 metric-inline text-[12.5px] font-medium text-ink-muted">
                  {latestTodayWorkout.totalSetsDone} подх.
                  {latestTodayWorkout.durationMinutes
                    ? ` · ${latestTodayWorkout.durationMinutes} мин`
                    : ''}
                  {latestTodayWorkout.isPlanB ? ' · План Б' : ''}
                  {latestTodayWorkout.isRampUp ? ' · Возврат' : ''}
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
                <h1 className="font-display mt-1.5 text-[clamp(1.75rem,7.8vw,2.3rem)] leading-[0.96] font-bold tracking-[-0.015em] text-ink uppercase">
                  {effectivePlan.title}
                </h1>
                <p className="mt-2 text-[13px] leading-snug text-ink-muted">
                  {effectivePlan.subtitle}
                </p>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sage-bright">
                  <Leaf className="h-3.5 w-3.5" />
                  Восстановление
                </span>
                <h1 className="font-display mt-1.5 text-[clamp(1.75rem,7.8vw,2.3rem)] leading-[0.96] font-bold tracking-[-0.015em] text-ink uppercase">
                  {scheduleToday.label}
                </h1>
              </>
            )}
          </div>

          <ActivityRings
            size={112}
            strokeWidth={5.5}
            gap={4}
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
              <span className="metric-display text-[20px] leading-none font-bold text-ink">
                {overallDayPct}
                <span className="text-[12px] font-medium text-ink-muted">%</span>
              </span>
            }
          />
        </div>

        {/* Легенда всех 3 колец */}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] font-medium text-ink-muted">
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

        {/* Полноширинная спортивная капсула CTA (Концепт B) + контурная кнопка камеры */}
        <div className="mt-5 flex items-stretch gap-2.5">
          {sickActive ? (
            <button
              type="button"
              onClick={() => setSickSheetOpen(true)}
              className="btn-primary flex min-h-14 flex-1 items-center justify-between rounded-full pr-2.5 pl-6 text-left"
            >
              <span className="font-display text-[18px] font-bold tracking-[0.02em] uppercase">
                Выйти из паузы
              </span>
              <span className="btn-arrow flex h-9 w-9 items-center justify-center rounded-full bg-black/15">
                <HeartPulse className="h-4.5 w-4.5" />
              </span>
            </button>
          ) : doneToday && latestTodayWorkout ? (
            <>
              <button
                type="button"
                onClick={() => onGoToTab('progress')}
                className="btn-primary flex min-h-14 flex-1 items-center justify-between rounded-full pr-2.5 pl-6 text-left"
              >
                <span className="font-display text-[18px] font-bold tracking-[0.02em] uppercase">
                  Открыть дневник
                </span>
                <span className="btn-arrow flex h-9 w-9 items-center justify-center rounded-full bg-black/15">
                  <ArrowUpRight className="h-4.5 w-4.5" />
                </span>
              </button>
              <button
                type="button"
                onClick={handleStartTodayWorkout}
                className="btn-outline flex min-h-14 shrink-0 items-center justify-center rounded-full px-4 font-display text-[15px] font-bold tracking-[0.02em] uppercase"
              >
                Ещё
              </button>
            </>
          ) : effectivePlan ? (
            <button
              type="button"
              onClick={handleStartTodayWorkout}
              className="btn-primary flex min-h-14 flex-1 items-center justify-between rounded-full pr-2.5 pl-6 text-left"
            >
              <span className="font-display truncate text-[18px] font-bold tracking-[0.02em] uppercase">
                {activeSession?.workoutId === effectiveWorkoutId
                  ? `Продолжить · ${activeSetsDone}/${activeSetsTotal}`
                  : rampUpRemaining > 0
                    ? 'Начать возврат'
                    : todayLog.planBActive
                      ? 'Начать План Б'
                      : 'Начать тренировку'}
              </span>
              <span className="btn-arrow flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/15">
                <ArrowRight className="h-[18px] w-[18px] stroke-[2.4]" />
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                startWorkout('planB');
                onGoToWorkout('planB');
              }}
              className="btn-outline flex min-h-14 flex-1 items-center justify-between rounded-full pr-3 pl-6 text-left"
            >
              <span className="font-display text-[17px] font-bold tracking-[0.02em] uppercase">
                План Б · 15 мин
              </span>
              <Zap className="h-4.5 w-4.5 text-accent-bright" />
            </button>
          )}

          {/* Быстрая контурная кнопка камеры — распознать еду по фото в 1 тап */}
          <button
            type="button"
            onClick={() => onOpenPhotoScanner()}
            className="btn-outline flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-ink"
            aria-label="Сфоткать еду для подсчёта КБЖУ"
            title="Сфоткать еду"
          >
            <Camera className="h-5 w-5" />
          </button>
        </div>

        {/* Открытые переключатели дня */}
        {!sickActive && (
          <div className="mt-4 divide-y divide-line border-t border-line pt-0.5">
            {scheduleToday.workoutId && !doneToday && (
              <div className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Zap className="h-4 w-4 shrink-0 text-accent-bright" />
                  <p className="text-[13.5px] font-semibold text-ink">План Б · 15 мин</p>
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
                <p className="text-[13.5px] font-semibold text-pause-bright">
                  Возврат · ост. {rampUpRemaining}
                </p>
                <button
                  type="button"
                  onClick={() => setRampUpRemaining(0)}
                  className="btn-editorial-link shrink-0 pb-0.5 text-xs font-semibold text-ink-muted"
                >
                  Снять
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <HeartPulse className="h-4 w-4 shrink-0 text-pause-bright" />
                <p className="text-[13.5px] font-medium text-ink-muted">Режим паузы</p>
              </div>
              <button
                type="button"
                onClick={() => setSickSheetOpen(true)}
                className="btn-outline shrink-0 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold text-ink"
              >
                Заморозить
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Баннер «Итог недели готов» */}
      {weeklyPrompt.shouldShow && (
        <section className="animate-reveal mb-4 flex items-center justify-between gap-2.5 rounded-2xl border border-accent/35 bg-accent-soft px-3.5 py-3">
          <button
            type="button"
            onClick={() => {
              setWeeklyReviewMounted(true);
              setWeeklyReviewOpen(true);
            }}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-on">
              <BarChart3 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-[15px] font-bold tracking-[0.015em] text-ink uppercase">
                Итог недели готов
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => markWeeklyReviewViewed(weeklyPrompt.weekKey)}
            aria-label="Скрыть итог недели"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </section>
      )}

      {/* ==================== 2. ОТКРЫТАЯ НЕДЕЛЬНАЯ ПОЛОСА-ТРЕК ==================== */}
      <section
        aria-label="Ритм недели"
        className="grid grid-cols-7 gap-1 border-y border-line py-3"
      >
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
              className={`pressable flex min-w-0 flex-col items-center justify-center rounded-full py-2 ${
                isToday
                  ? 'btn-primary bg-accent text-accent-on'
                  : isDone
                    ? 'border border-sage/45 bg-sage-soft/60 text-sage'
                    : 'text-ink-muted hover:text-ink'
              }`}
            >
              <span className="font-display text-[13px] leading-none font-semibold tracking-[0.02em] uppercase">
                {item.shortDay}
              </span>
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

      {/* ==================== 3. ОТКРЫТАЯ СЕКЦИЯ СНА (+ ДОСПАЛ) ==================== */}
      {state.tips.showSleepHint && (
        <section className="card-contain border-b border-line py-5">
          <div className="flex items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => openSleepModal('main')}
              className="pressable min-w-0 flex-1 text-left"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Moon className="h-3.5 w-3.5 text-sleep-bright" />
                  <span>Сон</span>
                </span>
                {sleepLog && (
                  <>
                    <span className="text-ink-subtle">·</span>
                    <span className="metric-inline">{formatSleepIntervalLabel(sleepLog)}</span>
                  </>
                )}
                {sleepQuality && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${sleepQuality.badgeClass}`}
                  >
                    {sleepQuality.label}
                  </span>
                )}
              </div>

              {sleepLog ? (
                <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <p className="metric-display text-[42px] leading-none font-bold text-ink">
                    {formatSleepDuration(sleepLog.durationMinutes, true)}
                  </p>
                  {sleepNapsMin > 0 && (
                    <span className="metric-inline rounded-full bg-sleep-soft px-2.5 py-0.5 text-[11.5px] font-semibold text-sleep-bright">
                      {formatSleepFormula(sleepLog)}
                    </span>
                  )}
                </div>
              ) : (
                <>
                  <p className="font-display mt-2 text-[24px] leading-none font-bold text-ink uppercase">
                    Записать сон
                  </p>
                  <p className="mt-1 text-[12px] text-ink-muted">Лёг / встал или дневной досып</p>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => openSleepModal('nap')}
              className="btn-outline mt-0.5 flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-ink"
              aria-label="Добавить дневной сон или досып"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5] text-sleep-bright" />
              Доспал
            </button>
          </div>

          <div
            className="mt-3.5 h-[3.5px] w-full overflow-hidden rounded-full bg-line"
            role="img"
            aria-label={`Сон: ${Math.round(sleepProgress * 100)}% от цели`}
          >
            <div
              className="bar-scale-smooth h-full w-full rounded-full bg-sleep"
              style={{ transform: `scaleX(${sleepProgress})` }}
            />
          </div>
        </section>
      )}

      {/* ==================== 4. ОТКРЫТАЯ СЕКЦИЯ ВОДЫ (КОНЦЕПТ B) ==================== */}
      <section className="card-contain border-b border-line py-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink-muted">
              <span
                key={`drop-${waterBounceKey}`}
                className={`inline-flex ${waterBounceKey > 0 ? 'animate-droplet-bounce' : ''}`}
              >
                <WaterDropIcon className="h-[18px] w-[18px] text-water" />
              </span>
              <span>Вода за день</span>
              <span className="text-ink-subtle">·</span>
              <span
                className={`metric-inline text-xs font-semibold ${
                  waterRemainingMl === 0 ? 'text-sage' : 'text-ink-muted'
                }`}
              >
                {waterRemainingMl === 0
                  ? 'цель закрыта'
                  : `ост. ${(waterRemainingMl / 1000).toFixed(2).replace('.', ',')} л`}
              </span>
            </div>

            <div className="mt-1.5 flex items-baseline gap-1.5">
              <button
                type="button"
                onClick={() => setWaterModalOpen(true)}
                aria-label="Ввести точный объём воды в миллилитрах"
                className="pressable inline-flex items-baseline"
              >
                <RollingNumber
                  value={todayLog.waterMl / 1000}
                  decimals={2}
                  className="metric-display text-[38px] leading-none font-bold text-ink"
                />
              </button>
              <button
                type="button"
                onClick={() => setWaterInfoOpen((v) => !v)}
                aria-expanded={waterInfoOpen}
                title="Как рассчитана норма воды"
                className="metric-inline inline-flex items-center gap-1 py-0.5 text-[14px] font-medium text-ink-muted hover:text-ink"
              >
                <span>/ {autoWater.effectiveLiters.toFixed(1).replace('.', ',')} л</span>
                <Info className="h-3.5 w-3.5 text-ink-subtle" />
              </button>
            </div>
            {waterInfoOpen && (
              <p className="animate-reveal mt-1 text-[11.5px] text-ink-subtle">
                {autoWater.reasonShort}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
            {todayLog.waterMl > 0 && (
              <button
                type="button"
                onClick={(e) => handleAddWaterAmount(-250, e)}
                className="btn-outline inline-flex h-8 items-center gap-0.5 rounded-full px-2.5 metric-inline text-[11.5px] font-semibold text-ink-muted hover:text-ink"
                aria-label="Убрать 250 мл воды"
              >
                <Minus className="h-3 w-3" />
                250
              </button>
            )}
            <button
              type="button"
              onClick={() => setWaterModalOpen(true)}
              className="btn-outline inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11.5px] font-semibold text-ink"
              aria-label="Добавить свой объём воды в миллилитрах"
            >
              <Pencil className="h-3 w-3 text-water" />
              Свой
            </button>
          </div>
        </div>

        {/* Тонкая сплошная editorial-полоса прогресса воды (120 Гц scaleX) */}
        <div
          className="mt-3.5 h-[3.5px] w-full overflow-hidden rounded-full bg-line"
          role="img"
          aria-label={`Вода: ${Math.round(waterProgress * 100)}%`}
        >
          <div
            className="bar-scale-smooth h-full w-full rounded-full bg-water"
            style={{ transform: `scaleX(${Math.min(1, waterProgress)})` }}
          />
        </div>

        {/* 3 капсульные кнопки объёма из Концепта B: +150 / +250 / +500 */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {WATER_QUICK_AMOUNTS.map((opt) => {
            const isPrimary = 'primary' in opt && opt.primary;
            return (
              <button
                key={opt.ml}
                type="button"
                onClick={(e) => handleAddWaterAmount(opt.ml, e)}
                className={`flex min-h-10 items-center justify-center rounded-full px-2 py-2 font-display text-[16px] font-semibold tracking-[0.015em] tabular-nums ${
                  isPrimary ? 'btn-primary bg-water text-water-on' : 'btn-outline'
                }`}
              >
                +{opt.ml}
              </button>
            );
          })}
        </div>
      </section>

      {/* ==================== 5. ДОБАВКИ ДНЯ (16 OKLCH-ЦВЕТОВ БЕЗ ВНЕШНЕЙ КОРОБКИ) ==================== */}
      <section className="card-contain border-b border-line py-5">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display text-[22px] leading-none font-bold text-ink uppercase">
              Добавки
            </h2>
            {enabledSupplements.length > 0 && (
              <span className="metric-inline text-xs font-semibold text-ink-muted">
                {supplementsDoneCount} из {enabledSupplements.length}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSupplementsModalOpen(true)}
            className="btn-outline inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold text-ink"
            aria-label="Настроить добавки"
          >
            <SlidersHorizontal className="h-3 w-3" />
            {enabledSupplements.length > 0 ? 'Список' : 'Настроить'}
          </button>
        </div>

        {enabledSupplements.length > 0 ? (
          <div className="mt-3.5 space-y-3">
            <div className="h-[2.5px] overflow-hidden rounded-full bg-line">
              <div
                className={`bar-scale-smooth h-full w-full rounded-full ${
                  supplementsDoneCount === enabledSupplements.length ? 'bg-sage' : 'bg-creatine'
                }`}
                style={{ transform: `scaleX(${supplementsProgress})` }}
              />
            </div>

            {supplementGroups.map((group) => (
              <div key={group.timing} className="space-y-2">
                {supplementGroups.length > 1 && (
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink-muted">
                    <Clock className="h-3 w-3 text-accent-bright" />
                    {group.label}
                  </p>
                )}
                <div className="space-y-2">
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
                          className={`flex min-h-[54px] w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left ${
                            done
                              ? `btn-primary ${cMeta.activeClass}`
                              : 'surface-card pressable text-ink'
                          }`}
                        >
                          <div className="min-w-0 flex-1 pr-9">
                            <div className="flex items-baseline gap-2">
                              <p className="truncate text-[13.5px] font-semibold">{item.name}</p>
                              <span
                                className={`shrink-0 metric-inline text-[11.5px] font-semibold ${
                                  done ? 'opacity-90' : 'text-ink-muted'
                                }`}
                              >
                                {doseLabel}
                              </span>
                            </div>
                            <p
                              className={`mt-0.5 truncate text-[11px] font-medium ${
                                done ? 'opacity-90' : 'text-ink-subtle'
                              }`}
                            >
                              {done ? `Принят · ${timingDetail}` : timingDetail}
                            </p>
                          </div>
                          <span
                            key={`chip-chk-${item.id}-${animTick}`}
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                              done ? 'animate-check-pop bg-black/15 text-current' : cMeta.softClass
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
                              : 'bg-surface-raised text-ink-muted hover:text-ink'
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
        ) : (
          <p className="mt-2.5 text-xs text-ink-muted">
            Креатин, витамин D3, магний и омега-3 — отмечай приём в 1 тап.
          </p>
        )}
      </section>

      {/* ==================== 6. ОТКРЫТАЯ ПОЛОСА ПИТАНИЯ ==================== */}
      {belowFoldReady && (
        <section className="pt-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-ink-muted">Питание сегодня</p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <RollingNumber
                  value={nutritionTotals.kcal}
                  className="metric-display text-[32px] leading-none font-bold text-ink"
                />
                <span className="metric-inline text-[13px] font-medium text-ink-muted">
                  / {profile.kcalMin}–{profile.kcalMax} ккал
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenPhotoScanner()}
                className="btn-outline flex h-9 w-9 items-center justify-center rounded-full text-accent-bright"
                aria-label="Сфоткать еду"
              >
                <Camera className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenFreeFood}
                className="btn-primary inline-flex min-h-9 items-center gap-1 rounded-full px-3.5 font-display text-[13.5px] font-bold tracking-[0.02em] uppercase"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                Еда
              </button>
              <button
                type="button"
                onClick={() => onGoToTab('nutrition')}
                className="btn-outline flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:text-ink"
                aria-label="Открыть Питание"
              >
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 3 открытых макро-индикатора Б / Ж / У из Концепта B */}
          <div className="mt-3.5 grid grid-cols-3 gap-4 text-[12px]">
            {[
              {
                short: 'Б',
                val: nutritionTotals.protein,
                target: profile.proteinMax,
                bar: 'bg-sage',
              },
              {
                short: 'Ж',
                val: nutritionTotals.fat,
                target: profile.fatMax,
                bar: 'bg-sleep',
              },
              {
                short: 'У',
                val: nutritionTotals.carbs,
                target: profile.carbsMax,
                bar: 'bg-water',
              },
            ].map((m) => (
              <div key={m.short}>
                <div className="metric-inline flex justify-between text-ink-muted">
                  <span>{m.short}</span>
                  <span className="font-semibold text-ink">{m.val} г</span>
                </div>
                <div className="mt-1.5 h-[2.5px] w-full overflow-hidden rounded-full bg-line">
                  <div
                    className={`bar-scale-smooth h-full w-full rounded-full ${m.bar}`}
                    style={{ transform: `scaleX(${Math.min(1, m.val / Math.max(1, m.target))})` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div
            className="mt-4 grid grid-cols-5 gap-1.5"
            role="img"
            aria-label={`Приёмы пищи: ${mealsDoneCount} из ${selectedMealPlan.meals.length}`}
          >
            {selectedMealPlan.meals.map((meal) => {
              const isDone = Boolean(todayLog.mealsDone[meal.id]);
              return (
                <div key={meal.id} className="space-y-1">
                  <div
                    className={`h-[3px] rounded-full transition-colors duration-150 ${
                      isDone ? 'bg-accent' : 'bg-line'
                    }`}
                  />
                  <p className="truncate metric-inline text-[10px] text-ink-subtle">{meal.time}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-3.5 grid grid-cols-7 gap-1">
            {MEAL_PLAN_ORDER.map((id) => {
              const p = MEAL_PLANS[id];
              const active = todayLog.selectedMealPlanId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMealPlan(id)}
                  aria-label={p.name}
                  className={`pressable flex min-h-9 items-center justify-center rounded-full font-display text-[12.5px] font-semibold tracking-[0.02em] uppercase ${
                    active ? 'btn-primary bg-accent text-accent-on' : 'btn-outline text-ink-muted'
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

          {/* Шторка точного ввода воды (мл) */}
          <WaterInputModal
            open={waterModalOpen}
            currentMl={todayLog.waterMl}
            targetMl={waterTargetMl}
            onAddDelta={handleAddWaterAmount}
            onSetTotal={handleSetExactWater}
            onReset={resetWater}
            onClose={() => setWaterModalOpen(false)}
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
