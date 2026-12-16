import assert from 'node:assert/strict';
import { getScheduleForWeekday, resolveWorkoutTabTarget } from '../src/data/workouts';
import { archiveStaleActiveSession, createInitialState, migrateState } from '../src/storage/storage';
import type { ActiveWorkoutSession } from '../src/types/app';
import {
  getDefaultMealPlanForDate,
  getLocalWeekdayIndex,
  getLocalWeekdaySlug,
  getWeekdayIndexFromDateKey,
  isActiveSessionFromToday,
  parseDateKey,
  toDateKey,
} from '../src/utils/dates';

const WEEK_CASES = [
  { date: [2026, 11, 14] as const, key: '2026-12-14', idx: 1, slug: 'mon', short: 'Пн', workoutId: 'upper1', restWeekday: null },
  { date: [2026, 11, 15] as const, key: '2026-12-15', idx: 2, slug: 'tue', short: 'Вт', workoutId: 'lower1', restWeekday: null },
  { date: [2026, 11, 16] as const, key: '2026-12-16', idx: 3, slug: 'wed', short: 'Ср', workoutId: 'upper1', restWeekday: 3 },
  { date: [2026, 11, 17] as const, key: '2026-12-17', idx: 4, slug: 'thu', short: 'Чт', workoutId: 'upper2', restWeekday: null },
  { date: [2026, 11, 18] as const, key: '2026-12-18', idx: 5, slug: 'fri', short: 'Пт', workoutId: 'lower2', restWeekday: null },
  { date: [2026, 11, 19] as const, key: '2026-12-19', idx: 6, slug: 'sat', short: 'Сб', workoutId: 'bonus', restWeekday: null },
  { date: [2026, 11, 20] as const, key: '2026-12-20', idx: 0, slug: 'sun', short: 'Вс', workoutId: 'upper1', restWeekday: 0 },
] as const;

const TIMES = [
  [0, 10],
  [14, 0],
  [23, 55],
] as const;

// 1. Все 7 дней недели в 00:10, 14:00 и 23:55 локального времени
for (const c of WEEK_CASES) {
  for (const [hh, mm] of TIMES) {
    const dt = new Date(c.date[0], c.date[1], c.date[2], hh, mm, 0);
    assert.equal(toDateKey(dt), c.key, `toDateKey mismatch for ${c.key} ${hh}:${mm}`);
    assert.equal(getLocalWeekdayIndex(dt), c.idx, `weekday index mismatch for ${c.key} ${hh}:${mm}`);
    assert.equal(getLocalWeekdaySlug(dt), c.slug, `weekday slug mismatch for ${c.key} ${hh}:${mm}`);
    assert.equal(getWeekdayIndexFromDateKey(c.key), c.idx, `dateKey weekday mismatch for ${c.key}`);
    assert.equal(getDefaultMealPlanForDate(dt), c.slug, `meal plan mismatch for ${c.key}`);
    assert.equal(getScheduleForWeekday(c.idx).shortDay, c.short, `schedule shortDay mismatch for ${c.key}`);

    const parsed = parseDateKey(c.key);
    assert.equal(toDateKey(parsed), c.key, `parseDateKey roundtrip mismatch for ${c.key}`);

    const target = resolveWorkoutTabTarget(null, dt);
    assert.equal(target.weekdayIndex, c.idx);
    assert.equal(target.workoutId, c.workoutId);
    assert.equal(target.restWeekday, c.restWeekday);
    assert.equal(target.preservedActiveSession, false);
  }
}

// 2. Главный регрессионный кейс: среда + застрявшая вчерашняя activeSession со вторника (lower1)
const staleTuesdaySession: ActiveWorkoutSession = {
  dateKey: '2026-12-15',
  workoutId: 'lower1',
  warmupDone: [],
  exerciseIds: ['bulgarian-split', 'front-squat'],
  sets: {
    'bulgarian-split': [
      { reps: 10, load: '6 кг', completed: true },
      { reps: 10, load: '6 кг', completed: true },
    ],
    'front-squat': [{ reps: 12, load: '14 кг', completed: false }],
  },
  startedAt: '2026-12-15T16:30:00.000Z',
};

for (const [hh, mm] of TIMES) {
  const wed = new Date(2026, 11, 16, hh, mm, 0);
  assert.equal(isActiveSessionFromToday(staleTuesdaySession, toDateKey(wed)), false);
  const target = resolveWorkoutTabTarget(staleTuesdaySession, wed);
  assert.equal(target.weekdayIndex, 3, `Wednesday ${hh}:${mm} must stay Wednesday`);
  assert.equal(target.restWeekday, 3, `Wednesday ${hh}:${mm} must open Ср rest day, not Вт`);
  assert.equal(target.preservedActiveSession, false);
}

// 3. Авто-архивация старой сессии с выполненными подходами и очистка пустой старой сессии
const archived = archiveStaleActiveSession(staleTuesdaySession, [], '2026-12-16');
assert.equal(archived.changed, true);
assert.equal(archived.activeSession, null);
assert.equal(archived.workoutHistory.length, 1);
assert.equal(archived.workoutHistory[0]?.dateKey, '2026-12-15');
assert.equal(archived.workoutHistory[0]?.workoutId, 'lower1');
assert.equal(archived.workoutHistory[0]?.totalSetsDone, 2);

const emptyStaleSession: ActiveWorkoutSession = {
  ...staleTuesdaySession,
  sets: {
    'bulgarian-split': [{ reps: 10, load: '6 кг', completed: false }],
  },
};
const cleared = archiveStaleActiveSession(emptyStaleSession, [], '2026-12-16');
assert.equal(cleared.changed, true);
assert.equal(cleared.activeSession, null);
assert.equal(cleared.workoutHistory.length, 0);

// 4. Миграция состояния со старой сессией вторника на среду очищает activeSession и сохраняет прогресс
const migrated = migrateState(
  {
    ...createInitialState(),
    activeSession: staleTuesdaySession,
    workoutHistory: [],
  },
  '2026-12-16',
);
assert.equal(migrated.activeSession, null);
assert.equal(migrated.workoutHistory.length, 1);
assert.equal(migrated.workoutHistory[0]?.dateKey, '2026-12-15');

// 5. Активная тренировка, начатая ИМЕННО СЕГОДНЯ в среду (например План Б), сохраняется
const todayWedSession: ActiveWorkoutSession = {
  dateKey: '2026-12-16',
  workoutId: 'planB',
  warmupDone: [],
  sets: {
    'pushups-mid': [{ reps: 12, load: 'Свой вес', completed: true }],
  },
  startedAt: '2026-12-16T11:00:00.000Z',
};
const wedNoon = new Date(2026, 11, 16, 14, 0, 0);
assert.equal(isActiveSessionFromToday(todayWedSession, toDateKey(wedNoon)), true);
const wedTargetWithLive = resolveWorkoutTabTarget(todayWedSession, wedNoon);
assert.equal(wedTargetWithLive.preservedActiveSession, true);
assert.equal(wedTargetWithLive.workoutId, 'planB');
assert.equal(wedTargetWithLive.restWeekday, null);

console.log('ALL_WEEKDAY_AND_STALE_SESSION_TESTS_PASSED (21 time slots + 5 regression cases)');
