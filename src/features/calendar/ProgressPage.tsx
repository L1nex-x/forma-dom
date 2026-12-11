import {
  CalendarDays,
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
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { SegmentedControl, type SegmentOption } from '../../design-system/SegmentedControl';
import type { CalendarDayStatus, CompletedWorkoutLog } from '../../types/app';
import {
  calculateWeekStreak,
  daysBetween,
  formatMonthYear,
  formatShortDate,
  toDateKey,
} from '../../utils/dates';
import { getCalendarDayStatus } from '../../utils/workoutStats';
import { BodyMeasurementsCard } from './BodyMeasurementsCard';
import { DayDetailModal } from './DayDetailModal';
import { ProfilePassportCard } from './ProfilePassportCard';
import { WeightChart } from './WeightChart';

interface ProgressPageProps {
  onOpenProfileSettings: () => void;
}

type ProgressTab = 'calendar' | 'body';

const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const PROGRESS_TABS: SegmentOption<ProgressTab>[] = [
  { id: 'calendar', label: 'Календарь', icon: CalendarDays },
  { id: 'body', label: 'Вес и замеры', icon: Scale },
];

/**
 * Экран «Прогресс и Календарь» v3.0 (Flighty + WHOOP + Apple Health + Gentler Streak):
 * full-bleed паспорт формы, мгновенно читаемый календарь-сетка и интерактивный сплайн веса.
 */
export function ProgressPage({ onOpenProfileSettings }: ProgressPageProps) {
  const { state, todayKey, addWeightEntry, removeWeightEntry } = useApp();

  const now = new Date();
  const [subTab, setSubTab] = useState<ProgressTab>('calendar');
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const [weightInput, setWeightInput] = useState('');
  const [weightNote, setWeightNote] = useState('');

  const weekStreak = useMemo(
    () => calculateWeekStreak(state.workoutHistory, state.sickMode),
    [state.workoutHistory, state.sickMode],
  );

  const workoutsByDate = useMemo(() => {
    const map = new Map<string, CompletedWorkoutLog[]>();
    for (const log of state.workoutHistory) {
      const list = map.get(log.dateKey) ?? [];
      list.push(log);
      map.set(log.dateKey, list);
    }
    return map;
  }, [state.workoutHistory]);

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
  const currentWeightKg = latestWeight ? latestWeight.kg : state.profile.startWeightKg;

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

  const handleAddWeight = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = Number.parseFloat(weightInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 30 || parsed > 160) return;
    addWeightEntry(parsed, todayKey, weightNote);
    setWeightInput('');
    setWeightNote('');
    emitParticlesFromEvent(
      { currentTarget: e.currentTarget.querySelector('button[type="submit"]') },
      'setDone',
    );
  };

  const selectedWorkouts = selectedDateKey ? (workoutsByDate.get(selectedDateKey) ?? []) : [];
  const selectedStatus: CalendarDayStatus = selectedDateKey
    ? getCalendarDayStatus(selectedDateKey, todayKey, selectedWorkouts, state)
    : 'none';

  return (
    <div className="pb-6">
      {/* 1. Full-bleed Паспорт формы «Точка А → Цель» */}
      <ProfilePassportCard
        profile={state.profile}
        currentWeightKg={currentWeightKg}
        onEditProfile={onOpenProfileSettings}
      />

      {/* Компактная строка ритма: Серия недель + Всего тренировок */}
      <section className="grid grid-cols-2 gap-3">
        <div className="flex items-center gap-3 rounded-[22px] bg-surface p-3.5">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
              state.sickMode.active
                ? 'bg-steel-soft text-steel'
                : 'bg-accent-soft text-accent-bright'
            }`}
          >
            {state.sickMode.active ? (
              <ShieldCheck className="h-5 w-5" />
            ) : (
              <Flame className="h-5 w-5" />
            )}
          </span>
          <div className="min-w-0">
            <p className="font-mono text-2xl leading-none font-extrabold text-ink tabular-nums">
              {weekStreak}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-ink-muted">
              {state.sickMode.active ? 'серия на паузе' : 'нед. подряд'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-[22px] bg-surface p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sage-soft text-sage">
            <Dumbbell className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-2xl leading-none font-extrabold text-ink tabular-nums">
              {state.workoutHistory.length}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-ink-muted">тренировок</p>
          </div>
        </div>
      </section>

      {/* Скользящий переключатель подразделов */}
      <div className="mt-4">
        <SegmentedControl
          options={PROGRESS_TABS}
          value={subTab}
          onChange={setSubTab}
          ariaLabel="Разделы прогресса"
        />
      </div>

      {/* ==================== ВКЛАДКА 1: КАЛЕНДАРЬ (Streaks / Gentler Streak) ==================== */}
      {subTab === 'calendar' && (
        <div className="mt-5 space-y-6">
          <section className="card-contain">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-extrabold text-ink">
                {formatMonthYear(viewYear, viewMonth)}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink active:scale-[0.92]"
                  aria-label="Предыдущий месяц"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink active:scale-[0.92]"
                  aria-label="Следующий месяц"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS_SHORT.map((d) => (
                <span key={d} className="text-[11px] font-bold text-ink-subtle">
                  {d}
                </span>
              ))}
            </div>

            <div className="mt-2 grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell) => {
                if (!cell.day || !cell.dateKey) {
                  return <span key={cell.key} className="h-11" />;
                }

                const isToday = cell.dateKey === todayKey;
                let cellStyle = 'bg-surface/65 text-ink-muted hover:text-ink';
                let dotColor = '';

                if (cell.status === 'full') {
                  cellStyle = 'bg-sage text-sage-on font-extrabold';
                } else if (cell.status === 'quick') {
                  cellStyle =
                    'bg-accent-soft text-accent-bright font-extrabold ring-1 ring-accent/55';
                } else if (cell.status === 'sick') {
                  cellStyle = 'bg-steel-soft text-steel font-extrabold';
                } else if (cell.status === 'rest') {
                  cellStyle = 'bg-surface/40 text-ink-subtle';
                  dotColor = 'bg-ink-subtle/45';
                }

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => setSelectedDateKey(cell.dateKey)}
                    className={`relative flex h-11 flex-col items-center justify-center rounded-full font-mono text-xs tabular-nums transition-transform duration-100 active:scale-[0.9] ${cellStyle} ${
                      isToday ? 'ring-2 ring-ink' : ''
                    }`}
                    aria-label={`${cell.day} — открыть сводку дня`}
                  >
                    <span>{cell.day}</span>
                    {dotColor && <span className={`mt-0.5 h-1 w-1 rounded-full ${dotColor}`} />}
                    {cell.hasExtraInfo && (
                      <span
                        className="absolute top-1.5 right-2 h-1.5 w-1.5 rounded-full bg-accent-bright"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-[11px] font-semibold text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-sage" /> Полная
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-accent" /> План Б / Вкат.
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-steel" /> Пауза
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-ink-subtle/50" /> Отдых
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-ink-subtle">
              Нажми на любую дату, чтобы открыть дневник подходов, столовой и заметок.
            </p>
          </section>

          {/* Недавние тренировки — чистый список через hairlines */}
          <section className="card-contain border-t border-line pt-5">
            <h2 className="font-display text-lg font-extrabold text-ink">Недавние тренировки</h2>
            {state.workoutHistory.length === 0 ? (
              <p className="mt-2.5 text-xs text-ink-muted">
                Пока пусто — заверши первую тренировку, и она сразу появится здесь и в календаре.
              </p>
            ) : (
              <ul className="mt-2.5 divide-y divide-line">
                {state.workoutHistory.slice(0, 8).map((log) => {
                  const plan = WORKOUT_PLANS[log.workoutId];
                  return (
                    <li key={log.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedDateKey(log.dateKey)}
                        className="flex w-full items-center justify-between gap-2 py-3 text-left transition-transform duration-100 active:scale-[0.985]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[14px] font-bold text-ink">
                              {plan?.title ?? log.workoutId}
                            </span>
                            {log.isPlanB && (
                              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-bright">
                                План Б
                              </span>
                            )}
                            {log.isRampUp && (
                              <span className="rounded-full bg-steel-soft px-2 py-0.5 text-[10px] font-bold text-steel">
                                Вкатывание
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-ink-subtle tabular-nums">
                            {formatShortDate(log.dateKey)}
                            {log.durationMinutes ? ` · ${log.durationMinutes} мин` : ''}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-xs font-extrabold text-sage tabular-nums">
                          {log.totalSetsDone} подх.
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* ==================== ВКЛАДКА 2: ДИНАМИКА ВЕСА И ЗАМЕРЫ (Apple Health / WHOOP) ==================== */}
      {subTab === 'body' && (
        <div className="mt-5 space-y-6">
          <section className="card-contain space-y-4">
            <div>
              <h2 className="font-display text-xl font-extrabold text-ink">Динамика веса</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Воскресное утро натощак · ориентир {state.profile.weeklyRateLabel}
              </p>
            </div>

            <WeightChart
              entries={sortedWeights}
              startWeightKg={state.profile.startWeightKg}
              targetMin={state.profile.targetWeightMin}
              targetMax={state.profile.targetWeightMax}
              vibrationEnabled={state.vibrationEnabled}
            />

            {isWeightPlateau && (
              <div className="flex items-start gap-2.5 rounded-2xl bg-accent-soft px-4 py-3 text-xs text-ink">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright" />
                <p className="leading-snug">
                  Вес почти не растёт 2 недели — добавь +200–250 ккал в день (горсть арахиса или
                  дополнительный горячий бутерброд с сыром).
                </p>
              </div>
            )}

            <form onSubmit={handleAddWeight} className="space-y-2 pt-1">
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  placeholder="Вес, кг (напр. 59.2)"
                  className="min-h-12 min-w-0 flex-1 rounded-2xl bg-surface px-4 font-mono text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <button
                  type="submit"
                  className="btn-tactile btn-tactile-accent flex min-h-12 shrink-0 items-center gap-1.5 rounded-2xl bg-accent px-4 text-xs font-extrabold text-accent-on"
                >
                  <Plus className="h-4 w-4" />
                  Записать
                </button>
              </div>
              <input
                type="text"
                value={weightNote}
                onChange={(e) => setWeightNote(e.target.value)}
                placeholder="Короткая заметка (необязательно)"
                className="min-h-10 w-full rounded-2xl bg-surface px-4 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </form>

            {/* Список замеров через hairlines */}
            <ul className="divide-y divide-line border-t border-line pt-1">
              {[...sortedWeights]
                .reverse()
                .slice(0, 6)
                .map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-sm font-extrabold text-ink tabular-nums">
                        {entry.kg.toFixed(1).replace('.', ',')} кг
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-ink-subtle">
                        {formatShortDate(entry.dateKey)}
                      </span>
                      {entry.note && <span className="ml-2 text-ink-muted">· {entry.note}</span>}
                    </div>
                    {sortedWeights.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeWeightEntry(entry.id)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-subtle hover:text-terracotta"
                        aria-label="Удалить замер веса"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                ))}
            </ul>
          </section>

          {/* Опциональные замеры тела в см */}
          <div className="border-t border-line pt-4">
            <BodyMeasurementsCard />
          </div>
        </div>
      )}

      {/* Шторка подробного дня */}
      <DayDetailModal
        dateKey={selectedDateKey}
        status={selectedStatus}
        workouts={selectedWorkouts}
        onClose={() => setSelectedDateKey(null)}
      />
    </div>
  );
}
