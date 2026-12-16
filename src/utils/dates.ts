import type {
  ActiveWorkoutSession,
  CompletedWorkoutLog,
  MealPlanId,
  SickModeState,
} from '../types/app';

export type WeekdaySlug = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export const WEEKDAY_INDEX_TO_SLUG: Record<number, WeekdaySlug> = {
  0: 'sun',
  1: 'mon',
  2: 'tue',
  3: 'wed',
  4: 'thu',
  5: 'fri',
  6: 'sat',
};

/** Локальная дата YYYY-MM-DD строго без UTC-сдвига */
export function toDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Парсит YYYY-MM-DD в локальную полночь (00:00), никогда не используя new Date("YYYY-MM-DD") (UTC) */
export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Локальный индекс дня недели: 0 = Вс, 1 = Пн, 2 = Вт, 3 = Ср, 4 = Чт, 5 = Пт, 6 = Сб */
export function getLocalWeekdayIndex(date: Date = new Date()): number {
  return date.getDay();
}

export function getLocalWeekdaySlug(date: Date = new Date()): WeekdaySlug {
  return WEEKDAY_INDEX_TO_SLUG[date.getDay()] ?? 'mon';
}

export function getWeekdayIndexFromDateKey(dateKey: string): number {
  return parseDateKey(dateKey).getDay();
}

/** Возвращает true, только если активная сессия реально начата в указанный локальный день */
export function isActiveSessionFromToday(
  session: Pick<ActiveWorkoutSession, 'dateKey'> | null | undefined,
  todayKey: string = toDateKey(),
): boolean {
  return Boolean(session && typeof session.dateKey === 'string' && session.dateKey === todayKey);
}

const WEEKDAY_NAMES_FULL = [
  'Воскресенье',
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
];

const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

const MONTHS_NOMINATIVE = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

export function formatRussianDateLong(date: Date = new Date()): string {
  const weekday = WEEKDAY_NAMES_FULL[date.getDay()];
  const day = date.getDate();
  const month = MONTHS_GENITIVE[date.getMonth()];
  return `${weekday}, ${day} ${month}`;
}

export function formatDateKeyLong(dateKey: string): string {
  return formatRussianDateLong(parseDateKey(dateKey));
}

export function formatShortDate(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return `${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()].slice(0, 3)}`;
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return `${MONTHS_NOMINATIVE[monthIndex]} ${year}`;
}

const WEEKDAY_MEAL_PLAN_MAP: Record<number, MealPlanId> = {
  0: 'sun',
  1: 'mon',
  2: 'tue',
  3: 'wed',
  4: 'thu',
  5: 'fri',
  6: 'sat',
};

export function getDefaultMealPlanForDate(date: Date = new Date()): MealPlanId {
  return WEEKDAY_MEAL_PLAN_MAP[date.getDay()] ?? 'mon';
}

export function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/** ISO-неделя в формате YYYY-Www (понедельник — первый день недели) */
export function getIsoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/** Возвращает все ключи ISO-недель между двумя датами включительно */
export function getIsoWeeksBetween(startDateKey: string, endDateKey: string): string[] {
  const start = parseDateKey(startDateKey);
  const end = parseDateKey(endDateKey);
  if (start > end) return [getIsoWeekKey(end)];

  const result = new Set<string>();
  const cursor = new Date(start);
  let safety = 0;
  while (cursor <= end && safety < 104) {
    result.add(getIsoWeekKey(cursor));
    cursor.setDate(cursor.getDate() + 7);
    safety += 1;
  }
  result.add(getIsoWeekKey(end));
  return [...result];
}

/** Возвращает все даты YYYY-MM-DD в диапазоне [startDateKey, endDateKey] */
export function getDateKeysBetween(startDateKey: string, endDateKey: string): string[] {
  const start = parseDateKey(startDateKey);
  const end = parseDateKey(endDateKey);
  if (start > end) return [endDateKey];

  const keys: string[] = [];
  const cursor = new Date(start);
  let safety = 0;
  while (cursor <= end && safety < 120) {
    keys.push(toDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
    safety += 1;
  }
  return keys;
}

/**
 * Серия подряд идущих недель с тренировками.
 * Недели из `sickMode` (заморозка на время болезни) не разрывают серию,
 * но и не накручивают её искусственно.
 */
export function calculateWeekStreak(
  history: CompletedWorkoutLog[],
  sickMode?: SickModeState,
): number {
  if (history.length === 0) return 0;

  const activeWeeks = new Set<string>();
  for (const item of history) {
    activeWeeks.add(getIsoWeekKey(parseDateKey(item.dateKey)));
  }

  const frozenWeeks = new Set<string>(sickMode?.pausedWeekKeys ?? []);
  if (sickMode?.active) {
    const todayKey = toDateKey();
    const startKey = sickMode.startedDateKey ?? todayKey;
    for (const wk of getIsoWeeksBetween(startKey, todayKey)) {
      frozenWeeks.add(wk);
    }
  }

  let streak = 0;
  const cursor = new Date();
  const currentKey = getIsoWeekKey(cursor);

  // Если на текущей неделе ещё нет тренировок и она не заморожена — начинаем с прошлой
  if (!activeWeeks.has(currentKey) && !frozenWeeks.has(currentKey)) {
    cursor.setDate(cursor.getDate() - 7);
  }

  let steps = 0;
  while (steps < 260) {
    const key = getIsoWeekKey(cursor);
    if (activeWeeks.has(key)) {
      streak += 1;
    } else if (!frozenWeeks.has(key)) {
      break;
    }
    cursor.setDate(cursor.getDate() - 7);
    steps += 1;
  }

  return streak;
}

export function daysBetween(aKey: string, bKey: string): number {
  const a = parseDateKey(aKey).getTime();
  const b = parseDateKey(bKey).getTime();
  return Math.round((b - a) / 86400000);
}
