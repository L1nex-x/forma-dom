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
import { useEffect, useState } from 'react';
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
    badgeClass: 'border-sage/40 bg-sage-soft text-sage',
    icon: Dumbbell,
  },
  quick: {
    label: 'Быстрая тренировка / Вкатывание',
    badgeClass: 'border-accent/40 bg-accent-soft text-accent-bright',
    icon: Zap,
  },
  sick: {
    label: 'Болел / Пауза (серия заморожена)',
    badgeClass: 'border-steel/40 bg-steel-soft text-steel',
    icon: HeartPulse,
  },
  rest: {
    label: 'Плановый день отдыха',
    badgeClass: 'border-line-strong bg-surface-raised text-ink-muted',
    icon: BedDouble,
  },
  none: {
    label: 'Без отмеченной тренировки',
    badgeClass: 'border-line bg-surface-raised text-ink-subtle',
    icon: BedDouble,
  },
};

export function DayDetailModal({ dateKey, status, workouts, onClose }: DayDetailModalProps) {
  const { state, setDayNote } = useApp();
  const dailyLog = dateKey ? state.dailyLogs[dateKey] : undefined;

  const [noteDraft, setNoteDraft] = useState(dailyLog?.note ?? '');
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setNoteDraft(dailyLog?.note ?? '');
    setSavedToast(false);
  }, [dateKey, dailyLog?.note]);

  if (!dateKey) return null;

  const meta = STATUS_META[status];
  const StatusIcon = meta.icon;

  const nutritionTotals = dailyLog
    ? calculateDailyNutritionTotals(
        dailyLog.selectedMealPlanId,
        dailyLog.mealsDone,
        dailyLog.cafeteriaEntries,
      )
    : null;
  const mealPlan = dailyLog
    ? (MEAL_PLANS[dailyLog.selectedMealPlanId] ?? MEAL_PLANS.classic)
    : null;

  const handleSaveNote = () => {
    setDayNote(dateKey, noteDraft.trim());
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  return (
    <ModalDialog
      open={Boolean(dateKey)}
      onClose={onClose}
      title={formatDateKeyLong(dateKey)}
      subtitle="Сводка дня"
    >
      <div className="space-y-3.5">
        {/* Статус дня */}
        <div
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${meta.badgeClass}`}
        >
          <StatusIcon className="h-3.5 w-3.5 shrink-0" />
          <span>{meta.label}</span>
        </div>

        {/* Тренировки за день */}
        {workouts.length > 0 && (
          <section className="space-y-2.5">
            {workouts.map((w) => {
              const plan = WORKOUT_PLANS[w.workoutId];
              const exerciseEntries = Object.entries(w.exercises).filter(([, sets]) =>
                sets.some((s) => s.completed),
              );

              return (
                <div
                  key={w.id}
                  className="rounded-2xl border border-line bg-surface-raised/60 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-ink">{plan?.title ?? w.workoutId}</h3>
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
                    <ul className="mt-2.5 space-y-2 border-t border-line pt-2.5">
                      {exerciseEntries.map(([exId, sets]) => {
                        const completed = sets.filter((s) => s.completed);
                        const ex = getExerciseById(exId, state.customExercises);
                        const isTimed = Boolean(ex?.isTimed);
                        const load = completed[0]?.load;
                        return (
                          <li key={exId} className="text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <span className="min-w-0 font-semibold text-ink">
                                {ex?.name ?? exId}
                              </span>
                              <span className="shrink-0 font-mono font-bold text-accent-bright tabular-nums">
                                {completed.map((s) => `${s.reps}${isTimed ? 'с' : ''}`).join(' / ')}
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

        {/* Питание и столовая */}
        <section className="rounded-2xl border border-line bg-surface-raised/60 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
              <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-accent-bright" />
              Питание и столовая
            </span>
            {nutritionTotals && (
              <span className="whitespace-nowrap font-mono text-xs font-bold text-accent-bright tabular-nums">
                ~{nutritionTotals.kcal} ккал · {nutritionTotals.protein} г Б
              </span>
            )}
          </div>

          {dailyLog && mealPlan ? (
            <div className="mt-2 space-y-2 text-xs">
              <p className="text-ink-muted">
                Рацион: <span className="font-semibold text-ink">{mealPlan.shortName}</span> ·{' '}
                отмечено {nutritionTotals?.mealsCount ?? 0}/{nutritionTotals?.totalMeals ?? 0}{' '}
                приёмов
              </p>

              {dailyLog.cafeteriaEntries.length > 0 && (
                <div className="rounded-xl border border-line bg-surface p-2.5">
                  <p className="text-[11px] font-bold text-ink-subtle uppercase">Столовая</p>
                  <ul className="mt-1.5 space-y-1">
                    {dailyLog.cafeteriaEntries.map((c) => (
                      <li
                        key={c.id}
                        className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs text-ink"
                      >
                        <span className="min-w-0 font-medium">
                          {c.name}{' '}
                          <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
                            ({c.grams} г)
                          </span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-ink-muted tabular-nums">
                          {c.kcal} ккал · {c.protein} г Б
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {dailyLog.cafeteriaFallback && (
                <p className="text-[11px] text-terracotta">
                  В столовой было нелюбимое блюдо — отмечен добор белка дома.
                </p>
              )}
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-ink-subtle">За этот день питание не отмечалось.</p>
          )}
        </section>

        {/* Вода, креатин, сон */}
        <section className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-line bg-surface-raised/60 p-2.5">
            <Droplets className="mx-auto h-4 w-4 text-steel" />
            <p className="mt-1 font-mono text-xs font-bold text-ink tabular-nums">
              {dailyLog ? `${(dailyLog.waterMl / 1000).toFixed(2).replace('.', ',')} л` : '0 л'}
            </p>
            <p className="text-[10px] text-ink-subtle">Вода</p>
          </div>
          <div className="rounded-xl border border-line bg-surface-raised/60 p-2.5">
            <Pill className="mx-auto h-4 w-4 text-accent-bright" />
            <p className="mt-1 text-xs font-bold text-ink">
              {dailyLog?.creatineDone ? 'Выпит' : 'Нет'}
            </p>
            <p className="text-[10px] text-ink-subtle">Креатин</p>
          </div>
          <div className="rounded-xl border border-line bg-surface-raised/60 p-2.5">
            <Moon className="mx-auto h-4 w-4 text-sage" />
            <p className="mt-1 text-xs font-bold text-ink">
              {dailyLog?.sleepChecked ? 'В режиме' : '—'}
            </p>
            <p className="text-[10px] text-ink-subtle">Сон</p>
          </div>
        </section>

        {/* Личная заметка за день */}
        <section className="rounded-2xl border border-line bg-surface-raised/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="day-detail-note"
              className="flex items-center gap-1.5 text-xs font-bold text-ink"
            >
              <NotebookPen className="h-3.5 w-3.5 text-ink-muted" />
              Заметка за день
            </label>
            {savedToast && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sage">
                <Check className="h-3 w-3" /> Сохранено
              </span>
            )}
          </div>
          <textarea
            id="day-detail-note"
            rows={2}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Как прошло самочувствие, сон или тренировка..."
            className="mt-2 w-full resize-none rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSaveNote}
            className="mt-2 flex min-h-9 w-full items-center justify-center rounded-xl bg-accent px-3 text-xs font-bold text-accent-on active:scale-[0.98]"
          >
            Сохранить заметку
          </button>
        </section>
      </div>
    </ModalDialog>
  );
}
