import {
  BedDouble,
  Check,
  Clock,
  Droplets,
  Dumbbell,
  HeartPulse,
  Moon,
  NotebookPen,
  Pill,
  UtensilsCrossed,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { getExerciseById } from '../../data/exercises';
import { calculateDailyNutritionTotals, MEAL_PLANS } from '../../data/nutrition';
import { WORKOUT_PLANS } from '../../data/workouts';
import { ModalDialog } from '../../design-system/ModalDialog';
import type { CalendarDayStatus, CompletedWorkoutLog } from '../../types/app';
import { formatDateKeyLong } from '../../utils/dates';

interface DayDetailModalProps {
  dateKey: string | null;
  status: CalendarDayStatus;
  workouts: CompletedWorkoutLog[];
  onClose: () => void;
}

const STATUS_META: Record<
  CalendarDayStatus,
  { label: string; badgeClass: string; icon: typeof Dumbbell }
> = {
  full: {
    label: 'Полная тренировка',
    badgeClass: 'bg-sage-soft text-sage',
    icon: Dumbbell,
  },
  quick: {
    label: 'План Б / Вкатывание',
    badgeClass: 'bg-accent-soft text-accent-bright',
    icon: Zap,
  },
  sick: {
    label: 'Пауза · серия сохранена',
    badgeClass: 'bg-steel-soft text-steel',
    icon: HeartPulse,
  },
  rest: {
    label: 'День отдыха',
    badgeClass: 'bg-surface-raised text-ink-muted',
    icon: BedDouble,
  },
  none: {
    label: 'Без тренировки',
    badgeClass: 'bg-surface-raised text-ink-subtle',
    icon: BedDouble,
  },
};

export function DayDetailModal({ dateKey, status, workouts, onClose }: DayDetailModalProps) {
  const { state, setDayNote } = useApp();

  // Сохраняем последний валидный ключ, чтобы во время exit-анимации шторки контент не пропадал резко
  const lastDateKeyRef = useRef<string | null>(dateKey);
  const lastStatusRef = useRef<CalendarDayStatus>(status);
  const lastWorkoutsRef = useRef<CompletedWorkoutLog[]>(workouts);
  if (dateKey) {
    lastDateKeyRef.current = dateKey;
    lastStatusRef.current = status;
    lastWorkoutsRef.current = workouts;
  }

  const activeDateKey = dateKey ?? lastDateKeyRef.current;
  const activeStatus = dateKey ? status : lastStatusRef.current;
  const activeWorkouts = dateKey ? workouts : lastWorkoutsRef.current;

  const dailyLog = activeDateKey ? state.dailyLogs[activeDateKey] : undefined;

  const [noteDraft, setNoteDraft] = useState(dailyLog?.note ?? '');
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setNoteDraft(dailyLog?.note ?? '');
    setSavedToast(false);
  }, [activeDateKey, dailyLog?.note]);

  const meta = STATUS_META[activeStatus];
  const StatusIcon = meta.icon;

  const nutritionTotals = dailyLog
    ? calculateDailyNutritionTotals(
        dailyLog.selectedMealPlanId,
        dailyLog.mealsDone,
        dailyLog.cafeteriaEntries,
        dailyLog.freeFoodEntries,
      )
    : null;
  const mealPlan = dailyLog
    ? (MEAL_PLANS[dailyLog.selectedMealPlanId] ?? MEAL_PLANS.classic)
    : null;

  const handleSaveNote = () => {
    if (!activeDateKey) return;
    setDayNote(activeDateKey, noteDraft.trim());
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  return (
    <ModalDialog
      open={Boolean(dateKey)}
      onClose={onClose}
      title={activeDateKey ? formatDateKeyLong(activeDateKey) : ''}
      subtitle="Сводка дня"
    >
      {activeDateKey && (
        <div className="space-y-4">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${meta.badgeClass}`}
          >
            <StatusIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{meta.label}</span>
          </div>

          {/* Тренировки за день */}
          {activeWorkouts.length > 0 && (
            <section className="space-y-2.5">
              {activeWorkouts.map((w) => {
                const plan = WORKOUT_PLANS[w.workoutId];
                const exerciseEntries = Object.entries(w.exercises).filter(([, sets]) =>
                  sets.some((s) => s.completed),
                );

                return (
                  <div key={w.id} className="rounded-2xl bg-surface-raised/65 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-ink">
                        {plan?.title ?? w.workoutId}
                      </h3>
                      <div className="flex items-center gap-2 font-mono text-[11px] text-ink-muted tabular-nums">
                        {w.durationMinutes && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {w.durationMinutes} мин
                          </span>
                        )}
                        <span>{w.totalSetsDone} подх.</span>
                      </div>
                    </div>

                    {exerciseEntries.length > 0 && (
                      <ul className="mt-2.5 divide-y divide-line border-t border-line pt-1">
                        {exerciseEntries.map(([exId, sets]) => {
                          const completed = sets.filter((s) => s.completed);
                          const ex = getExerciseById(exId, state.customExercises);
                          const isTimed = Boolean(ex?.isTimed);
                          const load = completed[0]?.load;
                          return (
                            <li key={exId} className="py-1.5 text-xs">
                              <div className="flex items-start justify-between gap-2">
                                <span className="min-w-0 font-semibold text-ink">
                                  {ex?.name ?? exId}
                                </span>
                                <span className="shrink-0 font-mono font-bold text-accent-bright tabular-nums">
                                  {completed
                                    .map((s) => `${s.reps}${isTimed ? 'с' : ''}`)
                                    .join(' / ')}
                                </span>
                              </div>
                              {load && <p className="text-[11px] text-ink-subtle">{load}</p>}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {/* Питание, столовая и свободная еда */}
          <section className="rounded-2xl bg-surface-raised/65 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-ink">
                <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-accent-bright" />
                Питание
              </span>
              {nutritionTotals && (
                <span className="font-mono text-xs font-bold whitespace-nowrap text-accent-bright tabular-nums">
                  {nutritionTotals.kcal} ккал · Б {nutritionTotals.protein} г
                </span>
              )}
            </div>

            {dailyLog && mealPlan ? (
              <div className="mt-2 space-y-2.5 text-xs">
                <p className="text-ink-muted">
                  {mealPlan.shortName} · приёмы {nutritionTotals?.mealsCount ?? 0}/
                  {nutritionTotals?.totalMeals ?? 0}
                  {nutritionTotals
                    ? ` · Ж ${nutritionTotals.fat} · У ${nutritionTotals.carbs}`
                    : ''}
                </p>

                {dailyLog.freeFoodEntries.length > 0 && (
                  <div className="border-t border-line pt-2">
                    <p className="text-[11px] font-bold text-ink-subtle">Вне плана</p>
                    <ul className="mt-1 space-y-1">
                      {dailyLog.freeFoodEntries.map((item) => (
                        <li
                          key={item.id}
                          className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-ink"
                        >
                          <span className="min-w-0 font-medium">
                            {item.name}{' '}
                            <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
                              ({item.unitSummary ?? `${item.grams} ${item.isLiquid ? 'мл' : 'г'}`})
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-[11px] whitespace-nowrap text-ink-muted tabular-nums">
                            {item.kcal} ккал · Б {item.protein}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {dailyLog.cafeteriaEntries.length > 0 && (
                  <div className="border-t border-line pt-2">
                    <p className="text-[11px] font-bold text-ink-subtle">Столовая</p>
                    <ul className="mt-1 space-y-1">
                      {dailyLog.cafeteriaEntries.map((c) => (
                        <li
                          key={c.id}
                          className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-ink"
                        >
                          <span className="min-w-0 font-medium">
                            {c.name}{' '}
                            <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
                              ({c.grams} г)
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-[11px] whitespace-nowrap text-ink-muted tabular-nums">
                            {c.kcal} ккал · Б {c.protein}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-ink-subtle">Записей нет</p>
            )}
          </section>

          {/* Вода, креатин, сон — через вертикальные hairlines */}
          <section className="grid grid-cols-3 divide-x divide-line rounded-2xl bg-surface-raised/65 py-3 text-center">
            <div className="px-1">
              <Droplets className="mx-auto h-4 w-4 text-water" />
              <p className="mt-1 font-mono text-xs font-extrabold text-ink tabular-nums">
                {dailyLog ? `${(dailyLog.waterMl / 1000).toFixed(2).replace('.', ',')} л` : '0 л'}
              </p>
              <p className="text-[10px] text-ink-subtle">Вода</p>
            </div>
            <div className="px-1">
              <Pill className="mx-auto h-4 w-4 text-creatine-bright" />
              <p className="mt-1 text-xs font-extrabold text-ink">
                {dailyLog?.creatineDone ? 'Выпит' : '—'}
              </p>
              <p className="text-[10px] text-ink-subtle">Креатин</p>
            </div>
            <div className="px-1">
              <Moon className="mx-auto h-4 w-4 text-sleep-bright" />
              <p className="mt-1 text-xs font-extrabold text-ink">
                {dailyLog?.sleepChecked ? 'В режиме' : '—'}
              </p>
              <p className="text-[10px] text-ink-subtle">Сон</p>
            </div>
          </section>

          {/* Личная заметка за день */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="day-detail-note"
                className="flex items-center gap-1.5 text-xs font-bold text-ink-muted"
              >
                <NotebookPen className="h-3.5 w-3.5 text-ink-subtle" />
                Заметка
              </label>
              {savedToast && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sage">
                  <Check className="h-3 w-3" /> Сохранено
                </span>
              )}
            </div>
            <textarea
              id="day-detail-note"
              rows={2}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Самочувствие, сон, запас в подходах..."
              className="w-full resize-none rounded-2xl bg-surface-raised px-3.5 py-2.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
            />
            <button
              type="button"
              onClick={handleSaveNote}
              className="btn-primary flex min-h-11 w-full items-center justify-center rounded-2xl bg-accent px-4 text-xs font-extrabold text-accent-on"
            >
              Сохранить
            </button>
          </section>
        </div>
      )}
    </ModalDialog>
  );
}
