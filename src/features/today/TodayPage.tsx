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
import { type CSSProperties, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { calculateDailyNutritionTotals, MEAL_PLAN_ORDER, MEAL_PLANS } from '../../data/nutrition';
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

const CREATINE_SPARKLES: { id: string; sx: string; sy: string; size: number }[] = [
  { id: 'sp1', sx: '-18px', sy: '-18px', size: 6 },
  { id: 'sp2', sx: '20px', sy: '-16px', size: 5 },
  { id: 'sp3', sx: '22px', sy: '12px', size: 5 },
  { id: 'sp4', sx: '-16px', sy: '16px', size: 4 },
];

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
    setMealPlan,
    startWorkout,
  } = useApp();

  // Счётчики для 1-shot GPU-анимаций при тапе (без лишних эффектов)
  const [creatineBurstKey, setCreatineBurstKey] = useState(0);
  const [waterPulseKey, setWaterPulseKey] = useState(0);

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

  const handleCreatineTap = () => {
    const turningOn = !todayLog.creatineDone;
    toggleCreatine();
    if (turningOn) {
      setCreatineBurstKey((k) => k + 1);
    }
  };

  const handleAddWater = () => {
    addWater(250);
    setWaterPulseKey((k) => k + 1);
  };

  return (
    <div className="app-stack pb-4">
      {/* Дата и серия */}
      <section className="flex items-end justify-between gap-2 pt-0.5">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-wider text-ink-subtle uppercase">
            {sickActive
              ? 'Бережный режим'
              : doneToday
                ? 'Сильный день'
                : effectivePlan
                  ? 'Сегодня в плане'
                  : 'День восстановления'}
          </p>
          <h1 className="mt-1 text-[24px] leading-tight font-extrabold text-ink">
            {formatRussianDateLong(today)}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onGoToTab('progress')}
          className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 transition-transform duration-100 active:scale-[0.94] ${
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
        <section className="card-contain rounded-[26px] bg-steel-soft p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/80 px-3 py-1 text-[11px] font-bold text-steel">
                <HeartPulse className="h-3.5 w-3.5" />
                Пауза · серия защищена
              </span>
              <h2 className="mt-3 text-[20px] leading-snug font-extrabold text-ink">
                Восстанови силы спокойно
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                Дни паузы отмечены в календаре. Фокус на тёплой воде, еде и сне.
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
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-steel px-4 py-3 text-sm font-extrabold text-steel-on transition-transform duration-100 active:scale-[0.98]"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              Выздоровел · вкатывание
            </button>
            <button
              type="button"
              onClick={() => toggleSickMode(false)}
              className="flex min-h-11 w-full items-center justify-center rounded-2xl bg-surface px-4 py-2 text-xs font-bold text-ink-muted hover:text-ink active:scale-[0.98]"
            >
              Вернуться в обычный ритм
            </button>
          </div>
        </section>
      ) : doneToday && latestTodayWorkout ? (
        <section className="card-contain rounded-[26px] bg-sage-soft p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sage px-3 py-1 text-[11px] font-extrabold text-sage-on">
                <Check className="h-3.5 w-3.5 stroke-[3]" />
                Тренировка закрыта
              </span>
              <h2 className="mt-3 text-[21px] leading-snug font-extrabold text-ink">
                {WORKOUT_PLANS[latestTodayWorkout.workoutId]?.title ?? 'Тренировка'}
              </h2>
              <p className="mt-1 font-mono text-xs font-bold text-ink-muted tabular-nums">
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
              ariaLabel="Тренировка выполнена"
            >
              <CheckCircle2 className="animate-check-pop h-6 w-6 text-sage" />
            </ProgressRing>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onGoToTab('progress')}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-surface px-4 text-xs font-bold text-ink active:scale-[0.98]"
            >
              Открыть сводку дня
              <ArrowUpRight className="h-3.5 w-3.5 text-sage" />
            </button>
            <button
              type="button"
              onClick={handleStartTodayWorkout}
              className="flex min-h-11 shrink-0 items-center justify-center rounded-2xl bg-surface/65 px-3.5 text-xs font-bold text-ink-muted hover:text-ink active:scale-[0.97]"
            >
              Ещё подход
            </button>
          </div>
        </section>
      ) : effectivePlan ? (
        <section className="card-contain rounded-[26px] bg-surface p-5">
          {rampUpRemaining > 0 && (
            <div className="mb-3.5 flex items-center justify-between gap-2 rounded-2xl bg-steel-soft px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-bold text-steel">
                  Мягкое вкатывание · осталось {rampUpRemaining}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  50–60% подходов, спокойный запас
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRampUpRemaining(0)}
                className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-[11px] font-bold text-ink-muted hover:text-ink"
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
              <h2 className="mt-2.5 text-[22px] leading-snug font-extrabold text-ink">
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
                ? 'Начать вкатывание'
                : 'Начать тренировку'}
          </button>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
            <div className="flex min-w-0 items-center gap-2">
              <Zap className="h-4 w-4 shrink-0 text-accent-bright" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">План Б · 15 мин</p>
                <p className="text-[11px] text-ink-subtle">Если устал или мало времени</p>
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
              <span className="text-xs font-semibold text-ink-muted">Приболел / пауза?</span>
            </div>
            <button
              type="button"
              onClick={() => toggleSickMode(true)}
              className="shrink-0 rounded-full bg-surface-raised px-3 py-1.5 text-[11px] font-bold text-ink active:scale-[0.95]"
            >
              Заморозить
            </button>
          </div>
        </section>
      ) : (
        <section className="card-contain rounded-[26px] bg-surface p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-soft px-3 py-1 text-[11px] font-bold text-sage">
                <BedDouble className="h-3.5 w-3.5" />
                {scheduleToday.shortDay} · Восстановление
              </span>
              <h2 className="mt-3 text-[20px] leading-snug font-extrabold text-ink">
                {scheduleToday.label}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                {scheduleToday.sublabel}. Мышцы растут в покое — держи белок, воду и сон.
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

      {/* ==================== ПОЛОСА РИТМА НЕДЕЛИ ==================== */}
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
                        ? 'bg-water'
                        : 'bg-accent'
                      : 'bg-ink-subtle/40'
                }`}
              />
            </button>
          );
        })}
      </section>

      {/* ==================== АСИММЕТРИЧНАЯ BENTO-СЕТКА (ЖИВЫЕ ЦВЕТА + АНИМАЦИИ) ==================== */}
      <section className="grid grid-cols-12 gap-3">
        {/* Левая плитка: ВОДА (Аква-голубой + поднимающийся уровень воды + отскок капли) */}
        <div className="card-contain relative col-span-7 flex flex-col justify-between overflow-hidden rounded-[24px] bg-surface p-4">
          {/* Поднимающийся уровень воды строго на GPU transform: scaleY */}
          <div
            aria-hidden="true"
            className="water-level-surface pointer-events-none absolute inset-x-0 bottom-0 h-full bg-water-soft opacity-70"
            style={{ transform: `scaleY(${waterProgress})` }}
          />

          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                key={`drop-${waterPulseKey}`}
                className={`inline-flex ${waterPulseKey > 0 ? 'animate-droplet-bounce' : ''}`}
              >
                <Droplets className="h-4 w-4 text-water" />
              </span>
              <span className="text-xs font-extrabold text-water-bright">Вода</span>
            </div>
            {todayLog.waterMl > 0 && (
              <button
                type="button"
                onClick={resetWater}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-surface/80 text-ink-subtle hover:text-ink active:scale-[0.92]"
                aria-label="Сбросить воду"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="relative z-10 my-3 flex items-center gap-2.5">
            <ProgressRing
              progress={waterProgress}
              size={58}
              strokeWidth={5.5}
              color="var(--water)"
              trackColor="var(--bg-surface-raised)"
              ariaLabel="Прогресс воды за день"
            >
              <span className="font-mono text-xs font-extrabold text-water-bright tabular-nums">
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

          {/* 10 визуальных капсул воды */}
          <div className="relative z-10 mb-3 grid grid-cols-10 gap-1" aria-hidden="true">
            {WATER_SEGMENTS.map((seg) => {
              const filled = seg <= filledWaterSegments;
              return (
                <span
                  key={seg}
                  className={`h-2.5 rounded-full transition-transform duration-150 ${
                    filled ? 'scale-y-100 bg-water' : 'scale-y-90 bg-surface-raised/90'
                  }`}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleAddWater}
            className="relative z-10 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-water px-3 text-xs font-extrabold text-water-on tabular-nums transition-transform duration-100 active:scale-[0.95]"
          >
            <Droplets className="h-3.5 w-3.5" />
            +250 мл
          </button>
        </div>

        {/* Правая колонка: КРЕАТИН (розовый с таблеточкой, галочкой и искрами) + СОН (лавандовый) */}
        <div className="col-span-5 flex flex-col gap-3">
          <button
            type="button"
            onClick={handleCreatineTap}
            className={`card-contain relative flex flex-1 flex-col justify-between overflow-hidden rounded-[24px] p-4 text-left transition-transform duration-100 active:scale-[0.96] ${
              todayLog.creatineDone ? 'bg-creatine-soft ring-1 ring-creatine/45' : 'bg-surface'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="relative flex h-9 w-9 items-center justify-center">
                {/* Основная иконка таблеточки + выпрыгивающая галочка */}
                <span
                  key={`cr-pill-${todayLog.creatineDone ? '1' : '0'}`}
                  className={`flex h-9 w-9 items-center justify-center rounded-full ${
                    todayLog.creatineDone
                      ? 'animate-pill-celebrate bg-creatine text-creatine-on'
                      : 'bg-surface-raised text-creatine-bright'
                  }`}
                >
                  <Pill className="h-4.5 w-4.5" />
                </span>

                {todayLog.creatineDone && (
                  <span
                    key={`cr-chk-${creatineBurstKey}`}
                    className="animate-check-pop absolute -right-1 -bottom-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-surface text-creatine ring-2 ring-creatine-soft"
                  >
                    <Check className="h-2.5 w-2.5 stroke-[3.2]" />
                  </span>
                )}

                {/* Разлёт розовых искорок при активации */}
                {todayLog.creatineDone && creatineBurstKey > 0 && (
                  <span
                    key={`sparks-${creatineBurstKey}`}
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    aria-hidden="true"
                  >
                    {CREATINE_SPARKLES.map((sp) => (
                      <span
                        key={sp.id}
                        className="animate-sparkle absolute rounded-full bg-creatine-bright"
                        style={
                          {
                            width: sp.size,
                            height: sp.size,
                            '--sx': sp.sx,
                            '--sy': sp.sy,
                          } as CSSProperties
                        }
                      />
                    ))}
                  </span>
                )}
              </span>

              <span
                className={`font-mono text-[11px] font-extrabold tabular-nums ${
                  todayLog.creatineDone ? 'text-creatine-bright' : 'text-ink-subtle'
                }`}
              >
                {profile.creatineGrams} г
              </span>
            </div>

            <div className="mt-3">
              <p className="text-sm leading-tight font-extrabold text-ink">Креатин</p>
              <p
                className={`mt-0.5 text-[11px] leading-tight font-semibold ${
                  todayLog.creatineDone ? 'text-creatine-bright' : 'text-ink-muted'
                }`}
              >
                {todayLog.creatineDone ? 'Выпит!' : 'После ужина'}
              </p>
            </div>
          </button>

          {state.tips.showSleepHint && (
            <button
              type="button"
              onClick={toggleSleep}
              className={`card-contain flex flex-1 flex-col justify-between rounded-[24px] p-4 text-left transition-transform duration-100 active:scale-[0.96] ${
                todayLog.sleepChecked ? 'bg-sleep-soft ring-1 ring-sleep/40' : 'bg-surface'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  key={todayLog.sleepChecked ? 'sl-on' : 'sl-off'}
                  className={`flex h-9 w-9 items-center justify-center rounded-full ${
                    todayLog.sleepChecked
                      ? 'animate-check-pop bg-sleep text-sleep-on'
                      : 'bg-surface-raised text-sleep-bright'
                  }`}
                >
                  {todayLog.sleepChecked ? (
                    <Check className="h-4.5 w-4.5 stroke-[3]" />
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
                <p
                  className={`mt-0.5 text-[11px] leading-tight font-semibold ${
                    todayLog.sleepChecked ? 'text-sleep-bright' : 'text-ink-muted'
                  }`}
                >
                  {todayLog.sleepChecked ? 'В режиме' : 'Отбой 22:45'}
                </p>
              </div>
            </button>
          )}
        </div>
      </section>

      {/* ==================== ШИРОКАЯ BENTO-ПЛИТКА ПИТАНИЯ + БЫСТРЫЙ ВЫБОР РАЦИОНА ==================== */}
      <section className="card-contain rounded-[26px] bg-surface p-4">
        <button
          type="button"
          onClick={() => onGoToTab('nutrition')}
          className="flex w-full items-center justify-between gap-3.5 text-left transition-transform duration-100 active:scale-[0.985]"
        >
          <ProgressRing
            progress={kcalProgress}
            size={62}
            strokeWidth={5.5}
            color="var(--food)"
            trackColor="var(--bg-surface-raised)"
            ariaLabel="Прогресс калорий за день"
          >
            <span className="font-mono text-xs font-extrabold text-food-bright tabular-nums">
              {Math.round(kcalProgress * 100)}%
            </span>
          </ProgressRing>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-food-bright" />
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
                Б <strong className="text-food-bright">{nutritionTotals.protein}</strong>/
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

        {/* Быстрое переключение рациона в 1 тап прямо с экрана «Сегодня» */}
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto border-t border-line pt-3">
          {MEAL_PLAN_ORDER.map((id) => {
            const p = MEAL_PLANS[id];
            const active = todayLog.selectedMealPlanId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMealPlan(id)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-transform duration-100 active:scale-[0.95] ${
                  active
                    ? 'bg-food-soft text-food-bright'
                    : 'bg-surface-raised/65 text-ink-muted hover:text-ink'
                }`}
              >
                {p.shortName}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
