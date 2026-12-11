import {
  ArrowUpRight,
  BedDouble,
  Check,
  Droplets,
  Flame,
  HeartPulse,
  Moon,
  Pill,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { calculateDailyNutritionTotals, MEAL_PLAN_ORDER, MEAL_PLANS } from '../../data/nutrition';
import { getScheduleForWeekday, WEEKLY_SCHEDULE, WORKOUT_PLANS } from '../../data/workouts';
import { ActivityRings } from '../../design-system/ActivityRings';
import { emitCelebrationBurst, emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { RollingNumber } from '../../design-system/RollingNumber';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import type { TabId, WorkoutId } from '../../types/app';
import { calculateWeekStreak, formatRussianDateLong, toDateKey } from '../../utils/dates';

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
    setMealPlan,
    startWorkout,
  } = useApp();

  const [waterBounceKey, setWaterBounceKey] = useState(0);
  const [creatineAnimKey, setCreatineAnimKey] = useState(0);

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

  // Какие дни текущей недели уже выполнены (для живой полосы-трека в духе Runna)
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

  const activeSession = state.activeSession;
  let activeSetsDone = 0;
  let activeSetsTotal = 0;
  if (activeSession) {
    for (const sets of Object.values(activeSession.sets)) {
      activeSetsTotal += sets.length;
      activeSetsDone += sets.filter((s) => s.completed).length;
    }
  }

  const selectedMealPlan = MEAL_PLANS[todayLog.selectedMealPlanId] ?? MEAL_PLANS.classic;
  const nutritionTotals = calculateDailyNutritionTotals(
    todayLog.selectedMealPlanId,
    todayLog.mealsDone,
    todayLog.cafeteriaEntries,
  );
  const mealsDoneCount = selectedMealPlan.meals.filter((m) => todayLog.mealsDone[m.id]).length;
  const mealProgress =
    selectedMealPlan.meals.length > 0 ? mealsDoneCount / selectedMealPlan.meals.length : 0;

  const waterTargetMl = Math.max(500, Math.round(profile.waterLiters * 1000));
  const waterProgress = Math.min(1, todayLog.waterMl / waterTargetMl);
  const filledWaterSegments = Math.min(10, Math.round(waterProgress * 10));

  // 3 кольца дня: Внешнее — Тренировка/Отдых, Среднее — Вода, Внутреннее — Креатин + Питание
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
          : 1; // В день планового отдыха кольцо восстановления уже полное

  const innerRingProgress = Math.min(1, (todayLog.creatineDone ? 0.5 : 0) + mealProgress * 0.5);

  const overallDayPct = Math.round(
    ((outerRingProgress + waterProgress + innerRingProgress) / 3) * 100,
  );

  const heroAuraClass = sickActive
    ? 'hero-aura-steel'
    : doneToday
      ? 'hero-aura-sage'
      : 'hero-aura-accent';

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

  const handleCreatineTap = (e: React.MouseEvent<HTMLButtonElement>) => {
    const willBeDone = !todayLog.creatineDone;
    toggleCreatine();
    if (willBeDone) {
      setCreatineAnimKey((k) => k + 1);
      emitParticlesFromEvent(e, 'creatine');
    }
  };

  const handleAddWater = (e: React.MouseEvent<HTMLButtonElement>) => {
    const prevMl = todayLog.waterMl;
    const nextMl = prevMl + 250;
    addWater(250);
    setWaterBounceKey((k) => k + 1);
    if (prevMl < waterTargetMl && nextMl >= waterTargetMl) {
      emitParticlesFromEvent(e, 'waterGoal');
      emitCelebrationBurst('waterGoal');
    } else {
      emitParticlesFromEvent(e, 'water');
    }
  };

  const handleSleepTap = (e: React.MouseEvent<HTMLButtonElement>) => {
    const willBeDone = !todayLog.sleepChecked;
    toggleSleep();
    if (willBeDone) {
      emitParticlesFromEvent(e, 'meal');
    }
  };

  // Сдвиг уровня живой волны воды (от 102% пусто до 8% полно)
  const waveOffsetPct = Math.round(102 - waterProgress * 94);

  return (
    <div className="pb-6">
      {/* ==================== 1. FULL-BLEED АТМОСФЕРНЫЙ HERO (Oura + Apple Fitness+ + Duolingo) ==================== */}
      <section className={`-mx-4 -mt-2 px-4 pt-3 pb-5 ${heroAuraClass}`}>
        {/* Верхняя строка: дата в sentence case + серия недель */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-semibold text-ink-muted">{formatRussianDateLong(today)}</p>
          <button
            type="button"
            onClick={() => onGoToTab('progress')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold transition-transform duration-100 active:scale-[0.94] ${
              sickActive
                ? 'bg-steel-soft text-steel'
                : weekStreak > 0
                  ? 'bg-accent-soft text-accent-bright'
                  : 'bg-surface text-ink-muted'
            }`}
          >
            {sickActive ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <Flame className="h-3.5 w-3.5 text-accent-bright" />
            )}
            <span className="font-mono tabular-nums">{weekStreak}</span>
            <span>{sickActive ? 'пауза' : 'нед.'}</span>
          </button>
        </div>

        {/* Центр Hero: крупный экспрессивный заголовок + 3 концентрических кольца активности */}
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            {sickActive ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-steel">
                  <HeartPulse className="h-3.5 w-3.5" />
                  Восстановление · серия сохранена
                </span>
                <h1 className="font-display mt-1.5 text-[32px] leading-[1.05] font-extrabold tracking-[-0.03em] text-ink">
                  Отдыхай и лечись
                </h1>
                <p className="mt-2 text-[13px] leading-snug text-ink-muted">
                  Сегодня важны вода, сон и тёплая еда. После возврата включится мягкое вкатывание.
                </p>
              </>
            ) : doneToday && latestTodayWorkout ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-sage">
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                  Тренировка закрыта
                </span>
                <h1 className="font-display mt-1.5 text-[30px] leading-[1.06] font-extrabold tracking-[-0.03em] text-ink">
                  {WORKOUT_PLANS[latestTodayWorkout.workoutId]?.title ?? 'Отличная работа'}
                </h1>
                <p className="mt-2 font-mono text-xs font-bold text-ink-muted tabular-nums">
                  {latestTodayWorkout.totalSetsDone} подходов
                  {latestTodayWorkout.durationMinutes
                    ? ` · ${latestTodayWorkout.durationMinutes} мин`
                    : ''}
                  {latestTodayWorkout.isPlanB ? ' · План Б' : ''}
                  {latestTodayWorkout.isRampUp ? ' · Вкатывание' : ''}
                </p>
              </>
            ) : effectivePlan ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-bright">
                  {todayLog.planBActive
                    ? 'План Б · облегчённый'
                    : rampUpRemaining > 0
                      ? `Вкатывание 50–60% · ост. ${rampUpRemaining}`
                      : `Сегодня · ${effectivePlan.durationLabel}`}
                </span>
                <h1 className="font-display mt-1.5 text-[32px] leading-[1.04] font-extrabold tracking-[-0.03em] text-ink">
                  {effectivePlan.title}
                </h1>
                <p className="mt-2 text-[13px] leading-snug text-ink-muted">
                  {effectivePlan.subtitle}
                </p>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sage">
                  <Sparkles className="h-3.5 w-3.5" />
                  День восстановления
                </span>
                <h1 className="font-display mt-1.5 text-[32px] leading-[1.05] font-extrabold tracking-[-0.03em] text-ink">
                  {scheduleToday.label}
                </h1>
                <p className="mt-2 text-[13px] leading-snug text-ink-muted">
                  Мышцы растут в покое. Закрой воду, креатин и спокойный сон.
                </p>
              </>
            )}
          </div>

          {/* 3 концентрических кольца дня (Apple Fitness+ style) */}
          <ActivityRings
            size={112}
            strokeWidth={9}
            gap={4}
            ariaLabel={`Прогресс дня: ${overallDayPct}%`}
            rings={[
              {
                id: 'workout',
                progress: outerRingProgress,
                color: sickActive ? 'var(--steel)' : doneToday ? 'var(--sage)' : 'var(--accent)',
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
              <div className="text-center leading-none">
                <span className="font-mono text-[15px] font-extrabold text-ink tabular-nums">
                  {overallDayPct}%
                </span>
              </div>
            }
          />
        </div>

        {/* Легенда колец в одну тихую строку */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-semibold text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                sickActive ? 'bg-steel' : doneToday ? 'bg-sage' : 'bg-accent'
              }`}
            />
            {activeSession ? `Подходы ${activeSetsDone}/${activeSetsTotal}` : 'Тренировка'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-water" />
            Вода {Math.round(waterProgress * 100)}%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-creatine" />
            Креатин и еда
          </span>
        </div>

        {/* Главная 3D-тактильная кнопка действия (Duolingo depth) */}
        <div className="mt-5">
          {sickActive ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => toggleSickMode(true)}
                className="btn-tactile btn-tactile-accent flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-5 text-sm font-extrabold text-accent-on"
              >
                <Sparkles className="h-4 w-4" />
                Выздоровел · вкатывание
              </button>
              <button
                type="button"
                onClick={() => toggleSickMode(false)}
                className="flex min-h-11 w-full items-center justify-center rounded-2xl bg-surface px-4 text-xs font-bold text-ink-muted hover:text-ink active:scale-[0.98]"
              >
                Вернуться в обычный ритм
              </button>
            </div>
          ) : doneToday && latestTodayWorkout ? (
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => onGoToTab('progress')}
                className="btn-tactile btn-tactile-sage flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl bg-sage px-5 text-sm font-extrabold text-sage-on"
              >
                Сводка дня в дневнике
                <ArrowUpRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleStartTodayWorkout}
                className="flex min-h-13 shrink-0 items-center justify-center rounded-2xl bg-surface px-4 text-xs font-extrabold text-ink active:scale-[0.96]"
              >
                Ещё
              </button>
            </div>
          ) : effectivePlan ? (
            <button
              type="button"
              onClick={handleStartTodayWorkout}
              className="btn-tactile btn-tactile-accent flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-accent px-5 text-[15px] font-extrabold text-accent-on"
            >
              <Play className="h-4.5 w-4.5 fill-current" />
              {activeSession?.workoutId === effectiveWorkoutId
                ? `Продолжить · ${activeSetsDone}/${activeSetsTotal} подх.`
                : rampUpRemaining > 0
                  ? 'Начать вкатывание (50–60%)'
                  : todayLog.planBActive
                    ? 'Начать План Б (15 мин)'
                    : 'Начать тренировку'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                startWorkout('planB');
                onGoToWorkout('planB');
              }}
              className="btn-tactile btn-tactile-surface flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-surface-raised px-5 text-sm font-extrabold text-ink"
            >
              <Zap className="h-4 w-4 text-accent-bright" />
              Лёгкий План Б (15 мин, по желанию)
            </button>
          )}
        </div>

        {/* Бесшовные быстрые переключатели дня через hairline (без рамок!) */}
        {!sickActive && (
          <div className="mt-4 divide-y divide-line border-t border-line pt-1">
            {scheduleToday.workoutId && !doneToday && (
              <div className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Zap className="h-4 w-4 shrink-0 text-accent-bright" />
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-ink">План Б · 15 мин</p>
                    <p className="text-[11px] text-ink-muted">Если устал или мало времени</p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={todayLog.planBActive}
                  onChange={togglePlanB}
                  label="Переключить на облегчённый План Б"
                />
              </div>
            )}

            {rampUpRemaining > 0 && (
              <div className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-steel">
                    Мягкое вкатывание · осталось {rampUpRemaining}
                  </p>
                  <p className="text-[11px] text-ink-muted">Сниженный объём подходов после паузы</p>
                </div>
                <button
                  type="button"
                  onClick={() => setRampUpRemaining(0)}
                  className="shrink-0 rounded-full bg-surface px-3 py-1 text-[11px] font-bold text-ink-muted hover:text-ink"
                >
                  Снять
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <HeartPulse className="h-4 w-4 shrink-0 text-steel" />
                <p className="text-[13px] font-semibold text-ink-muted">
                  Приболел или нужна пауза?
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleSickMode(false)}
                className="shrink-0 rounded-full bg-surface px-3 py-1.5 text-[11px] font-bold text-ink active:scale-[0.95]"
              >
                Заморозить серию
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ==================== 2. НЕДЕЛЬНАЯ ПОЛОСА-ТРЕК (Runna style, прямо на канвасе) ==================== */}
      <section aria-label="Ритм недели" className="mt-1 grid grid-cols-7 gap-1.5">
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
                  onGoToTab('progress');
                }
              }}
              className={`flex min-w-0 flex-col items-center justify-center rounded-2xl py-2.5 transition-transform duration-100 active:scale-[0.93] ${
                isToday
                  ? 'bg-accent text-accent-on'
                  : isDone
                    ? 'bg-sage-soft text-sage'
                    : 'bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              <span className="text-[11px] font-extrabold">{item.shortDay}</span>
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

      {/* ==================== 3. ЖИВЫЕ ВИДЖЕТЫ ПРИВЫЧЕК (уникальный образ у каждого) ==================== */}
      <section className="mt-5 grid grid-cols-12 gap-3">
        {/* ЛЕВАЯ КОЛОНКА (7/12): ЖИВАЯ КОЛБА ВОДЫ с двухслойной SVG-волной и одометром */}
        <div className="card-contain relative col-span-7 flex min-h-[234px] flex-col justify-between overflow-hidden rounded-[26px] bg-surface p-4">
          {/* Поднимающийся уровень жидкости с анимированной двухслойной SVG-волной */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div
              className="water-level-surface absolute inset-x-0 bottom-0 h-[112%] w-full"
              style={{ transform: `translateY(${waveOffsetPct}%)` }}
            >
              {/* Задняя волна */}
              <svg
                viewBox="0 0 240 24"
                preserveAspectRatio="none"
                className="animate-wave-b absolute -top-4 left-0 h-5 w-[200%] text-water"
                style={{ opacity: 0.2 }}
              >
                <path
                  d="M0 12 Q 30 2, 60 12 T 120 12 T 180 12 T 240 12 L 240 24 L 0 24 Z"
                  fill="currentColor"
                />
              </svg>
              {/* Передняя волна */}
              <svg
                viewBox="0 0 240 24"
                preserveAspectRatio="none"
                className="animate-wave-a absolute -top-3 left-0 h-4 w-[200%] text-water"
                style={{ opacity: 0.3 }}
              >
                <path
                  d="M0 10 Q 30 20, 60 10 T 120 10 T 180 10 T 240 10 L 240 24 L 0 24 Z"
                  fill="currentColor"
                />
              </svg>
              {/* Тело жидкости */}
              <div className="h-full w-full bg-water-soft opacity-90" />
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5">
              <span
                key={`drop-${waterBounceKey}`}
                className={`inline-flex ${waterBounceKey > 0 ? 'animate-droplet-bounce' : ''}`}
              >
                <Droplets className="h-4 w-4 text-water" />
              </span>
              <span className="text-xs font-extrabold text-water-bright">Вода</span>
            </div>
            {todayLog.waterMl > 0 && (
              <button
                type="button"
                onClick={resetWater}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-surface/85 text-ink-subtle hover:text-ink active:scale-[0.9]"
                aria-label="Сбросить воду"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="relative z-10 my-2">
            <div className="flex items-baseline gap-1">
              <RollingNumber
                value={todayLog.waterMl / 1000}
                decimals={2}
                className="font-mono text-[34px] leading-none font-extrabold tracking-[-0.03em] text-ink"
              />
              <span className="text-sm font-bold text-ink-muted">л</span>
            </div>
            <p className="mt-1 font-mono text-[11px] font-semibold text-ink-subtle tabular-nums">
              из {profile.waterLiters.toFixed(1).replace('.', ',')} л ·{' '}
              {Math.round(waterProgress * 100)}%
            </p>
          </div>

          <div className="relative z-10 space-y-2.5">
            {/* 10 визуальных капсул */}
            <div className="grid grid-cols-10 gap-1" aria-hidden="true">
              {WATER_SEGMENTS.map((seg) => {
                const filled = seg <= filledWaterSegments;
                return (
                  <span
                    key={seg}
                    className={`h-2 rounded-full transition-transform duration-150 ${
                      filled ? 'scale-y-100 bg-water' : 'scale-y-85 bg-surface-raised/90'
                    }`}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAddWater}
              className="btn-tactile btn-tactile-water flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-water px-3 text-xs font-extrabold text-water-on tabular-nums"
            >
              <Droplets className="h-3.5 w-3.5" />
              +250 мл
            </button>
          </div>
        </div>

        {/* ПРАВАЯ КОЛОНКА (5/12): КРЕАТИН (3D-капсула с розовой трансформацией) + СОН */}
        <div className="col-span-5 flex flex-col gap-3">
          <button
            type="button"
            onClick={handleCreatineTap}
            className={`btn-tactile card-contain relative flex flex-1 flex-col justify-between overflow-hidden rounded-[26px] p-4 text-left ${
              todayLog.creatineDone
                ? 'btn-tactile-creatine bg-creatine text-creatine-on'
                : 'btn-tactile-surface bg-surface text-ink'
            }`}
          >
            <div className="flex items-start justify-between gap-1">
              <span
                key={`cr-icon-${creatineAnimKey}-${todayLog.creatineDone ? '1' : '0'}`}
                className={`relative flex h-10 w-10 items-center justify-center rounded-2xl ${
                  todayLog.creatineDone
                    ? 'animate-pill-celebrate bg-black/18 text-creatine-on'
                    : 'bg-creatine-soft text-creatine-bright'
                }`}
              >
                <Pill className="h-5 w-5" />
                {todayLog.creatineDone && (
                  <span className="animate-check-pop absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-canvas text-creatine">
                    <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" aria-hidden="true">
                      <path
                        d="M3.2 8.4 L6.5 11.6 L12.8 4.8"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="check-draw-path animate-check-draw"
                      />
                    </svg>
                  </span>
                )}
              </span>

              <span
                className={`font-mono text-xs font-extrabold tabular-nums ${
                  todayLog.creatineDone ? 'opacity-90' : 'text-ink-subtle'
                }`}
              >
                {profile.creatineGrams} г
              </span>
            </div>

            <div className="mt-3">
              <p className="text-[15px] leading-tight font-extrabold">Креатин</p>
              <p
                className={`mt-0.5 text-[11px] font-bold ${
                  todayLog.creatineDone ? 'opacity-90' : 'text-ink-muted'
                }`}
              >
                {todayLog.creatineDone ? 'Выпит!' : 'Нажми после ужина'}
              </p>
            </div>
          </button>

          {/* Ночной виджет сна */}
          <button
            type="button"
            onClick={handleSleepTap}
            className={`card-contain flex flex-1 flex-col justify-between rounded-[26px] p-4 text-left transition-transform duration-100 active:scale-[0.95] ${
              todayLog.sleepChecked ? 'bg-sleep-soft' : 'bg-surface'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-2xl ${
                  todayLog.sleepChecked
                    ? 'animate-check-pop bg-sleep text-sleep-on'
                    : 'bg-sleep-soft text-sleep-bright'
                }`}
              >
                {todayLog.sleepChecked ? (
                  <BedDouble className="h-4.5 w-4.5" />
                ) : (
                  <Moon className="h-4.5 w-4.5" />
                )}
              </span>
              <span className="font-mono text-[11px] font-bold text-ink-subtle tabular-nums">
                6:40
              </span>
            </div>
            <div className="mt-2.5">
              <p className="text-sm leading-tight font-extrabold text-ink">Сон</p>
              <p
                className={`mt-0.5 text-[11px] font-bold ${
                  todayLog.sleepChecked ? 'text-sleep-bright' : 'text-ink-muted'
                }`}
              >
                {todayLog.sleepChecked ? 'В режиме' : 'Отбой 22:45'}
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* ==================== 4. РЕДАКЦИОННАЯ ПОЛОСА ПИТАНИЯ (без лишних рамок!) ==================== */}
      <section className="mt-6 border-t border-line pt-5">
        <div className="flex items-baseline justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold text-ink">
              Питание · {selectedMealPlan.shortName}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 font-mono text-xs text-ink-muted tabular-nums">
              <span className="whitespace-nowrap">
                <RollingNumber value={nutritionTotals.kcal} className="font-extrabold text-ink" /> /{' '}
                {profile.kcalMin}–{profile.kcalMax} ккал
              </span>
              <span className="text-ink-subtle">·</span>
              <span className="whitespace-nowrap">
                Б <strong className="text-food-bright">{nutritionTotals.protein}</strong>/
                {profile.proteinMax} г
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onGoToTab('nutrition')}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-3 py-1.5 text-xs font-bold text-ink active:scale-[0.95]"
          >
            Открыть
            <ArrowUpRight className="h-3.5 w-3.5 text-food-bright" />
          </button>
        </div>

        {/* 5 наглядных сегментов приёмов пищи */}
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
                    isDone ? 'bg-food' : 'bg-surface-raised'
                  }`}
                />
                <p className="truncate font-mono text-[10px] text-ink-subtle tabular-nums">
                  {meal.time}
                </p>
              </div>
            );
          })}
        </div>

        {/* Быстрое переключение рациона в 1 тап */}
        <div className="no-scrollbar mt-3.5 flex gap-1.5 overflow-x-auto pb-0.5">
          {MEAL_PLAN_ORDER.map((id) => {
            const p = MEAL_PLANS[id];
            const active = todayLog.selectedMealPlanId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMealPlan(id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-100 active:scale-[0.95] ${
                  active ? 'bg-food text-food-on' : 'bg-surface text-ink-muted hover:text-ink'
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
