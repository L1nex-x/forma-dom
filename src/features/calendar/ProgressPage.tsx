import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
  Scale,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { WORKOUT_PLANS } from '../../data/workouts';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { SegmentedControl, type SegmentOption } from '../../design-system/SegmentedControl';
import { getProgressPhotoCount } from '../../storage/photoDb';
import type { CalendarDayStatus, CompletedWorkoutLog } from '../../types/app';
import { computeCalorieCoach } from '../../utils/calorieCoach';
import {
  calculateWeekStreak,
  formatMonthYear,
  formatShortDate,
  toDateKey,
} from '../../utils/dates';
import { computeMilestones } from '../../utils/milestones';
import { computeAnatomyMuscleMap } from '../../utils/muscleMapStats';
import { computeBodyDevelopmentReport } from '../../utils/progressionEngine';
import {
  computeTopExercisePrs,
  computeWeeklyMuscleVolume,
  computeWeeklyRecap,
} from '../../utils/weeklyAnalytics';
import { getCalendarDayStatus } from '../../utils/workoutStats';
import { CalorieCoachBanner } from '../nutrition/CalorieCoachBanner';
import { BodyDevelopmentCard } from './BodyDevelopmentCard';
import { BodyMeasurementsCard } from './BodyMeasurementsCard';
import { DayDetailModal } from './DayDetailModal';
import { MilestonesCard } from './MilestonesCard';
import { MuscleMapCard } from './MuscleMapCard';
import { MuscleVolumeCard } from './MuscleVolumeCard';
import { ProfilePassportCard } from './ProfilePassportCard';
import { ProgressPhotosSheet } from './ProgressPhotosSheet';
import { RecommendationsCard } from './RecommendationsCard';
import { WeeklyRecapCard } from './WeeklyRecapCard';
import { WeeklyReviewSheet } from './WeeklyReviewSheet';
import { WeightChart } from './WeightChart';

interface ProgressPageProps {
  onOpenProfileSettings: () => void;
}

type ProgressTab = 'overview' | 'body' | 'calendar';

const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const PROGRESS_TABS: SegmentOption<ProgressTab>[] = [
  { id: 'overview', label: 'Обзор', icon: BarChart3 },
  { id: 'body', label: 'Динамика', icon: Scale },
  { id: 'calendar', label: 'Календарь', icon: CalendarDays },
];

/**
 * Экран «Прогресс» v4.1 (перекомпоновка WHOOP + Hevy + MacroFactor + Gentler Streak):
 * компактный паспорт формы + 3 сфокусированных раздела:
 * 1) Обзор (Weekly Recap за 7 дней + Карта объёма по 7 мышцам + Личные рекорды PR);
 * 2) Динамика (График веса EWMA + Замеры тела в см);
 * 3) Календарь (Месячная сетка статусов + сводка дня + история тренировок).
 */
export function ProgressPage({ onOpenProfileSettings }: ProgressPageProps) {
  const {
    state,
    todayKey,
    addWeightEntry,
    removeWeightEntry,
    setDeloadActive,
    dismissDeloadSuggestion,
    applyCalorieCoachAdjustment,
    dismissCalorieCoach,
  } = useApp();

  const now = new Date();
  const [subTab, setSubTab] = useState<ProgressTab>('overview');
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [dayModalMounted, setDayModalMounted] = useState(false);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [photosMounted, setPhotosMounted] = useState(false);
  const [photoCount, setPhotoCount] = useState<number>(0);
  const [weeklyReviewOpen, setWeeklyReviewOpen] = useState(false);
  const [weeklyReviewMounted, setWeeklyReviewMounted] = useState(false);

  const [weightInput, setWeightInput] = useState('');
  const [weightNote, setWeightNote] = useState('');
  // Поэтапный mount ниже первого экрана для 0 Long Tasks даже при 4× CPU throttling
  const [belowFoldStage, setBelowFoldStage] = useState(0);

  useEffect(() => {
    const t1 = window.setTimeout(() => setBelowFoldStage(1), 45);
    const t2 = window.setTimeout(() => setBelowFoldStage(2), 130);
    const t3 = window.setTimeout(() => setBelowFoldStage(3), 220);
    const t4 = window.setTimeout(() => setBelowFoldStage(4), 310);
    const t5 = window.setTimeout(() => setBelowFoldStage(5), 400);
    const t6 = window.setTimeout(() => setBelowFoldStage(6), 490);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
      window.clearTimeout(t6);
    };
  }, []);

  // Подсчитываем локальные фото из IndexedDB только при открытии подвкладки «Динамика»
  useEffect(() => {
    if (subTab !== 'body') return;
    let alive = true;
    void getProgressPhotoCount().then((n) => {
      if (alive) setPhotoCount(n);
    });
    return () => {
      alive = false;
    };
  }, [subTab]);

  const s1 = belowFoldStage >= 1;
  const s2 = belowFoldStage >= 2;
  const s3 = belowFoldStage >= 3;
  const s4 = belowFoldStage >= 4;
  const s5 = belowFoldStage >= 5;
  const s6 = belowFoldStage >= 6;

  const weekStreak = useMemo(
    () =>
      subTab === 'overview' && s1 ? calculateWeekStreak(state.workoutHistory, state.sickMode) : 0,
    [subTab, s1, state.workoutHistory, state.sickMode],
  );

  const weeklyRecap = useMemo(
    () => (subTab === 'overview' && s1 ? computeWeeklyRecap(state) : null),
    [subTab, s1, state],
  );

  const anatomyMap = useMemo(
    () =>
      subTab === 'overview' && s2
        ? computeAnatomyMuscleMap(state.workoutHistory, state.customExercises, todayKey)
        : null,
    [subTab, s2, state.workoutHistory, state.customExercises, todayKey],
  );

  const muscleVolume = useMemo(
    () =>
      subTab === 'overview' && s3
        ? computeWeeklyMuscleVolume(state.workoutHistory, state.customExercises, 7)
        : [],
    [subTab, s3, state.workoutHistory, state.customExercises],
  );

  const devReport = useMemo(
    () =>
      subTab === 'overview' && s4
        ? computeBodyDevelopmentReport(state, todayKey, muscleVolume)
        : null,
    [subTab, s4, state, todayKey, muscleVolume],
  );

  const calorieCoach = useMemo(
    () => (subTab === 'body' ? computeCalorieCoach(state, todayKey) : null),
    [subTab, state, todayKey],
  );

  const topPrs = useMemo(
    () =>
      subTab === 'overview' && s3
        ? computeTopExercisePrs(state.workoutHistory, state.customExercises, 6)
        : [],
    [subTab, s3, state.workoutHistory, state.customExercises],
  );

  const milestones = useMemo(
    () => (subTab === 'overview' && s6 ? computeMilestones(state, 10) : []),
    [subTab, s6, state],
  );

  const workoutsByDate = useMemo(() => {
    if (subTab !== 'calendar') return new Map<string, CompletedWorkoutLog[]>();
    const map = new Map<string, CompletedWorkoutLog[]>();
    for (const log of state.workoutHistory) {
      const list = map.get(log.dateKey) ?? [];
      list.push(log);
      map.set(log.dateKey, list);
    }
    return map;
  }, [subTab, state.workoutHistory]);

  const calendarCells = useMemo(() => {
    if (subTab !== 'calendar') return [];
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
        dayLog?.note?.trim() || (dayLog?.freeFoodEntries?.length ?? 0) > 0,
      );
      cells.push({ key: dateKey, day, dateKey, status, hasExtraInfo });
    }

    return cells;
  }, [subTab, viewYear, viewMonth, workoutsByDate, todayKey, state]);

  const sortedWeights = useMemo(
    () => [...state.weightEntries].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [state.weightEntries],
  );
  const latestWeight = sortedWeights[sortedWeights.length - 1];
  const currentWeightKg = latestWeight ? latestWeight.kg : state.profile.startWeightKg;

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
      {/* 1. Паспорт формы «Точка А → Цель» */}
      <ProfilePassportCard
        profile={state.profile}
        currentWeightKg={currentWeightKg}
        onEditProfile={onOpenProfileSettings}
      />

      {/* 2. Чёткий 3-вкладочный переключатель фокуса аналитики */}
      <div className="mt-1">
        <SegmentedControl
          options={PROGRESS_TABS}
          value={subTab}
          onChange={setSubTab}
          ariaLabel="Разделы прогресса"
        />
      </div>

      {/* ==================== ВКЛАДКА 1: ОБЗОР (RECAP + РАЗВИТИЕ ТЕЛА + МЫШЦЫ + ВЕХИ) ==================== */}
      {subTab === 'overview' && weeklyRecap && (
        <div key="overview" className="animate-reveal mt-5 space-y-6">
          {/* Точка входа в подробный «Итог недели» (доступен всегда + архив прошлых недель) */}
          <button
            type="button"
            onClick={() => {
              setWeeklyReviewMounted(true);
              setWeeklyReviewOpen(true);
            }}
            className="btn-subtle flex w-full items-center justify-between gap-3 rounded-[24px] bg-surface px-4 py-3.5 text-left"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-bright">
                <Sparkles className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-ink">Итог недели</p>
                <p className="truncate text-[11.5px] text-ink-muted">
                  Честный разбор: плюсы, рост, пробелы и фокус + архив
                </p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-accent-bright" />
          </button>

          <WeeklyRecapCard
            stats={weeklyRecap}
            weekStreak={weekStreak}
            sickActive={state.sickMode.active}
          />
          {s2 && anatomyMap && <MuscleMapCard stats={anatomyMap} />}
          {s3 && <MuscleVolumeCard rows={muscleVolume} prs={topPrs} />}
          {s4 && devReport && (
            <BodyDevelopmentCard
              report={devReport}
              onToggleDeload={setDeloadActive}
              onDismissDeload={dismissDeloadSuggestion}
            />
          )}
          {s5 && <RecommendationsCard />}
          {s6 && <MilestonesCard milestones={milestones} />}
        </div>
      )}

      {/* ==================== ВКЛАДКА 2: ДИНАМИКА ВЕСА И ЗАМЕРЫ ==================== */}
      {subTab === 'body' && (
        <div key="body" className="animate-reveal mt-5 space-y-6">
          <section className="card-contain space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-xl font-extrabold text-ink">Динамика веса</h2>
              <span className="font-mono text-[11px] font-semibold text-ink-subtle tabular-nums">
                {state.profile.weeklyRateLabel}
              </span>
            </div>

            <WeightChart
              entries={sortedWeights}
              startWeightKg={state.profile.startWeightKg}
              targetMin={state.profile.targetWeightMin}
              targetMax={state.profile.targetWeightMax}
              vibrationEnabled={state.vibrationEnabled}
            />

            {calorieCoach && (
              <CalorieCoachBanner
                insight={calorieCoach}
                showCalmStatus
                onApply={applyCalorieCoachAdjustment}
                onDismiss={dismissCalorieCoach}
              />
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
                  className="btn-primary flex min-h-12 shrink-0 items-center gap-1.5 rounded-2xl bg-accent px-4 text-xs font-extrabold text-accent-on"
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

          <div className="border-t border-line pt-4">
            <BodyMeasurementsCard />
          </div>

          {/* Приватное «До / После» на базе IndexedDB */}
          <div className="border-t border-line pt-4">
            <section className="card-contain card-pad flex items-center justify-between gap-3 rounded-[24px] bg-surface">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Camera className="h-4 w-4 shrink-0 text-accent-bright" />
                  <h2 className="text-sm font-extrabold text-ink">Приватное «До / После»</h2>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-[11.5px] text-ink-muted">
                  <Lock className="h-3 w-3 shrink-0 text-sage" />
                  <span>
                    {photoCount > 0
                      ? `Сохранено снимков: ${photoCount} · только на телефоне`
                      : 'Силуэт, автоспуск и слайдер · только на телефоне'}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPhotosMounted(true);
                  setPhotosOpen(true);
                }}
                className="btn-primary inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-2xl bg-accent px-3.5 text-xs font-extrabold text-accent-on"
              >
                Открыть
              </button>
            </section>
          </div>
        </div>
      )}

      {/* ==================== ВКЛАДКА 3: КАЛЕНДАРЬ И ИСТОРИЯ ==================== */}
      {subTab === 'calendar' && (
        <div key="calendar" className="animate-reveal mt-5 space-y-6">
          <section className="card-contain">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-extrabold text-ink">
                {formatMonthYear(viewYear, viewMonth)}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="btn-subtle flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink"
                  aria-label="Предыдущий месяц"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="btn-subtle flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink"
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
                  cellStyle = 'bg-pause-soft text-pause-bright font-extrabold';
                } else if (cell.status === 'rest') {
                  cellStyle = 'bg-surface/40 text-ink-subtle';
                  dotColor = 'bg-ink-subtle/45';
                }

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => {
                      setDayModalMounted(true);
                      setSelectedDateKey(cell.dateKey);
                    }}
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
                <span className="h-2.5 w-2.5 rounded-full bg-pause" /> Пауза
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-ink-subtle/50" /> Отдых
              </span>
            </div>
          </section>

          <section className="card-contain border-t border-line pt-5">
            <h2 className="font-display text-lg font-extrabold text-ink">Недавние тренировки</h2>
            {state.workoutHistory.length === 0 ? (
              <p className="mt-2 text-xs text-ink-muted">Пока пусто</p>
            ) : (
              <ul className="mt-2.5 divide-y divide-line">
                {state.workoutHistory.slice(0, 10).map((log) => {
                  const plan = WORKOUT_PLANS[log.workoutId];
                  return (
                    <li key={log.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setDayModalMounted(true);
                          setSelectedDateKey(log.dateKey);
                        }}
                        className="flex w-full items-center justify-between gap-2 py-3 text-left transition-transform duration-100 active:scale-[0.985]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[14px] font-bold text-ink">
                              {log.customTitle ?? plan?.title ?? log.workoutId}
                            </span>
                            {log.customWorkoutId && (
                              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-bright">
                                Своя
                              </span>
                            )}
                            {log.isPlanB && (
                              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-bright">
                                План Б
                              </span>
                            )}
                            {log.isRampUp && (
                              <span className="rounded-full bg-pause-soft px-2 py-0.5 text-[10px] font-bold text-pause-bright">
                                Плавный возврат
                              </span>
                            )}
                            {log.isDeload && (
                              <span className="rounded-full bg-water-soft px-2 py-0.5 text-[10px] font-bold text-water-bright">
                                Разгрузка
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

      {/* Шторка подробного дня (монтируется только при открытии) */}
      {dayModalMounted && (
        <DayDetailModal
          dateKey={selectedDateKey}
          status={selectedStatus}
          workouts={selectedWorkouts}
          onClose={() => setSelectedDateKey(null)}
        />
      )}

      {/* Шторка приватного «До / После» (монтируется лениво) */}
      {photosMounted && (
        <ProgressPhotosSheet
          open={photosOpen}
          onClose={() => setPhotosOpen(false)}
          onCountChanged={setPhotoCount}
        />
      )}

      {/* Шторка подробного «Итога недели» (монтируется лениво) */}
      {weeklyReviewMounted && (
        <WeeklyReviewSheet
          open={weeklyReviewOpen}
          initialWeekOffset={0}
          onClose={() => setWeeklyReviewOpen(false)}
        />
      )}
    </div>
  );
}
