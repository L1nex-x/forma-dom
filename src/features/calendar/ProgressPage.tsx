import {
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Info,
  Plus,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { WORKOUT_PLANS } from '../../data/workouts';
import type { CalendarDayStatus, CompletedWorkoutLog } from '../../types/app';
import {
  calculateWeekStreak,
  daysBetween,
  formatMonthYear,
  formatShortDate,
  toDateKey,
} from '../../utils/dates';
import { getCalendarDayStatus } from '../../utils/workoutStats';
import { DayDetailModal } from './DayDetailModal';
import { WeightChart } from './WeightChart';

const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function ProgressPage() {
  const { state, todayKey, addWeightEntry, removeWeightEntry } = useApp();

  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const [weightInput, setWeightInput] = useState('');
  const [weightNote, setWeightNote] = useState('');

  const weekStreak = useMemo(
    () => calculateWeekStreak(state.workoutHistory, state.sickMode),
    [state.workoutHistory, state.sickMode],
  );

  // Карта тренировок по датам
  const workoutsByDate = useMemo(() => {
    const map = new Map<string, CompletedWorkoutLog[]>();
    for (const log of state.workoutHistory) {
      const list = map.get(log.dateKey) ?? [];
      list.push(log);
      map.set(log.dateKey, list);
    }
    return map;
  }, [state.workoutHistory]);

  // Построение сетки месяца (понедельник — первый день)
  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: {
      key: string;
      day: number | null;
      dateKey: string | null;
      status: CalendarDayStatus;
      hasExtraInfo: boolean;
    }[] = [];

    for (let i = 0; i < startOffset; i += 1) {
      cells.push({
        key: `pad-${viewYear}-${viewMonth}-${i}`,
        day: null,
        dateKey: null,
        status: 'none',
        hasExtraInfo: false,
      });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateKey = toDateKey(new Date(viewYear, viewMonth, day));
      const logs = workoutsByDate.get(dateKey) ?? [];
      const status = getCalendarDayStatus(dateKey, todayKey, logs, state);
      const dayLog = state.dailyLogs[dateKey];
      const hasExtraInfo = Boolean(
        dayLog?.note?.trim() || (dayLog?.cafeteriaEntries?.length ?? 0) > 0,
      );
      cells.push({ key: dateKey, day, dateKey, status, hasExtraInfo });
    }

    return cells;
  }, [viewYear, viewMonth, workoutsByDate, todayKey, state]);

  const sortedWeights = useMemo(
    () => [...state.weightEntries].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [state.weightEntries],
  );
  const latestWeight = sortedWeights[sortedWeights.length - 1];
  const firstWeight = sortedWeights[0];
  const weightDelta =
    latestWeight && firstWeight ? Math.round((latestWeight.kg - firstWeight.kg) * 10) / 10 : 0;

  // Автоподсказка при плато 14+ дней
  const isWeightPlateau = useMemo(() => {
    if (sortedWeights.length < 2) return false;
    const last = sortedWeights[sortedWeights.length - 1];
    const twoWeeksAgoEntry = [...sortedWeights]
      .reverse()
      .find((e) => daysBetween(e.dateKey, last.dateKey) >= 14);
    if (!twoWeeksAgoEntry) return false;
    return last.kg - twoWeeksAgoEntry.kg < 0.2;
  }, [sortedWeights]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleAddWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseFloat(weightInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 30 || parsed > 160) return;
    addWeightEntry(parsed, todayKey, weightNote);
    setWeightInput('');
    setWeightNote('');
  };

  const selectedWorkouts = selectedDateKey ? (workoutsByDate.get(selectedDateKey) ?? []) : [];
  const selectedStatus: CalendarDayStatus = selectedDateKey
    ? getCalendarDayStatus(selectedDateKey, todayKey, selectedWorkouts, state)
    : 'none';

  return (
    <div className="app-stack pb-6">
      {/* Верхние KPI */}
      <section className="grid grid-cols-3 gap-2">
        <div className="card-contain rounded-2xl border border-line bg-surface p-3 text-center">
          {state.sickMode.active ? (
            <ShieldCheck className="mx-auto h-4 w-4 text-steel" />
          ) : (
            <Flame className="mx-auto h-4 w-4 text-accent-bright" />
          )}
          <p className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">{weekStreak}</p>
          <p className="text-[11px] text-ink-muted">
            {state.sickMode.active ? 'на паузе' : 'нед. подряд'}
          </p>
        </div>

        <div className="card-contain rounded-2xl border border-line bg-surface p-3 text-center">
          <Dumbbell className="mx-auto h-4 w-4 text-sage" />
          <p className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">
            {state.workoutHistory.length}
          </p>
          <p className="text-[11px] text-ink-muted">тренировок</p>
        </div>

        <div className="card-contain rounded-2xl border border-line bg-surface p-3 text-center">
          <Scale className="mx-auto h-4 w-4 text-steel" />
          <p className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">
            {latestWeight ? latestWeight.kg.toFixed(1).replace('.', ',') : '58,5'}
          </p>
          <p className="text-[11px] text-ink-muted">
            {weightDelta !== 0
              ? `${weightDelta > 0 ? '+' : ''}${weightDelta.toFixed(1).replace('.', ',')} кг`
              : 'кг · цель 62–64'}
          </p>
        </div>
      </section>

      {/* Автоматический интерактивный календарь */}
      <section className="card-contain card-pad rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface-raised text-ink active:scale-[0.95]"
            aria-label="Предыдущий месяц"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <h2 className="text-sm font-bold text-ink">{formatMonthYear(viewYear, viewMonth)}</h2>
          <button
            type="button"
            onClick={handleNextMonth}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface-raised text-ink active:scale-[0.95]"
            aria-label="Следующий месяц"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Дни недели */}
        <div className="mt-3 grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS_SHORT.map((d) => (
            <span key={d} className="text-[11px] font-semibold text-ink-subtle">
              {d}
            </span>
          ))}
        </div>

        {/* Сетка дат */}
        <div className="mt-1.5 grid grid-cols-7 gap-1">
          {calendarCells.map((cell) => {
            if (!cell.day || !cell.dateKey) {
              return <span key={cell.key} className="h-10" />;
            }

            const isToday = cell.dateKey === todayKey;
            let cellStyle = 'border-transparent bg-surface-raised/45 text-ink-muted hover:text-ink';
            let dotColor = '';

            if (cell.status === 'full') {
              cellStyle = 'border-sage/45 bg-sage-soft text-sage font-bold';
              dotColor = 'bg-sage';
            } else if (cell.status === 'quick') {
              cellStyle = 'border-accent/45 bg-accent-soft text-accent-bright font-bold';
              dotColor = 'bg-accent';
            } else if (cell.status === 'sick') {
              cellStyle = 'border-steel/45 bg-steel-soft text-steel font-bold';
              dotColor = 'bg-steel';
            } else if (cell.status === 'rest') {
              cellStyle = 'border-line bg-surface-raised/80 text-ink-subtle';
              dotColor = 'bg-ink-subtle/50';
            }

            return (
              <button
                key={cell.key}
                type="button"
                onClick={() => setSelectedDateKey(cell.dateKey)}
                className={`relative flex h-10 flex-col items-center justify-center rounded-xl border font-mono text-xs tabular-nums transition-transform duration-100 active:scale-[0.94] ${cellStyle} ${
                  isToday ? 'ring-1 ring-accent' : ''
                }`}
                aria-label={`${cell.day} — открыть сводку дня`}
              >
                <span>{cell.day}</span>
                {dotColor && <span className={`mt-0.5 h-1 w-1 rounded-full ${dotColor}`} />}
                {cell.hasExtraInfo && (
                  <span
                    className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-accent-bright"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Легенда статусов */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-2.5 text-[11px] text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sage" /> Полная
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-accent" /> План Б / Вкат.
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-steel" /> Болел / Пауза
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-ink-subtle/60" /> Отдых
          </span>
        </div>
        <p className="mt-1.5 text-[11px] text-ink-subtle">
          Нажми на любую дату, чтобы посмотреть подходы, столовую и добавить заметку.
        </p>
      </section>

      {/* Трекер веса */}
      <section className="card-contain card-pad space-y-3 rounded-2xl border border-line bg-surface">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-ink">Динамика веса</h2>
            <p className="text-[11px] text-ink-muted">
              Взвешивание в воскресенье утром натощак · ориентир +0,3–0,4 кг/нед
            </p>
          </div>
        </div>

        <WeightChart entries={sortedWeights} />

        {isWeightPlateau && (
          <div className="flex items-start gap-2 rounded-xl border border-accent/40 bg-accent-soft px-3 py-2 text-xs text-ink">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright" />
            <p className="leading-snug">
              Вес почти не растёт 2 недели — добавь +200–250 ккал в день (например, горсть арахиса
              или дополнительный бутерброд с сыром).
            </p>
          </div>
        )}

        <form onSubmit={handleAddWeight} className="space-y-2">
          <div className="flex gap-1.5">
            <input
              type="text"
              inputMode="decimal"
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              placeholder="Вес, кг (напр. 59.2)"
              className="min-h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface-raised px-3 font-mono text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              className="flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-accent px-3.5 text-xs font-bold text-accent-on active:scale-[0.97]"
            >
              <Plus className="h-3.5 w-3.5" />
              Записать
            </button>
          </div>
          <input
            type="text"
            value={weightNote}
            onChange={(e) => setWeightNote(e.target.value)}
            placeholder="Комментарий (необязательно)"
            className="min-h-9 w-full rounded-xl border border-line bg-surface-raised px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
        </form>

        {/* Последние замеры */}
        <ul className="space-y-1.5 border-t border-line pt-2.5">
          {[...sortedWeights]
            .reverse()
            .slice(0, 6)
            .map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-raised/50 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold text-ink tabular-nums">
                    {entry.kg.toFixed(1).replace('.', ',')} кг
                  </span>
                  <span className="ml-2 text-ink-subtle">{formatShortDate(entry.dateKey)}</span>
                  {entry.note && <span className="ml-2 text-ink-muted">· {entry.note}</span>}
                </div>
                {sortedWeights.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeWeightEntry(entry.id)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-subtle hover:text-terracotta"
                    aria-label="Удалить замер веса"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
        </ul>
      </section>

      {/* Последние завершённые тренировки */}
      <section className="card-contain card-pad space-y-2.5 rounded-2xl border border-line bg-surface">
        <h2 className="text-sm font-bold text-ink">Недавние тренировки</h2>
        {state.workoutHistory.length === 0 ? (
          <p className="text-xs text-ink-muted">
            Пока пусто — заверши первую тренировку, и она появится здесь и в календаре.
          </p>
        ) : (
          <ul className="space-y-2">
            {state.workoutHistory.slice(0, 8).map((log) => {
              const plan = WORKOUT_PLANS[log.workoutId];
              return (
                <li key={log.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedDateKey(log.dateKey)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface-raised/55 px-3 py-2.5 text-left transition-transform duration-100 hover:border-line-strong active:scale-[0.99]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-ink">
                          {plan?.title ?? log.workoutId}
                        </span>
                        {log.isPlanB && (
                          <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-accent-bright">
                            План Б
                          </span>
                        )}
                        {log.isRampUp && (
                          <span className="rounded bg-steel-soft px-1.5 py-0.5 text-[10px] font-bold text-steel">
                            Вкатывание
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-ink-subtle tabular-nums">
                        {formatShortDate(log.dateKey)}
                        {log.durationMinutes ? ` · ${log.durationMinutes} мин` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-bold text-sage tabular-nums">
                      {log.totalSetsDone} подх.
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Карточка подробного дня */}
      <DayDetailModal
        dateKey={selectedDateKey}
        status={selectedStatus}
        workouts={selectedWorkouts}
        onClose={() => setSelectedDateKey(null)}
      />
    </div>
  );
}
