import {
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Plus,
  Scale,
  Snowflake,
  Trash2,
  Zap,
} from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { WeightChart } from '../components/WeightChart';
import { useApp } from '../context/AppContext';
import { WORKOUT_PLANS } from '../data/workouts';
import {
  calculateWeekStreak,
  daysBetween,
  formatMonthYear,
  formatShortDate,
  toDateKey,
} from '../utils/dates';

const WEEK_HEADERS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function ProgressPage() {
  const { state, todayKey, addWeightEntry, deleteWeightEntry } = useApp();

  const sortedWeights = useMemo(
    () => [...state.weightEntries].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [state.weightEntries],
  );

  const latestWeight = sortedWeights[sortedWeights.length - 1]?.kg ?? 58.5;
  const startWeight = sortedWeights[0]?.kg ?? 58.5;
  const totalDelta = Math.round((latestWeight - startWeight) * 10) / 10;

  const [weightInput, setWeightInput] = useState<string>(latestWeight.toFixed(1));
  const [weightDate, setWeightDate] = useState<string>(todayKey);

  // Проверка плато: вес стоит ≥14 дней (прибавка < 0,2 кг за последние 2+ недели)
  const plateauInfo = useMemo(() => {
    if (sortedWeights.length < 2) return null;
    const latest = sortedWeights[sortedWeights.length - 1];
    const olderCandidate = [...sortedWeights]
      .reverse()
      .find((entry) => daysBetween(entry.dateKey, latest.dateKey) >= 14);
    if (!olderCandidate) return null;

    const diff = Math.round((latest.kg - olderCandidate.kg) * 10) / 10;
    const spanDays = daysBetween(olderCandidate.dateKey, latest.dateKey);
    if (diff < 0.2) {
      return { spanDays, diff };
    }
    return null;
  }, [sortedWeights]);

  // Статистика тренировок (с учётом заморозки стрика во время болезни)
  const weekStreak = useMemo(
    () => calculateWeekStreak(state.workoutHistory, state.sickMode),
    [state.sickMode, state.workoutHistory],
  );
  const planBCount = useMemo(
    () => state.workoutHistory.filter((w) => w.isPlanB).length,
    [state.workoutHistory],
  );
  const mainCount = state.workoutHistory.length - planBCount;

  // Календарь месяца
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());

  const historyByDate = useMemo(() => {
    const map = new Map<string, { isPlanB: boolean; title: string }>();
    for (const item of state.workoutHistory) {
      const existing = map.get(item.dateKey);
      // Основная тренировка приоритетнее при отображении цвета дня
      if (!existing || (existing.isPlanB && !item.isPlanB)) {
        map.set(item.dateKey, {
          isPlanB: item.isPlanB,
          title: WORKOUT_PLANS[item.workoutId]?.title ?? item.workoutId,
        });
      }
    }
    return map;
  }, [state.workoutHistory]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    // Смещение: Пн = 0 ... Вс = 6
    const leadingBlanks = (firstDay.getDay() + 6) % 7;
    const cells: ({ kind: 'blank'; id: string } | { kind: 'day'; day: number; dateKey: string })[] =
      [];

    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push({ kind: 'blank', id: `blank-${calYear}-${calMonth}-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        kind: 'day',
        day: d,
        dateKey: toDateKey(new Date(calYear, calMonth, d)),
      });
    }
    return cells;
  }, [calMonth, calYear]);

  const shiftMonth = (delta: number) => {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
  };

  const handleSaveWeight = (e: FormEvent) => {
    e.preventDefault();
    const normalized = Number(weightInput.replace(',', '.'));
    if (!Number.isFinite(normalized) || normalized < 30 || normalized > 200) return;
    addWeightEntry(normalized, weightDate);
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-bright">
          Ориентир: 58,5 → 62–64 кг
        </p>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-ink">Прогресс</h1>
      </div>

      {/* Сводные карточки */}
      <section className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-white/10 bg-surface p-3.5">
          <p className="text-[11px] font-semibold text-ink-muted">Текущий вес</p>
          <p className="mt-1 font-mono text-xl font-extrabold text-ink tabular-nums">
            {latestWeight.toFixed(1)}
            <span className="ml-0.5 text-xs font-semibold text-ink-muted">кг</span>
          </p>
          <p
            className={`mt-0.5 font-mono text-[11px] font-bold tabular-nums ${
              totalDelta > 0 ? 'text-sage' : 'text-ink-muted'
            }`}
          >
            {totalDelta > 0 ? `+${totalDelta.toFixed(1)}` : totalDelta.toFixed(1)} кг от старта
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-surface p-3.5">
          <p className="text-[11px] font-semibold text-ink-muted">Тренировок</p>
          <p className="mt-1 font-mono text-xl font-extrabold text-amber-bright tabular-nums">
            {state.workoutHistory.length}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Осн: {mainCount} · Б: {planBCount}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-surface p-3.5">
          <p className="text-[11px] font-semibold text-ink-muted">Серия недель</p>
          <p
            className={`mt-1 flex items-center gap-1 font-mono text-xl font-extrabold tabular-nums ${
              state.sickMode.active ? 'text-steel' : 'text-sage'
            }`}
          >
            {state.sickMode.active ? (
              <Snowflake className="h-4 w-4" />
            ) : (
              <Flame className="h-4 w-4" />
            )}
            {weekStreak}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            {state.sickMode.active ? 'заморожена' : 'без пропусков'}
          </p>
        </div>
      </section>

      {/* Трекер веса и график */}
      <section className="card-contain space-y-3.5 rounded-3xl border border-white/10 bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-amber" />
            <h2 className="text-base font-extrabold text-ink">Воскресное взвешивание</h2>
          </div>
          <span className="font-mono text-[11px] font-semibold text-ink-muted">
            темп +0,3–0,4 кг/нед
          </span>
        </div>

        <WeightChart entries={sortedWeights} />

        {/* Автоподсказка при застое веса 2 недели */}
        {plateauInfo ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber/40 bg-amber-soft/80 p-3.5 text-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-bright" />
            <div className="space-y-1">
              <p className="font-bold text-amber-bright">
                Вес стоит уже {plateauInfo.spanDays} дн. ({plateauInfo.diff >= 0 ? '+' : ''}
                {plateauInfo.diff} кг)
              </p>
              <p className="leading-relaxed text-ink">
                Пора спокойно добавить +250–300 ккал в день: 1 банан + стакан молока/йогурта или 2
                горячих бутерброда с сыром — и вес снова пойдёт вверх.
              </p>
            </div>
          </div>
        ) : null}

        {/* Форма ввода веса */}
        <form onSubmit={handleSaveWeight} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-ink-muted">Вес утром (кг)</span>
            <input
              type="number"
              step="0.1"
              min="30"
              max="200"
              inputMode="decimal"
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              className="min-h-[46px] rounded-xl border border-white/12 bg-canvas px-3 font-mono text-base font-bold text-ink focus:border-amber focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-ink-muted">Дата замера</span>
            <input
              type="date"
              value={weightDate}
              onChange={(e) => setWeightDate(e.target.value)}
              className="min-h-[46px] rounded-xl border border-white/12 bg-canvas px-3 font-mono text-xs font-semibold text-ink focus:border-amber focus:outline-none"
            />
          </label>

          <div className="flex items-end">
            <button
              type="submit"
              className="flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber px-4 text-sm font-extrabold text-[#14120E] transition-transform duration-100 active:scale-95"
            >
              <Plus className="h-4 w-4" />
              <span>Записать вес</span>
            </button>
          </div>
        </form>

        {/* Последние замеры */}
        <div className="space-y-1.5 pt-1">
          {[...sortedWeights]
            .reverse()
            .slice(0, 6)
            .map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/6 bg-canvas/60 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-ink-muted">{formatShortDate(entry.dateKey)}</span>
                  <span className="font-mono text-sm font-bold text-ink tabular-nums">
                    {entry.kg.toFixed(1)} кг
                  </span>
                  {entry.note ? <span className="text-ink-subtle">· {entry.note}</span> : null}
                </div>
                {sortedWeights.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => deleteWeightEntry(entry.id)}
                    aria-label={`Удалить замер за ${entry.dateKey}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:text-terracotta"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ))}
        </div>
      </section>

      {/* Календарь тренировок */}
      <section className="card-contain space-y-3 rounded-3xl border border-white/10 bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-amber" />
            <h2 className="text-base font-extrabold text-ink">Календарь тренировок</h2>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Предыдущий месяц"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-surface-raised text-ink-muted hover:text-ink"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[116px] text-center text-xs font-bold text-ink">
              {formatMonthYear(calYear, calMonth)}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Следующий месяц"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-surface-raised text-ink-muted hover:text-ink"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Легенда */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber" />
            Основная
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-steel" />
            План Б (15 мин)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-sage" />
            Сегодня
          </span>
        </div>

        {/* Сетка месяца */}
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {WEEK_HEADERS.map((h) => (
            <div key={h} className="py-1 text-[10px] font-bold uppercase text-ink-subtle">
              {h}
            </div>
          ))}
          {calendarCells.map((cell) => {
            if (cell.kind === 'blank') {
              return <div key={cell.id} className="h-9" />;
            }
            const log = historyByDate.get(cell.dateKey);
            const isToday = cell.dateKey === todayKey;
            return (
              <div
                key={cell.dateKey}
                title={log ? log.title : undefined}
                className={`flex h-9 items-center justify-center rounded-xl font-mono text-xs font-bold tabular-nums ${
                  log
                    ? log.isPlanB
                      ? 'bg-steel text-[#0E161E]'
                      : 'bg-amber text-[#14120E]'
                    : 'bg-canvas/60 text-ink-muted'
                } ${isToday ? 'ring-2 ring-sage ring-offset-1 ring-offset-surface' : ''}`}
              >
                {cell.day}
              </div>
            );
          })}
        </div>

        {/* Журнал последних тренировок */}
        <div className="space-y-2 border-t border-white/8 pt-3">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            История выполненных тренировок
          </p>
          {state.workoutHistory.length === 0 ? (
            <p className="rounded-xl border border-white/8 bg-canvas/60 px-3.5 py-3 text-xs text-ink-muted">
              Пока нет завершённых тренировок. Начни тренировку во вкладке «Тренировка» — и здесь
              появится твоя история и серия недель.
            </p>
          ) : (
            state.workoutHistory.slice(0, 8).map((entry) => {
              const plan = WORKOUT_PLANS[entry.workoutId];
              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-canvas/70 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        entry.isPlanB
                          ? 'bg-steel-soft text-steel'
                          : 'bg-amber-soft text-amber-bright'
                      }`}
                    >
                      {entry.isPlanB ? (
                        <Zap className="h-4 w-4" />
                      ) : (
                        <Dumbbell className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink">
                        {plan?.title ?? entry.workoutId}
                      </p>
                      <p className="font-mono text-[11px] text-ink-muted">
                        {formatShortDate(entry.dateKey)} · подходов: {entry.totalSetsDone}
                        {entry.durationMinutes ? ` · ${entry.durationMinutes} мин` : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      entry.isPlanB
                        ? 'bg-steel-soft text-steel'
                        : entry.isRampUp
                          ? 'bg-sage-soft text-sage'
                          : 'bg-amber-soft text-amber-bright'
                    }`}
                  >
                    {entry.isPlanB ? 'План Б' : entry.isRampUp ? 'Вкатывание' : 'Основная'}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
