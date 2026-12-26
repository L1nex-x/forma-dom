import assert from 'node:assert/strict';
import {
  CURRENT_SCHEMA_VERSION,
  createInitialState,
  migrateState,
  parseBackupJson,
} from '../src/storage/storage';
import {
  addNapToSleepLog,
  adjustSleepBoundary,
  buildSleepLog,
  clampSleepSpan,
  formatSleepFormula,
  getMainSleepMinutes,
  getNapsMinutes,
  getSleepStepLimits,
  minutesToTimeHHMM,
  removeNapFromSleepLog,
  setSleepBoundaryTime,
  snapTo5Minutes,
  timeToMinutes,
  updateNapInSleepLog,
} from '../src/utils/sleep';

// 1. Проверка инкремента версии схемы
assert.equal(CURRENT_SCHEMA_VERSION, 18, 'CURRENT_SCHEMA_VERSION must be 18');

// 2. Миграция реалистичного v16-состояния без потерь (тренировки, вес, вода, еда, сон)
const v16Backup = {
  ...createInitialState(),
  schemaVersion: 16,
  version: 16,
  weightEntries: [
    { id: 'w1', dateKey: '2026-12-10', kg: 58.2, note: 'Утро' },
    { id: 'w2', dateKey: '2026-12-20', kg: 58.5, note: 'Контроль' },
  ],
  workoutHistory: [
    {
      id: 'wk-1',
      dateKey: '2026-12-19',
      workoutId: 'upper1',
      isPlanB: false,
      completedAt: '2026-12-19T15:00:00.000Z',
      totalSetsDone: 12,
      exercises: {
        'pushups-mid': [{ reps: 15, load: 'Свой вес', completed: true }],
      },
      sessionEffort: 'normal',
    },
  ],
  dailyLogs: {
    '2026-12-20': {
      creatineDone: true,
      supplementsDone: { creatine: true },
      waterMl: 1900,
      sleepChecked: true,
      sleep: { bedTime: '23:45', wakeTime: '07:15', durationMinutes: 450 },
      selectedMealPlanId: 'sun',
      mealsDone: { 'sun-1': true },
      planBActive: false,
      cafeteriaEntries: [],
      freeFoodEntries: [
        {
          id: 'ff-1',
          name: 'Гречка с курицей',
          grams: 320,
          kcal: 490,
          protein: 38,
          fat: 12,
          carbs: 54,
          source: 'photo',
          components: ['Гречка', 'Куриное филе'],
        },
      ],
      note: 'Хорошее самочувствие',
    },
  },
};

const migrated = migrateState(v16Backup, '2026-12-21');
assert.equal(migrated.schemaVersion, 18);
assert.equal(migrated.version, 18);
assert.equal(migrated.weightEntries.length, 2);
assert.equal(migrated.workoutHistory.length, 1);
assert.equal(migrated.dailyLogs['2026-12-20']?.waterMl, 1900);
assert.equal(migrated.dailyLogs['2026-12-20']?.freeFoodEntries.length, 1);
assert.equal(migrated.dailyLogs['2026-12-20']?.freeFoodEntries[0]?.name, 'Гречка с курицей');
assert.equal(migrated.dailyLogs['2026-12-20']?.sleep?.bedTime, '23:45');
assert.equal(migrated.dailyLogs['2026-12-20']?.sleep?.wakeTime, '07:15');
assert.equal(migrated.dailyLogs['2026-12-20']?.sleep?.durationMinutes, 450);

// 3. Сохранение новых полей v17 (ingredientsBreakdown, clarifications, inputMethod, targetMinutes)
const v17Raw = {
  ...migrated,
  dailyLogs: {
    ...migrated.dailyLogs,
    '2026-12-21': {
      ...migrated.dailyLogs['2026-12-20']!,
      sleep: buildSleepLog('23:20', '07:15', { targetMinutes: 480, inputMethod: 'arc' }),
      freeFoodEntries: [
        {
          id: 'ff-v17',
          name: 'Плов с курицей',
          grams: 350,
          kcal: 540,
          protein: 28,
          fat: 18,
          carbs: 65,
          source: 'photo' as const,
          ingredientsBreakdown: [
            {
              id: 'i1',
              name: 'Рис длиннозёрный',
              grams: 190,
              kcal: 247,
              protein: 5,
              fat: 1,
              carbs: 54,
              kcalPer100g: 130,
              proteinPer100g: 2.7,
              fatPer100g: 0.4,
              carbsPer100g: 28.2,
            },
            {
              id: 'i2',
              name: 'Куриное бедро без кожи',
              grams: 120,
              kcal: 204,
              protein: 22,
              fat: 12,
              carbs: 0,
            },
          ],
          clarifications: [
            {
              questionId: 'oil',
              question: 'Сколько масла при готовке?',
              answers: ['Около 1 ст. ложки'],
            },
          ],
          clarificationNote: 'Без изюма',
        },
      ],
    },
  },
};
const parsed = parseBackupJson(JSON.stringify(v17Raw));
assert.equal(parsed.error, undefined);
const day21 = parsed.state?.dailyLogs['2026-12-21'];
assert.equal(day21?.sleep?.inputMethod, 'arc');
assert.equal(day21?.sleep?.targetMinutes, 480);
assert.equal(day21?.freeFoodEntries[0]?.ingredientsBreakdown?.length, 2);
assert.equal(day21?.freeFoodEntries[0]?.clarifications?.[0]?.answers[0], 'Около 1 ст. ложки');
assert.equal(day21?.freeFoodEntries[0]?.clarificationNote, 'Без изюма');

// 4. Математика 120 Гц часов сна (шаг 5 мин, переход через полночь, лимиты 30м – 16ч)
assert.equal(snapTo5Minutes(timeToMinutes('23:43')), timeToMinutes('23:45'));
assert.equal(snapTo5Minutes(1438), 0);
assert.equal(snapTo5Minutes(-2), 0);

const spanMidnight = clampSleepSpan(timeToMinutes('23:45'), timeToMinutes('07:15'), 'wake');
assert.equal(minutesToTimeHHMM(spanMidnight.bedMinutes), '23:45');
assert.equal(minutesToTimeHHMM(spanMidnight.wakeMinutes), '07:15');
assert.equal(spanMidnight.durationMinutes, 450);

const spanSameDay = clampSleepSpan(timeToMinutes('01:10'), timeToMinutes('09:00'), 'bed');
assert.equal(minutesToTimeHHMM(spanSameDay.bedMinutes), '01:10');
assert.equal(minutesToTimeHHMM(spanSameDay.wakeMinutes), '09:00');
assert.equal(spanSameDay.durationMinutes, 470);

const tooShort = clampSleepSpan(timeToMinutes('07:00'), timeToMinutes('07:10'), 'wake');
assert.equal(tooShort.durationMinutes, 30);
assert.equal(minutesToTimeHHMM(tooShort.bedMinutes), '06:40');

const tooLong = clampSleepSpan(timeToMinutes('12:00'), timeToMinutes('06:00'), 'bed');
assert.equal(tooLong.durationMinutes, 960);
assert.equal(minutesToTimeHHMM(tooLong.wakeMinutes), '04:00');

// 5. Ближайшая граница в запрещённой зоне: 22:00 → 21:55 (5 мин до отбоя) клампится к 30 мин, не к 16 ч
const nearMinForbidden = clampSleepSpan(timeToMinutes('22:00'), timeToMinutes('21:55'), 'bed');
assert.equal(nearMinForbidden.durationMinutes, 30);
assert.equal(minutesToTimeHHMM(nearMinForbidden.bedMinutes), '22:00');
assert.equal(minutesToTimeHHMM(nearMinForbidden.wakeMinutes), '22:30');

const equalTimes = clampSleepSpan(timeToMinutes('22:00'), timeToMinutes('22:00'), 'bed');
assert.equal(equalTimes.durationMinutes, 30);
assert.equal(minutesToTimeHHMM(equalTimes.wakeMinutes), '22:30');

// 6. Граничные кейсы ±15м (жёсткий упор в 16 ч и 30 мин без сдвига противоположного края)
// 6а. Ровно 16 ч (22:00 → 14:00)
const limitsAtMax = getSleepStepLimits('22:00', '14:00');
assert.equal(limitsAtMax.durationMinutes, 960);
assert.equal(limitsAtMax.canWakePlus, false);
assert.equal(limitsAtMax.canBedMinus, false);
assert.equal(limitsAtMax.canWakeMinus, true);
assert.equal(limitsAtMax.canBedPlus, true);

const wakeAtMaxPlus = adjustSleepBoundary('22:00', '14:00', 'wake', 15);
assert.equal(wakeAtMaxPlus.changed, false);
assert.equal(wakeAtMaxPlus.bedTime, '22:00');
assert.equal(wakeAtMaxPlus.wakeTime, '14:00');
assert.equal(wakeAtMaxPlus.durationMinutes, 960);

const bedAtMaxMinus = adjustSleepBoundary('22:00', '14:00', 'bed', -15);
assert.equal(bedAtMaxMinus.changed, false);
assert.equal(bedAtMaxMinus.bedTime, '22:00');
assert.equal(bedAtMaxMinus.wakeTime, '14:00');
assert.equal(bedAtMaxMinus.durationMinutes, 960);

const wakeAtMaxMinus = adjustSleepBoundary('22:00', '14:00', 'wake', -15);
assert.equal(wakeAtMaxMinus.changed, true);
assert.equal(wakeAtMaxMinus.bedTime, '22:00');
assert.equal(wakeAtMaxMinus.wakeTime, '13:45');
assert.equal(wakeAtMaxMinus.durationMinutes, 945);

// 6б. 15 ч 50 мин (22:00 → 13:50): шаг +15м мягко доводит ровно до 16 ч 00 мин без сдвига второго края
const nearMaxWake = adjustSleepBoundary('22:00', '13:50', 'wake', 15);
assert.equal(nearMaxWake.changed, true);
assert.equal(nearMaxWake.bedTime, '22:00');
assert.equal(nearMaxWake.wakeTime, '14:00');
assert.equal(nearMaxWake.durationMinutes, 960);

const nearMaxBed = adjustSleepBoundary('22:00', '13:50', 'bed', -15);
assert.equal(nearMaxBed.changed, true);
assert.equal(nearMaxBed.bedTime, '21:50');
assert.equal(nearMaxBed.wakeTime, '13:50');
assert.equal(nearMaxBed.durationMinutes, 960);

// 6в. Ровно 30 мин через полночь (23:45 → 00:15)
const limitsAtMin = getSleepStepLimits('23:45', '00:15');
assert.equal(limitsAtMin.durationMinutes, 30);
assert.equal(limitsAtMin.canBedPlus, false);
assert.equal(limitsAtMin.canWakeMinus, false);
assert.equal(limitsAtMin.canBedMinus, true);
assert.equal(limitsAtMin.canWakePlus, true);

const bedAtMinPlus = adjustSleepBoundary('23:45', '00:15', 'bed', 15);
assert.equal(bedAtMinPlus.changed, false);
assert.equal(bedAtMinPlus.bedTime, '23:45');
assert.equal(bedAtMinPlus.wakeTime, '00:15');

const wakeAtMinMinus = adjustSleepBoundary('23:45', '00:15', 'wake', -15);
assert.equal(wakeAtMinMinus.changed, false);
assert.equal(wakeAtMinMinus.bedTime, '23:45');
assert.equal(wakeAtMinMinus.wakeTime, '00:15');

// 6г. 35 мин через полночь (23:45 → 00:20): доводка ровно до 30 мин
const nearMinWake = adjustSleepBoundary('23:45', '00:20', 'wake', -15);
assert.equal(nearMinWake.changed, true);
assert.equal(nearMinWake.bedTime, '23:45');
assert.equal(nearMinWake.wakeTime, '00:15');
assert.equal(nearMinWake.durationMinutes, 30);

const nearMinBed = adjustSleepBoundary('23:45', '00:20', 'bed', 15);
assert.equal(nearMinBed.changed, true);
assert.equal(nearMinBed.bedTime, '23:50');
assert.equal(nearMinBed.wakeTime, '00:20');
assert.equal(nearMinBed.durationMinutes, 30);

// 7. Барабан (setSleepBoundaryTime): предсказуемый кламп при нарушении границ без сдвига второго края
const wheelTooLong = setSleepBoundaryTime('22:00', '07:00', 'wake', '16:30');
assert.equal(wheelTooLong.wasClamped, true);
assert.equal(wheelTooLong.bedTime, '22:00');
assert.equal(wheelTooLong.wakeTime, '14:00');
assert.equal(wheelTooLong.durationMinutes, 960);

const wheelTooShort = setSleepBoundaryTime('23:45', '07:00', 'wake', '23:55');
assert.equal(wheelTooShort.wasClamped, true);
assert.equal(wheelTooShort.bedTime, '23:45');
assert.equal(wheelTooShort.wakeTime, '00:15');
assert.equal(wheelTooShort.durationMinutes, 30);

const wheelBedEqual = setSleepBoundaryTime('23:00', '07:00', 'bed', '07:00');
assert.equal(wheelBedEqual.wasClamped, true);
assert.equal(wheelBedEqual.wakeTime, '07:00');
assert.equal(wheelBedEqual.bedTime, '06:30');
assert.equal(wheelBedEqual.durationMinutes, 30);

// buildSleepLog также гарантирует согласованность границ
const clampedLog = buildSleepLog('22:00', '16:00');
assert.equal(clampedLog.durationMinutes, 960);
assert.equal(clampedLog.wakeTime, '16:00');
assert.equal(clampedLog.bedTime, '00:00');

// 8. Досып / дневной сон («Поспал ещё», v18): суммирование, редактирование, удаление и миграция
const baseNight = buildSleepLog('23:30', '06:45'); // 7ч 15м = 435 мин
assert.equal(baseNight.durationMinutes, 435);
const withNap1 = addNapToSleepLog(baseNight, 45, '14:20');
assert.equal(getMainSleepMinutes(withNap1), 435);
assert.equal(getNapsMinutes(withNap1), 45);
assert.equal(withNap1.durationMinutes, 480);
assert.equal(formatSleepFormula(withNap1), '7ч 15м + 45м');

const withNap2 = addNapToSleepLog(withNap1, 30, '18:10');
assert.equal(withNap2.naps?.length, 2);
assert.equal(getNapsMinutes(withNap2), 75);
assert.equal(withNap2.durationMinutes, 510);

const editedNap = updateNapInSleepLog(withNap2, withNap2.naps![0].id, 60);
assert.ok(editedNap);
assert.equal(getNapsMinutes(editedNap), 90);
assert.equal(editedNap.durationMinutes, 525);

const afterDelete1 = removeNapFromSleepLog(editedNap, editedNap.naps![0].id);
assert.ok(afterDelete1);
assert.equal(afterDelete1.naps?.length, 1);
assert.equal(afterDelete1.durationMinutes, 465);

// Досып без записанного ночного сна
const napOnly = addNapToSleepLog(null, 40, '15:00');
assert.equal(napOnly.bedTime, '');
assert.equal(napOnly.durationMinutes, 40);
assert.equal(formatSleepFormula(napOnly), 'Досып 40м');
assert.equal(removeNapFromSleepLog(napOnly, napOnly.naps![0].id), null);

// Сохранение досыпов и новых 16 цветов добавок через JSON-бэкап v18
const v18Raw = {
  ...v17Raw,
  supplements: [
    ...v17Raw.supplements,
    {
      id: 'supp-custom-collagen',
      name: 'Коллаген',
      dose: '10 г',
      timing: 'morning' as const,
      color: 'plum' as const,
      enabled: true,
      isCustom: true,
    },
  ],
  dailyLogs: {
    ...v17Raw.dailyLogs,
    '2026-12-22': {
      ...v17Raw.dailyLogs['2026-12-20']!,
      sleep: withNap2,
    },
    '2026-12-23': {
      ...v17Raw.dailyLogs['2026-12-20']!,
      sleep: napOnly,
    },
  },
};
const parsedV18 = parseBackupJson(JSON.stringify(v18Raw));
assert.equal(parsedV18.error, undefined);
assert.equal(parsedV18.state?.schemaVersion, 18);
assert.equal(parsedV18.state?.dailyLogs['2026-12-22']?.sleep?.durationMinutes, 510);
assert.equal(parsedV18.state?.dailyLogs['2026-12-22']?.sleep?.naps?.length, 2);
assert.equal(parsedV18.state?.dailyLogs['2026-12-23']?.sleep?.durationMinutes, 40);
assert.equal(
  parsedV18.state?.supplements.find((s) => s.id === 'supp-custom-collagen')?.color,
  'plum',
);

console.log('ALL_MIGRATION_V18_AND_SLEEP_MATH_TESTS_PASSED');
