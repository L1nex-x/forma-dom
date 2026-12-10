import {
  ArrowRight,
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
  UtensilsCrossed,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { calculateDailyNutritionTotals, MACRO_TARGETS, MEAL_PLANS } from '../../data/nutrition';
import { getScheduleForWeekday, WEEKLY_SCHEDULE, WORKOUT_PLANS } from '../../data/workouts';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import type { TabId, WorkoutId } from '../../types/app';
import { calculateWeekStreak, formatRussianDateLong } from '../../utils/dates';

interface TodayPageProps {
  onGoToWorkout: (workoutId: WorkoutId) => void;
  onGoToTab: (tab: TabId) => void;
}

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

  const effectiveWorkoutId: WorkoutId | null = todayLog.planBActive
    ? 'planB'
    : scheduleToday.workoutId;
  const effectivePlan = effectiveWorkoutId ? WORKOUT_PLANS[effectiveWorkoutId] : null;

  const doneToday = state.workoutHistory.some((w) => w.dateKey === todayKey);
  const weekStreak = calculateWeekStreak(state.workoutHistory, state.sickMode);

  const selectedMealPlan = MEAL_PLANS[todayLog.selectedMealPlanId] ?? MEAL_PLANS.classic;
  const nutritionTotals = calculateDailyNutritionTotals(
    todayLog.selectedMealPlanId,
    todayLog.mealsDone,
    todayLog.cafeteriaEntries,
  );
  const waterGoalMl = MACRO_TARGETS.waterLiters * 1000;
  const waterRatio = Math.min(1, todayLog.waterMl / waterGoalMl);

  const handleStartTodayWorkout = () => {
    const targetId: WorkoutId = effectiveWorkoutId ?? 'planB';
    startWorkout(targetId);
    onGoToWorkout(targetId);
  };

  return (
    <div className="app-stack pb-4">
      {/* Дата и компактный статус серии */}
      <section className="flex flex-wrap items-end justify-between gap-2 pt-0.5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wider text-ink-subtle uppercase">
            План дня
          </p>
          <h1 className="mt-0.5 text-[22px] leading-tight font-bold tracking-tight text-ink">
            {formatRussianDateLong(today)}
          </h1>
        </div>
        <div
          className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 ${
            sickActive
              ? 'border-steel/40 bg-steel-soft text-steel'
              : 'border-line bg-surface text-ink'
          }`}
        >
          {sickActive ? (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-steel" />
          ) : (
            <Flame className="h-3.5 w-3.5 shrink-0 text-accent-bright" />
          )}
          <span className="font-mono text-sm font-bold tabular-nums">{weekStreak}</span>
          <span className="text-xs text-ink-muted">{sickActive ? 'на паузе' : 'нед.'}</span>
        </div>
      </section>

      {/* Главная карточка дня: Болезнь ИЛИ Тренировка / Отдых */}
      {sickActive ? (
        <section className="card-contain card-pad-lg rounded-2xl border border-steel/40 bg-surface">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-steel/35 bg-steel-soft px-2.5 py-1 text-xs font-semibold text-steel">
                <HeartPulse className="h-3.5 w-3.5" />
                Болею / Пауза
              </span>
              <h2 className="mt-2.5 text-lg leading-snug font-bold text-ink">
                Восстановление в приоритете
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                Серия недель заморожена и не сгорит. Дни паузы отмечены в календаре автоматически —
                сейчас фокус на воде, тепле и сне.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => toggleSickMode(true)}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-steel px-4 py-2.5 text-sm font-bold text-steel-on transition-transform duration-100 active:scale-[0.98]"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              Выздоровел · вкатывание
            </button>
            <button
              type="button"
              onClick={() => toggleSickMode(false)}
              className="flex min-h-11 w-full items-center justify-center rounded-xl border border-line-strong bg-surface-raised px-4 py-2 text-xs font-semibold text-ink-muted transition-transform duration-100 hover:text-ink active:scale-[0.98]"
            >
              Вернуться к обычному режиму
            </button>
          </div>
        </section>
      ) : (
        <section className="card-contain card-pad-lg rounded-2xl border border-line bg-surface">
          {rampUpRemaining > 0 && (
            <div className="mb-3.5 flex items-center justify-between gap-2 rounded-xl border border-steel/35 bg-steel-soft px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-bold text-steel">
                  Вкатывание · осталось {rampUpRemaining}{' '}
                  {rampUpRemaining === 1 ? 'трен.' : 'тренировки'}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                  Объём снижен до 50–60% подходов — работай с запасом 2–3 повтора.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRampUpRemaining(0)}
                className="shrink-0 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink-muted hover:text-ink"
              >
                Откл.
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent-bright">
                  {todayLog.planBActive ? 'План Б' : scheduleToday.shortDay}
                </span>
                {effectivePlan && (
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    {effectivePlan.durationLabel}
                  </span>
                )}
                {doneToday && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-sage-soft px-2 py-0.5 text-[11px] font-semibold text-sage">
                    <Check className="h-3 w-3" /> Выполнено
                  </span>
                )}
              </div>
              <h2 className="mt-2 text-lg leading-snug font-bold text-ink">
                {effectivePlan ? effectivePlan.title : scheduleToday.label}
              </h2>
              <p className="mt-1 text-sm leading-snug text-ink-muted">
                {effectivePlan ? effectivePlan.subtitle : scheduleToday.sublabel}
              </p>
            </div>
          </div>

          {/* Кнопка старта */}
          <div className="mt-4">
            {effectivePlan ? (
              <button
                type="button"
                onClick={handleStartTodayWorkout}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-bold text-accent-on transition-transform duration-100 active:scale-[0.98]"
              >
                <Play className="h-4 w-4 fill-current" />
                {state.activeSession
                  ? 'Продолжить тренировку'
                  : doneToday
                    ? 'Открыть тренировку снова'
                    : rampUpRemaining > 0 && !todayLog.planBActive
                      ? 'Начать вкатывание (50–60%)'
                      : 'Начать тренировку'}
              </button>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-raised p-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <BedDouble className="h-4 w-4 shrink-0 text-sage" />
                  <p className="text-xs leading-snug text-ink-muted">
                    Сегодня восстановление. Если внезапно хочется подвигаться — доступен План Б.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    startWorkout('planB');
                    onGoToWorkout('planB');
                  }}
                  className="shrink-0 rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs font-semibold text-ink active:scale-[0.97]"
                >
                  План Б
                </button>
              </div>
            )}
          </div>

          {/* Переключатели План Б и Болею */}
          <div className="mt-3.5 space-y-2 border-t border-line pt-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Zap className="h-4 w-4 shrink-0 text-accent-bright" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink">Устал / мало времени</p>
                  <p className="text-[11px] text-ink-subtle">Облегчённый План Б · 15 мин</p>
                </div>
              </div>
              <ToggleSwitch
                checked={todayLog.planBActive}
                onChange={togglePlanB}
                label="Включить облегчённый План Б на 15 минут"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="flex min-w-0 items-center gap-2.5">
                <HeartPulse className="h-4 w-4 shrink-0 text-steel" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink">Болею / Пауза</p>
                  <p className="text-[11px] text-ink-subtle">Заморозить серию недель без потерь</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleSickMode(true)}
                className="shrink-0 rounded-lg border border-line-strong bg-surface-raised px-3 py-1.5 text-xs font-semibold text-ink transition-transform duration-100 active:scale-[0.97]"
              >
                Пауза
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Компактная полоса расписания недели */}
      <section className="card-contain rounded-2xl border border-line bg-surface p-3">
        <div className="grid grid-cols-7 gap-1">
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
                className={`flex min-w-0 flex-col items-center justify-center rounded-xl py-2 text-center transition-transform duration-100 active:scale-[0.96] ${
                  isToday
                    ? 'border border-accent/45 bg-accent-soft text-accent-bright'
                    : 'border border-transparent bg-surface-raised/60 text-ink-muted hover:text-ink'
                }`}
              >
                <span className="text-[11px] font-bold">{item.shortDay}</span>
                <span
                  className={`mt-1.5 h-1.5 w-1.5 rounded-full ${
                    hasWorkout
                      ? item.workoutId === 'bonus'
                        ? 'bg-steel'
                        : 'bg-accent'
                      : 'bg-ink-subtle/40'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </section>

      {/* Быстрый чек-лист дня */}
      <section className="space-y-2.5">
        <h2 className="px-0.5 text-xs font-bold tracking-wider text-ink-subtle uppercase">
          Чек-лист дня
        </h2>

        {/* Креатин */}
        <button
          type="button"
          onClick={toggleCreatine}
          className={`card-contain flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-transform duration-100 active:scale-[0.99] ${
            todayLog.creatineDone
              ? 'border-sage/40 bg-sage-soft'
              : 'border-line bg-surface hover:border-line-strong'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                todayLog.creatineDone ? 'bg-sage text-sage-on' : 'bg-surface-raised text-ink-muted'
              }`}
            >
              {todayLog.creatineDone ? (
                <Check className="h-4.5 w-4.5 stroke-[2.5]" />
              ) : (
                <Pill className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Креатин 5 г</p>
              <p className="text-xs text-ink-muted">
                {todayLog.creatineDone
                  ? 'Выпит сегодня'
                  : 'Каждый день после ужина со стаканом воды'}
              </p>
            </div>
          </div>
          <span
            className={`shrink-0 font-mono text-xs font-bold ${
              todayLog.creatineDone ? 'text-sage' : 'text-ink-subtle'
            }`}
          >
            {todayLog.creatineDone ? 'Готово' : '0/1'}
          </span>
        </button>

        {/* Вода */}
        <div className="card-contain card-pad rounded-2xl border border-line bg-surface">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-steel-soft text-steel">
                <Droplets className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">Вода</p>
                <p className="font-mono text-xs text-ink-muted tabular-nums">
                  {(todayLog.waterMl / 1000).toFixed(2).replace('.', ',')} /{' '}
                  {MACRO_TARGETS.waterLiters.toFixed(1).replace('.', ',')} л
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {todayLog.waterMl > 0 && (
                <button
                  type="button"
                  onClick={resetWater}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface-raised text-ink-muted active:scale-[0.96]"
                  aria-label="Сбросить воду"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => addWater(250)}
                className="flex min-h-9 items-center rounded-xl bg-steel px-3 text-xs font-bold text-steel-on tabular-nums transition-transform duration-100 active:scale-[0.96]"
              >
                +250 мл
              </button>
            </div>
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-raised">
            <div
              className="h-full w-full origin-left rounded-full bg-steel transition-transform duration-200"
              style={{ transform: `scaleX(${waterRatio})` }}
            />
          </div>
        </div>

        {/* Режим сна (можно скрыть в настройках) */}
        {state.tips.showSleepHint && (
          <button
            type="button"
            onClick={toggleSleep}
            className={`card-contain flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-transform duration-100 active:scale-[0.99] ${
              todayLog.sleepChecked
                ? 'border-sage/40 bg-sage-soft'
                : 'border-line bg-surface hover:border-line-strong'
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  todayLog.sleepChecked
                    ? 'bg-sage text-sage-on'
                    : 'bg-surface-raised text-ink-muted'
                }`}
              >
                {todayLog.sleepChecked ? (
                  <Check className="h-4.5 w-4.5 stroke-[2.5]" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">Режим сна</p>
                <p className="text-xs text-ink-muted">Отбой 22:45–23:00 · подъём 6:40</p>
              </div>
            </div>
            <span
              className={`shrink-0 font-mono text-xs font-bold ${
                todayLog.sleepChecked ? 'text-sage' : 'text-ink-subtle'
              }`}
            >
              {todayLog.sleepChecked ? 'В режиме' : 'Цель'}
            </span>
          </button>
        )}
      </section>

      {/* Карточка питания на сегодня */}
      <section className="card-contain card-pad rounded-2xl border border-line bg-surface">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-bright">
              <UtensilsCrossed className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink-muted">Питание сегодня</p>
              <p className="truncate text-sm font-bold text-ink">{selectedMealPlan.shortName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onGoToTab('nutrition')}
            className="flex shrink-0 items-center gap-1 rounded-xl border border-line-strong bg-surface-raised px-3 py-2 text-xs font-semibold text-ink transition-transform duration-100 active:scale-[0.97]"
          >
            Открыть
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-surface-raised p-2.5 text-center">
          <div className="min-w-0">
            <p className="font-mono text-sm font-bold text-ink tabular-nums">
              {nutritionTotals.kcal}
            </p>
            <p className="text-[11px] text-ink-subtle">из ~2775 ккал</p>
          </div>
          <div className="min-w-0 border-x border-line">
            <p className="font-mono text-sm font-bold text-accent-bright tabular-nums">
              {nutritionTotals.protein} г
            </p>
            <p className="text-[11px] text-ink-subtle">белка</p>
          </div>
          <div className="min-w-0">
            <p className="font-mono text-sm font-bold text-sage tabular-nums">
              {nutritionTotals.mealsCount}/{nutritionTotals.totalMeals}
            </p>
            <p className="text-[11px] text-ink-subtle">приёмов</p>
          </div>
        </div>

        {todayLog.cafeteriaEntries.length > 0 && (
          <p className="mt-2 text-xs text-ink-muted">
            Столовая записана: {todayLog.cafeteriaEntries.length}{' '}
            {todayLog.cafeteriaEntries.length === 1 ? 'позиция' : 'поз.'}
          </p>
        )}
      </section>
    </div>
  );
}
