import {
  ArrowRight,
  Check,
  ChevronRight,
  Clock,
  Droplets,
  Dumbbell,
  Flame,
  HeartPulse,
  Moon,
  Pill,
  ShieldCheck,
  Snowflake,
  Sparkles,
  UtensilsCrossed,
  Zap,
} from 'lucide-react';
import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { useTimerActions } from '../context/TimerContext';
import { MACRO_TARGETS, MEAL_PLANS } from '../data/nutrition';
import { getScheduleForWeekday, WEEKLY_SCHEDULE, WORKOUT_PLANS } from '../data/workouts';
import { formatRussianDateLong, getIsoWeekKey, parseDateKey } from '../utils/dates';

export function TodayPage() {
  const {
    state,
    todayKey,
    todayLog,
    openWorkoutDay,
    setActiveTab,
    toggleCreatine,
    addWater,
    toggleSleepChecked,
    toggleTodayPlanB,
    enableSickMode,
    disableSickMode,
    clearRampUp,
  } = useApp();
  const { stopTimer } = useTimerActions();

  const today = useMemo(() => new Date(), []);
  const weekday = today.getDay();
  const todaySchedule = getScheduleForWeekday(weekday);
  const currentWeekKey = getIsoWeekKey(today);

  // Какие дни текущей недели уже отмечены выполненными
  const completedWeekdays = useMemo(() => {
    const set = new Set<number>();
    for (const item of state.workoutHistory) {
      const dt = parseDateKey(item.dateKey);
      if (getIsoWeekKey(dt) === currentWeekKey) {
        set.add(dt.getDay());
      }
    }
    return set;
  }, [currentWeekKey, state.workoutHistory]);

  const completedToday = useMemo(
    () => state.workoutHistory.find((entry) => entry.dateKey === todayKey) ?? null,
    [state.workoutHistory, todayKey],
  );

  const isSick = state.sickMode.active;
  const rampUpLeft = state.sickMode.rampUpRemaining;

  const effectiveWorkoutId = todayLog.planBActive ? 'planB' : todaySchedule.workoutId;
  const effectivePlan = effectiveWorkoutId ? WORKOUT_PLANS[effectiveWorkoutId] : null;
  const isSessionRunning = Boolean(
    state.activeSession &&
      effectiveWorkoutId &&
      state.activeSession.workoutId === effectiveWorkoutId,
  );

  const mealPlan = MEAL_PLANS[todayLog.selectedMealPlanId];
  const mealsDoneCount = mealPlan.meals.filter((m) => todayLog.mealsDone[m.id]).length;
  const waterRatio = Math.min(1, todayLog.waterMl / 2500);
  const waterPercent = Math.round(waterRatio * 100);
  const waterLitersText = (todayLog.waterMl / 1000).toFixed(2).replace('.', ',');

  return (
    <div className="space-y-4">
      {/* Дата и короткая сводка */}
      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-bright">
            {formatRussianDateLong(today)}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">План на сегодня</h1>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isSick) {
              disableSickMode(true);
            } else {
              enableSickMode();
              stopTimer();
            }
          }}
          className={`flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-transform duration-100 active:scale-95 ${
            isSick
              ? 'border-steel/50 bg-steel-soft text-steel'
              : 'border-white/10 bg-surface text-ink-muted'
          }`}
        >
          {isSick ? <Snowflake className="h-3.5 w-3.5" /> : <HeartPulse className="h-3.5 w-3.5" />}
          <span>{isSick ? 'На паузе' : 'Болею / пауза'}</span>
        </button>
      </div>

      {/* Главная карточка: либо «Режим восстановления», либо план тренировки */}
      {isSick ? (
        <section className="card-contain rounded-3xl border border-steel/40 bg-[#151D25] p-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-steel-soft px-2.5 py-1 text-[11px] font-bold text-steel">
                <Snowflake className="h-3.5 w-3.5" />
                Серия недель заморожена
              </span>
              <span className="rounded-full border border-white/10 bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink-muted">
                Без чувства вины
              </span>
            </div>

            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-ink">
                Режим восстановления
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                Обычная тренировка скрыта. Сейчас главный прогресс — выспаться (8–9 ч), пить тёплую
                воду и не пропускать обычную еду. Серия недель сохранена.
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => disableSickMode(true)}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-sage px-4 text-sm font-extrabold text-[#101712] transition-transform duration-100 active:scale-[0.98]"
              >
                <ShieldCheck className="h-5 w-5" />
                <span>Поправился → Вкатывание (50–60% на 2 трен.)</span>
              </button>
              <button
                type="button"
                onClick={() => disableSickMode(false)}
                className="flex min-h-[42px] w-full items-center justify-center rounded-xl border border-white/10 bg-surface text-xs font-semibold text-ink-muted transition-transform duration-100 active:scale-[0.99]"
              >
                Вернуться сразу к обычной нагрузке
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="card-contain rounded-3xl border border-white/10 bg-surface p-5">
          <div className="space-y-4">
            {/* Плашка мягкого вкатывания после болезни */}
            {rampUpLeft > 0 ? (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-sage/40 bg-sage-soft px-3.5 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-sage" />
                  <p className="font-semibold text-ink">
                    Вкатывание (50–60%): осталось{' '}
                    <strong className="font-mono text-sage">{rampUpLeft}</strong> трен. Работай с
                    запасом.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={clearRampUp}
                  className="shrink-0 rounded-lg border border-white/15 bg-surface px-2.5 py-1 text-[11px] font-bold text-ink-muted"
                >
                  Убрать
                </button>
              </div>
            ) : null}

            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-bold text-amber-bright">
                    <Dumbbell className="h-3.5 w-3.5" />
                    {todayLog.planBActive
                      ? 'План Б · облегчённый'
                      : effectivePlan
                        ? `${todaySchedule.shortDay} · по графику`
                        : `${todaySchedule.shortDay} · восстановление`}
                  </span>
                  {completedToday ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sage-soft px-2.5 py-1 text-[11px] font-bold text-sage">
                      <Check className="h-3.5 w-3.5" />
                      Выполнено
                    </span>
                  ) : null}
                </div>

                <h2 className="pt-1 text-xl font-extrabold tracking-tight text-ink">
                  {effectivePlan ? effectivePlan.title : todaySchedule.label}
                </h2>
                <p className="text-sm text-ink-muted">
                  {effectivePlan ? effectivePlan.subtitle : todaySchedule.sublabel}
                </p>
              </div>

              {effectivePlan ? (
                <div className="flex shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-surface-raised px-2.5 py-1.5 font-mono text-xs font-semibold text-ink-muted">
                  <Clock className="h-3.5 w-3.5 text-amber" />
                  <span>
                    {rampUpLeft > 0 && !todayLog.planBActive
                      ? '~25 мин'
                      : effectivePlan.durationLabel}
                  </span>
                </div>
              ) : null}
            </div>

            {/* Переключатель «Устал / мало времени → План Б» */}
            <button
              type="button"
              role="switch"
              aria-checked={todayLog.planBActive}
              onClick={toggleTodayPlanB}
              className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-transform duration-100 active:scale-[0.99] ${
                todayLog.planBActive
                  ? 'border-amber/50 bg-amber-soft'
                  : 'border-white/10 bg-surface-raised'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Zap
                  className={`h-4 w-4 shrink-0 ${
                    todayLog.planBActive ? 'text-amber-bright' : 'text-ink-muted'
                  }`}
                />
                <div>
                  <p className="text-xs font-bold text-ink">
                    Устал / мало времени → План Б (15 мин)
                  </p>
                  <p className="text-[11px] text-ink-muted">3 круга на всё тело без перегруза</p>
                </div>
              </div>
              <div
                className={`relative h-6 w-11 shrink-0 rounded-full ${
                  todayLog.planBActive ? 'bg-amber' : 'bg-white/15'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-ink transition-transform duration-150 ${
                    todayLog.planBActive ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </div>
            </button>

            {/* Главная CTA кнопка */}
            {effectivePlan ? (
              <button
                type="button"
                onClick={() => openWorkoutDay(effectivePlan.id, true)}
                className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-amber px-5 text-base font-extrabold text-[#14120E] transition-transform duration-100 active:scale-[0.98]"
              >
                <Flame className="h-5 w-5" />
                <span>
                  {isSessionRunning
                    ? 'Продолжить тренировку'
                    : completedToday
                      ? 'Открыть тренировку ещё раз'
                      : todayLog.planBActive
                        ? 'Начать План Б (15 мин)'
                        : rampUpLeft > 0
                          ? 'Начать вкатывание (50–60%)'
                          : 'Начать тренировку'}
                </span>
                <ArrowRight className="h-5 w-5" />
              </button>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="flex-1 rounded-2xl border border-sage/25 bg-sage-soft px-4 py-3 text-xs leading-relaxed text-ink">
                  Сегодня день восстановления — мышцы растут именно во сне и при нормальном питании.
                  Не забудь креатин 5 г и воду.
                </div>
                <button
                  type="button"
                  onClick={() => openWorkoutDay('upper1', false)}
                  className="flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-surface-raised px-4 text-xs font-bold text-ink transition-transform duration-100 active:scale-95"
                >
                  <span>Все дни</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Недельная мини-полоса */}
            <div className="grid grid-cols-7 gap-1.5 pt-1">
              {WEEKLY_SCHEDULE.map((day) => {
                const isToday = day.weekdayIndex === weekday;
                const isDone = completedWeekdays.has(day.weekdayIndex);
                const isRest = !day.workoutId;
                return (
                  <button
                    key={day.weekdayIndex}
                    type="button"
                    onClick={() => {
                      if (day.workoutId) openWorkoutDay(day.workoutId, false);
                    }}
                    disabled={isRest}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-center transition-transform duration-100 active:scale-95 ${
                      isToday
                        ? 'border-amber bg-amber-soft text-amber-bright'
                        : isRest
                          ? 'border-white/5 bg-canvas/60 text-ink-subtle'
                          : 'border-white/8 bg-surface-raised text-ink-muted'
                    }`}
                  >
                    <span className="text-[11px] font-bold">{day.shortDay}</span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isDone
                          ? 'bg-sage'
                          : isRest
                            ? 'bg-white/10'
                            : day.workoutId === 'bonus'
                              ? 'bg-amber/40'
                              : 'bg-white/30'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Ежедневный чек-лист: Креатин, Вода, Сон */}
      <section aria-label="Чек-лист дня" className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Креатин 5 г */}
        <button
          type="button"
          onClick={toggleCreatine}
          className={`card-contain flex min-h-[76px] items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-transform duration-100 active:scale-[0.99] ${
            todayLog.creatineDone ? 'border-sage/45 bg-sage-soft' : 'border-white/10 bg-surface'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                todayLog.creatineDone ? 'bg-sage text-[#101712]' : 'bg-amber-soft text-amber-bright'
              }`}
            >
              <Pill className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-ink">Креатин 5 г</p>
              <p className="text-xs text-ink-muted">
                {isSick
                  ? 'Можно пить как обычно или сделать паузу на болезнь'
                  : 'Каждый день после ужина с водой'}
              </p>
            </div>
          </div>
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
              todayLog.creatineDone
                ? 'border-sage bg-sage text-[#101712]'
                : 'border-white/20 bg-surface-raised text-transparent'
            }`}
          >
            <Check className="h-4 w-4" strokeWidth={3} />
          </div>
        </button>

        {/* Режим сна */}
        <button
          type="button"
          onClick={toggleSleepChecked}
          className={`card-contain flex min-h-[76px] items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-transform duration-100 active:scale-[0.99] ${
            todayLog.sleepChecked ? 'border-sage/45 bg-sage-soft' : 'border-white/10 bg-surface'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                todayLog.sleepChecked ? 'bg-sage text-[#101712]' : 'bg-steel-soft text-steel'
              }`}
            >
              <Moon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-ink">Сон: 22:45 → 6:40</p>
              <p className="text-xs text-ink-muted">
                {isSick
                  ? 'Сон 8–9 ч — лучший ускоритель выздоровления'
                  : '~8 ч · ванна, волосы и завтрак без спешки'}
              </p>
            </div>
          </div>
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
              todayLog.sleepChecked
                ? 'border-sage bg-sage text-[#101712]'
                : 'border-white/20 bg-surface-raised text-transparent'
            }`}
          >
            <Check className="h-4 w-4" strokeWidth={3} />
          </div>
        </button>

        {/* Вода до 2,5 л */}
        <div className="card-contain rounded-2xl border border-white/10 bg-surface p-4 md:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-steel-soft text-steel">
                <Droplets className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-ink">Вода за день</p>
                <p className="font-mono text-xs text-ink-muted tabular-nums">
                  <span className="text-sm font-bold text-ink">{waterLitersText}</span> / 2,50 л (
                  {waterPercent}%)
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {todayLog.waterMl > 0 ? (
                <button
                  type="button"
                  onClick={() => addWater(-250)}
                  aria-label="Убавить 250 мл воды"
                  className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-surface-raised font-mono text-base font-bold text-ink-muted transition-transform duration-100 active:scale-95"
                >
                  −
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => addWater(250)}
                className="flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-steel px-3.5 text-sm font-extrabold text-[#0F1720] transition-transform duration-100 active:scale-95"
              >
                <span>+250 мл</span>
              </button>
            </div>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/8">
            <div
              className={`h-full w-full origin-left rounded-full transition-transform duration-150 ${
                waterPercent >= 100 ? 'bg-sage' : 'bg-steel'
              }`}
              style={{ transform: `scaleX(${waterRatio})` }}
            />
          </div>
        </div>
      </section>

      {/* Короткая карточка выбранного рациона */}
      <section className="card-contain rounded-3xl border border-white/10 bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-soft text-amber-bright">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Рацион на сегодня
                </p>
                <span className="rounded-md bg-white/6 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-bright tabular-nums">
                  {mealsDoneCount}/{mealPlan.meals.length}
                </span>
              </div>
              <p className="truncate text-sm font-bold text-ink">{mealPlan.name}</p>
              <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                {MACRO_TARGETS.kcal} ккал · Б {MACRO_TARGETS.protein}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('nutrition')}
            className="flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-white/12 bg-surface-raised px-3.5 text-xs font-bold text-ink transition-transform duration-100 active:scale-95"
          >
            <span>Открыть</span>
            <ChevronRight className="h-4 w-4 text-amber" />
          </button>
        </div>

        {/* Быстрая подсказка следующего неотмеченного приёма */}
        {(() => {
          const nextMeal = mealPlan.meals.find((m) => !todayLog.mealsDone[m.id]);
          if (!nextMeal) {
            return (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-sage/30 bg-sage-soft px-3 py-2 text-xs font-semibold text-sage">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>Все приёмы пищи на сегодня отмечены!</span>
              </div>
            );
          }
          return (
            <div className="mt-3 rounded-xl border border-white/8 bg-canvas px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-amber-bright">
                  Следующий: {nextMeal.time} · {nextMeal.label}
                </span>
                <span className="font-mono text-ink-muted">{nextMeal.approxMacros}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                {nextMeal.description}
              </p>
            </div>
          );
        })()}
      </section>
    </div>
  );
}
