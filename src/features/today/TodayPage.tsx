import {
  ArrowUpRight,
  BedDouble,
  Check,
  CheckCircle2,
  Droplets,
  Flame,
  HeartPulse,
  Moon,
  Pill,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { calculateDailyNutritionTotals, MEAL_PLANS } from '../../data/nutrition';
import { getScheduleForWeekday, WEEKLY_SCHEDULE, WORKOUT_PLANS } from '../../data/workouts';
import { ProgressRing } from '../../design-system/ProgressRing';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import type { TabId, WorkoutId } from '../../types/app';
import { calculateWeekStreak, formatRussianDateLong } from '../../utils/dates';

interface TodayPageProps {
  onGoToWorkout: (workoutId: WorkoutId) => void;
  onGoToTab: (tab: TabId) => void;
}

const WATER_SEGMENTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function TodayPage({ onGoToWorkout, onGoToTab }: TodayPageProps) {
  const {
    state,
    todayKey,
    todayLog,
    toggleCreatine,
    addWater,
    resetWater,
    toggleSleep,
    togglePlanB,
    toggleSickMode,
    setRampUpRemaining,
    startWorkout,
  } = useApp();

  const today = new Date();
  const weekdayIndex = today.getDay();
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

  // Живой прогресс активной сессии для кольца в hero-блоке
  const activeSession = state.activeSession;
  let activeSetsDone = 0;
  let activeSetsTotal = 0;
  if (activeSession) {
    for (const sets of Object.values(activeSession.sets)) {
      activeSetsTotal += sets.length;
      activeSetsDone += sets.filter((s) => s.completed).length;
    }
  }
  const workoutRingProgress = doneToday
    ? 1
    : activeSetsTotal > 0
      ? activeSetsDone / activeSetsTotal
      : 0;

  const selectedMealPlan = MEAL_PLANS[todayLog.selectedMealPlanId] ?? MEAL_PLANS.classic;
  const nutritionTotals = calculateDailyNutritionTotals(
    todayLog.selectedMealPlanId,
    todayLog.mealsDone,
    todayLog.cafeteriaEntries,
  );
  const kcalTargetMid = Math.round((profile.kcalMin + profile.kcalMax) / 2);
  const kcalProgress = Math.min(1, nutritionTotals.kcal / Math.max(1, kcalTargetMid));

  const waterGoalMl = Math.round(profile.waterLiters * 1000);
  const waterProgress = Math.min(1, todayLog.waterMl / Math.max(250, waterGoalMl));
  const filledWaterSegments = Math.min(
    WATER_SEGMENTS.length,
    Math.round(waterProgress * WATER_SEGMENTS.length),
  );

  // Расчёт общего закрытия дневных привычек (тренировка/отдых + вода>=80% + креатин + питание>=3)
  const dayChecklistScore =
    (doneToday || !effectivePlan ? 1 : 0) +
    (todayLog.creatineDone ? 1 : 0) +
    (waterProgress >= 0.8 ? 1 : 0) +
    (nutritionTotals.mealsCount >= 3 || todayLog.cafeteriaEntries.length > 0 ? 1 : 0);

  const handleStartTodayWorkout = () => {
    const targetId: WorkoutId = effectiveWorkoutId ?? 'planB';
    startWorkout(targetId);
    onGoToWorkout(targetId);
  };

  return (
    <div className="app-stack pb-4">
      {/* Дата и живой статус серии */}
      <section className="flex items-end justify-between gap-2 pt-0.5">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-wider text-ink-subtle uppercase">
            {sickActive
              ? 'Бережное восстановление'
              : doneToday
                ? 'Отличный день'
                : effectivePlan
                  ? 'Сегодня в плане'
                  : 'День восстановления'}
          </p>
          <h1 className="mt-1 text-[23px] leading-tight font-extrabold tracking-tight text-ink">
            {formatRussianDateLong(today)}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onGoToTab('progress')}
          className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 transition-transform duration-100 active:scale-[0.95] ${
            sickActive ? 'bg-steel-soft text-steel' : 'bg-surface text-ink'
          }`}
        >
          {sickActive ? (
            <ShieldCheck className="h-4 w-4 shrink-0 text-steel" />
          ) : (
            <Flame className="h-4 w-4 shrink-0 text-accent-bright" />
          )}
          <span className="font-mono text-sm font-extrabold tabular-nums">{weekStreak}</span>
          <span className="text-[11px] font-semibold text-ink-muted">
            {sickActive ? 'пауза' : 'нед.'}
          </span>
        </button>
      </section>

      {/* ==================== HERO-БЛОК (4 живых состояния дня) ==================== */}
      {sickActive ? (
        /* СОСТОЯНИЕ 1: БОЛЕЮ / ПАУЗА */
        <section className="card-contain rounded-[26px] bg-steel-soft p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/80 px-3 py-1 text-[11px] font-bold text-steel">
                <HeartPulse className="h-3.5 w-3.5" />
                Режим паузы
              </span>
              <h2 className="mt-3 text-[20px] leading-snug font-extrabold tracking-tight text-ink">
                Дай телу восстановиться
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                Серия недель заморожена и не сгорит. Сейчас главное — тёплая вода, сон и спокойный
                режим.
              </p>
            </div>
            <ProgressRing
              progress={1}
              size={58}
              strokeWidth={5}
              color="var(--steel)"
              trackColor="var(--bg-surface)"
            >
              <ShieldCheck className="h-5 w-5 text-steel" />
            </ProgressRing>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => toggleSickMode(true)}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-steel px-4 py-3 text-sm font-bold text-steel-on transition-transform duration-100 active:scale-[0.98]"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              Выздоровел · вкатывание
            </button>
            <button
              type="button"
              onClick={() => toggleSickMode(false)}
              className="flex min-h-11 w-full items-center justify-center rounded-2xl bg-surface px-4 py-2 text-xs font-semibold text-ink-muted transition-transform duration-100 hover:text-ink active:scale-[0.98]"
            >
              Вернуться без вкатывания
            </button>
          </div>
        </section>
      ) : doneToday && latestTodayWorkout ? (
        /* СОСТОЯНИЕ 2: ТРЕНИРОВКА ВЫПОЛНЕНА */
        <section className="card-contain rounded-[26px] bg-sage-soft p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sage px-3 py-1 text-[11px] font-extrabold text-sage-on">
                <Check className="h-3.5 w-3.5 stroke-[3]" />
                Тренировка закрыта
              </span>
              <h2 className="mt-3 text-[20px] leading-snug font-extrabold tracking-tight text-ink">
                {WORKOUT_PLANS[latestTodayWorkout.workoutId]?.title ?? 'Тренировка'}
              </h2>
              <p className="mt-1 font-mono text-xs font-semibold text-ink-muted tabular-nums">
                {latestTodayWorkout.totalSetsDone} подх.
                {latestTodayWorkout.durationMinutes
                  ? ` · ${latestTodayWorkout.durationMinutes} мин`
                  : ''}
                {latestTodayWorkout.isPlanB ? ' · План Б' : ''}
                {latestTodayWorkout.isRampUp ? ' · Вкатывание' : ''}
              </p>
            </div>
            <ProgressRing
              progress={1}
              size={62}
              strokeWidth={5.5}
              color="var(--sage)"
              trackColor="var(--bg-surface)"
              ariaLabel="Тренировка выполнена на 100%"
            >
              <CheckCircle2 className="animate-check-pop h-6 w-6 text-sage" />
            </ProgressRing>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onGoToTab('progress')}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-surface px-4 text-xs font-bold text-ink transition-transform duration-100 active:scale-[0.98]"
            >
              Открыть сводку дня
              <ArrowUpRight className="h-3.5 w-3.5 text-sage" />
            </button>
            <button
              type="button"
              onClick={handleStartTodayWorkout}
              className="flex min-h-11 shrink-0 items-center justify-center rounded-2xl bg-surface/65 px-3.5 text-xs font-semibold text-ink-muted hover:text-ink active:scale-[0.97]"
            >
              Ещё подход
            </button>
          </div>
        </section>
      ) : effectivePlan ? (
        /* СОСТОЯНИЕ 3: ПРЕДСТОИТ / ИДЁТ ТРЕНИРОВКА */
        <section className="card-contain rounded-[26px] bg-surface p-5">
          {rampUpRemaining > 0 && (
            <div className="mb-3.5 flex items-center justify-between gap-2 rounded-2xl bg-steel-soft px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-bold text-steel">
                  Мягкое вкатывание · осталось {rampUpRemaining}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  50–60% подходов, работа с запасом
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRampUpRemaining(0)}
                className="shrink-0 rounded-xl bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink-muted hover:text-ink"
              >
                Откл.
              </button>
            </div>
          )}

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-extrabold text-accent-bright">
                  {todayLog.planBActive ? 'План Б' : scheduleToday.shortDay}
                </span>
                <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums">
                  {effectivePlan.durationLabel}
                </span>
              </div>
              <h2 className="mt-2.5 text-[21px] leading-snug font-extrabold tracking-tight text-ink">
                {effectivePlan.title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                {effectivePlan.subtitle}
              </p>
            </div>

            <ProgressRing
              progress={activeSession ? workoutRingProgress : dayChecklistScore / 4}
              size={64}
              strokeWidth={5.5}
              color={activeSession ? 'var(--sage)' : 'var(--accent)'}
              trackColor="var(--bg-surface-raised)"
              ariaLabel="Прогресс дня"
            >
              <div className="text-center leading-none">
                <span className="block font-mono text-sm font-extrabold text-ink tabular-nums">
                  {activeSession
                    ? `${activeSetsDone}/${activeSetsTotal}`
                    : `${dayChecklistScore}/4`}
                </span>
                <span className="mt-0.5 block text-[9px] font-semibold text-ink-subtle">
                  {activeSession ? 'подх.' : 'день'}
                </span>
              </div>
            </ProgressRing>
          </div>

          <button
            type="button"
            onClick={handleStartTodayWorkout}
            className="mt-4 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 py-3 text-sm font-extrabold text-accent-on transition-transform duration-100 active:scale-[0.98]"
          >
            <Play className="h-4 w-4 fill-current" />
            {activeSession
              ? 'Продолжить тренировку'
              : rampUpRemaining > 0 && !todayLog.planBActive
                ? 'Начать вкатывание (50–60%)'
                : 'Начать тренировку'}
          </button>

          {/* Компактные быстрые режимы без лишних коробок */}
          <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-line">
            <div className="flex min-w-0 items-center gap-2">
              <Zap className="h-4 w-4 shrink-0 text-accent-bright" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">План Б · 15 мин</p>
                <p className="text-[11px] text-ink-subtle">Если мало сил или времени</p>
              </div>
            </div>
            <ToggleSwitch
              checked={todayLog.planBActive}
              onChange={togglePlanB}
              label="Включить облегчённый План Б на 15 минут"
            />
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <HeartPulse className="h-4 w-4 shrink-0 text-steel" />
              <span className="text-xs font-semibold text-ink-muted">Приболел / нужна пауза?</span>
            </div>
            <button
              type="button"
              onClick={() => toggleSickMode(true)}
              className="shrink-0 rounded-full bg-surface-raised px-3 py-1.5 text-[11px] font-bold text-ink transition-transform duration-100 active:scale-[0.96]"
            >
              Заморозить
            </button>
          </div>
        </section>
      ) : (
        /* СОСТОЯНИЕ 4: ПЛАНОВЫЙ ДЕНЬ ОТДЫХА */
        <section className="card-contain rounded-[26px] bg-surface p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-soft px-3 py-1 text-[11px] font-bold text-sage">
                <BedDouble className="h-3.5 w-3.5" />
                {scheduleToday.shortDay} · Восстановление
              </span>
              <h2 className="mt-3 text-[20px] leading-snug font-extrabold tracking-tight text-ink">
                {scheduleToday.label}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                {scheduleToday.sublabel}. Мышцы растут именно сейчас — закрой норму белка, воды и
                выспись.
              </p>
            </div>
            <ProgressRing
              progress={dayChecklistScore / 4}
              size={60}
              strokeWidth={5.5}
              color="var(--sage)"
              trackColor="var(--bg-surface-raised)"
            >
              <span className="font-mono text-sm font-extrabold text-ink tabular-nums">
                {dayChecklistScore}/4
              </span>
            </ProgressRing>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                startWorkout('planB');
                onGoToWorkout('planB');
              }}
              className="flex min-h-10 items-center gap-1.5 rounded-2xl bg-surface-raised px-3.5 text-xs font-bold text-ink active:scale-[0.97]"
            >
              <Zap className="h-3.5 w-3.5 text-accent-bright" />
              Лёгкий План Б (15м)
            </button>
            <button
              type="button"
              onClick={() => toggleSickMode(true)}
              className="flex min-h-10 items-center gap-1.5 rounded-2xl bg-surface-raised px-3.5 text-xs font-semibold text-ink-muted active:scale-[0.97]"
            >
              <HeartPulse className="h-3.5 w-3.5 text-steel" />
              Болею
            </button>
          </div>
        </section>
      )}

      {/* ==================== КОМПАКТНАЯ ПОЛОСА РИТМА НЕДЕЛИ ==================== */}
      <section className="card-contain grid grid-cols-7 gap-1.5 rounded-[22px] bg-surface p-2">
        {WEEKLY_SCHEDULE.map((item) => {
          const isToday = item.weekdayIndex === weekdayIndex;
          const hasWorkout = item.workoutId !== null;
          return (
            <button
              key={item.shortDay}
              type="button"
              onClick={() => {
                if (item.workoutId) {
                  onGoToWorkout(item.workoutId);
                } else {
                  onGoToTab('progress');
                }
              }}
              className={`flex min-w-0 flex-col items-center justify-center rounded-2xl py-2 transition-transform duration-100 active:scale-[0.94] ${
                isToday
                  ? 'bg-accent text-accent-on'
                  : 'bg-surface-raised/55 text-ink-muted hover:text-ink'
              }`}
            >
              <span className="text-[11px] font-extrabold">{item.shortDay}</span>
              <span
                className={`mt-1.5 h-1.5 w-1.5 rounded-full ${
                  isToday
                    ? 'bg-accent-on'
                    : hasWorkout
                      ? item.workoutId === 'bonus'
                        ? 'bg-steel'
                        : 'bg-accent'
                      : 'bg-ink-subtle/40'
                }`}
              />
            </button>
          );
        })}
      </section>

      {/* ==================== АСИММЕТРИЧНАЯ BENTO-СЕТКА ПРИВЫЧЕК ==================== */}
      <section className="grid grid-cols-12 gap-3">
        {/* Левая высокая плитка: ВОДА (7 колонок) */}
        <div className="card-contain col-span-7 flex flex-col justify-between rounded-[24px] bg-surface p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Droplets className="h-4 w-4 text-steel" />
              <span className="text-xs font-bold text-ink-muted">Вода</span>
            </div>
            {todayLog.waterMl > 0 && (
              <button
                type="button"
                onClick={resetWater}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-raised text-ink-subtle hover:text-ink active:scale-[0.92]"
                aria-label="Сбросить воду"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="my-3 flex items-center gap-3">
            <ProgressRing
              progress={waterProgress}
              size={58}
              strokeWidth={5.5}
              color="var(--steel)"
              trackColor="var(--bg-surface-raised)"
              ariaLabel="Прогресс воды за день"
            >
              <span className="font-mono text-xs font-extrabold text-steel tabular-nums">
                {Math.round(waterProgress * 100)}%
              </span>
            </ProgressRing>
            <div className="min-w-0">
              <p className="font-mono text-[22px] leading-none font-extrabold text-ink tabular-nums">
                {(todayLog.waterMl / 1000).toFixed(2).replace('.', ',')}
                <span className="ml-0.5 text-xs font-semibold text-ink-muted">л</span>
              </p>
              <p className="mt-1 font-mono text-[11px] text-ink-subtle tabular-nums">
                цель {profile.waterLiters.toFixed(1).replace('.', ',')} л
              </p>
            </div>
          </div>

          {/* 10 визуальных капсул-стаканов воды */}
          <div className="mb-3 grid grid-cols-10 gap-1" aria-hidden="true">
            {WATER_SEGMENTS.map((seg) => {
              const filled = seg <= filledWaterSegments;
              return (
                <span
                  key={seg}
                  className={`h-2.5 rounded-full transition-transform duration-150 ${
                    filled ? 'bg-steel scale-y-100' : 'bg-surface-raised scale-y-90'
                  }`}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => addWater(250)}
            className="flex min-h-10 w-full items-center justify-center rounded-2xl bg-steel px-3 text-xs font-extrabold text-steel-on tabular-nums transition-transform duration-100 active:scale-[0.96]"
          >
            +250 мл
          </button>
        </div>

        {/* Правая колонка: КРЕАТИН + СОН (5 колонок) */}
        <div className="col-span-5 flex flex-col gap-3">
          <button
            type="button"
            onClick={toggleCreatine}
            className={`card-contain flex flex-1 flex-col justify-between rounded-[24px] p-4 text-left transition-transform duration-100 active:scale-[0.97] ${
              todayLog.creatineDone ? 'bg-sage-soft' : 'bg-surface'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                key={todayLog.creatineDone ? 'cr-on' : 'cr-off'}
                className={`flex h-8 w-8 items-center justify-center rounded-full ${
                  todayLog.creatineDone
                    ? 'animate-check-pop bg-sage text-sage-on'
                    : 'bg-surface-raised text-ink-muted'
                }`}
              >
                {todayLog.creatineDone ? (
                  <Check className="h-4 w-4 stroke-[3]" />
                ) : (
                  <Pill className="h-4 w-4" />
                )}
              </span>
              <span
                className={`font-mono text-[11px] font-extrabold ${
                  todayLog.creatineDone ? 'text-sage' : 'text-ink-subtle'
                }`}
              >
                {profile.creatineGrams} г
              </span>
            </div>

            <div className="mt-3">
              <p className="text-sm leading-tight font-extrabold text-ink">Креатин</p>
              <p className="mt-0.5 text-[11px] leading-tight text-ink-muted">
                {todayLog.creatineDone ? 'Выпит сегодня' : 'После ужина'}
              </p>
            </div>
          </button>

          {state.tips.showSleepHint && (
            <button
              type="button"
              onClick={toggleSleep}
              className={`card-contain flex flex-1 flex-col justify-between rounded-[24px] p-4 text-left transition-transform duration-100 active:scale-[0.97] ${
                todayLog.sleepChecked ? 'bg-sage-soft' : 'bg-surface'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  key={todayLog.sleepChecked ? 'sl-on' : 'sl-off'}
                  className={`flex h-8 w-8 items-center justify-center rounded-full ${
                    todayLog.sleepChecked
                      ? 'animate-check-pop bg-sage text-sage-on'
                      : 'bg-surface-raised text-ink-muted'
                  }`}
                >
                  {todayLog.sleepChecked ? (
                    <Check className="h-4 w-4 stroke-[3]" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                </span>
                <span className="font-mono text-[10px] font-bold text-ink-subtle tabular-nums">
                  6:40
                </span>
              </div>

              <div className="mt-3">
                <p className="text-sm leading-tight font-extrabold text-ink">Режим сна</p>
                <p className="mt-0.5 text-[11px] leading-tight text-ink-muted">
                  {todayLog.sleepChecked ? 'В режиме' : 'Отбой 22:45'}
                </p>
              </div>
            </button>
          )}
        </div>
      </section>

      {/* ==================== ШИРОКАЯ BENTO-ПЛИТКА ПИТАНИЯ ==================== */}
      <button
        type="button"
        onClick={() => onGoToTab('nutrition')}
        className="card-contain flex w-full items-center justify-between gap-3.5 rounded-[26px] bg-surface p-4 text-left transition-transform duration-100 active:scale-[0.985]"
      >
        <ProgressRing
          progress={kcalProgress}
          size={64}
          strokeWidth={5.5}
          color="var(--accent)"
          trackColor="var(--bg-surface-raised)"
          ariaLabel="Прогресс калорий за день"
        >
          <span className="font-mono text-xs font-extrabold text-accent-bright tabular-nums">
            {Math.round(kcalProgress * 100)}%
          </span>
        </ProgressRing>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-accent-bright" />
            <span className="truncate text-xs font-bold text-ink-muted">
              {selectedMealPlan.shortName}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-mono text-[22px] leading-none font-extrabold text-ink tabular-nums">
              {nutritionTotals.kcal}
            </span>
            <span className="font-mono text-xs text-ink-subtle tabular-nums">
              / {profile.kcalMin}–{profile.kcalMax} ккал
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted tabular-nums">
            <span>
              Б <strong className="text-accent-bright">{nutritionTotals.protein}</strong>/
              {profile.proteinMax} г
            </span>
            <span className="text-ink-subtle">·</span>
            <span>
              Приёмы {nutritionTotals.mealsCount}/{nutritionTotals.totalMeals}
            </span>
            {todayLog.cafeteriaEntries.length > 0 && (
              <>
                <span className="text-ink-subtle">·</span>
                <span className="text-sage">Столовая ({todayLog.cafeteriaEntries.length})</span>
              </>
            )}
          </div>
        </div>

        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-raised text-ink-muted">
          <ArrowUpRight className="h-4 w-4" />
        </span>
      </button>
    </div>
  );
}
