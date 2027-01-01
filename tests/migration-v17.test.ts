import assert from 'node:assert/strict';
import { EXERCISES_LIBRARY } from '../src/data/exercises';
import {
  CURRENT_SCHEMA_VERSION,
  createInitialState,
  migrateState,
  parseBackupJson,
} from '../src/storage/storage';
import { parseFreeFoodInput, searchFoodDatabase } from '../src/utils/foodParser';
import {
  buildGeminiEndpoint,
  classifyHttpError,
  getConfiguredProxyBaseUrls,
  sanitizeInitialDishPhotoResult,
  sanitizeLabelResult,
  sanitizeQuestions,
  sanitizeTextInitialResult,
  sanitizeUnifiedPhotoResult,
} from '../src/utils/foodVision';
import { computeGearRecommendations } from '../src/utils/gearAdvisor';
import {
  classifyDrinkCategory,
  computeDrinkHydrationMl,
  computeFoodItemsHydration,
  computeLiquidEntryHydration,
  distributeHydrationOverride,
  extractDrinkVolumeFromText,
  resolveHydrationInfo,
  resolveRepeatedEntryHydrationMl,
  rollbackWaterMl,
} from '../src/utils/hydration';
import { computeOnlineProductHydration, type OnlineFoodProduct } from '../src/utils/onlineFoodSearch';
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
import {
  buildCyclicWheelItems,
  findNearestVirtualIndex,
  getCenteredVirtualIndex,
  getFlightRecenterScrollTop,
  isOutsideMiddleCopy,
  toMiddleCopyIndex,
  WHEEL_COPIES,
  WHEEL_ITEM_HEIGHT,
  WHEEL_MID_COPY,
  wrapCyclicIndex,
} from '../src/utils/sleepWheelMath';
import {
  advanceUnilateralSetPhase,
  createInitialUnilateralState,
  getActiveUnilateralSide,
  getNextUnilateralSide,
  getUnilateralLabels,
  resolveExerciseUnilateral,
  toggleUnilateralStartSide,
} from '../src/utils/unilateral';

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

// Досып длиннее 6 часов (снят лимит 360 мин — до 24ч, суммарный сон не обрезается)
const longNapWithNight = addNapToSleepLog(baseNight, 510, '15:30'); // 7ч 15м + 8ч 30м = 945 мин
assert.equal(getNapsMinutes(longNapWithNight), 510);
assert.equal(longNapWithNight.durationMinutes, 945);
assert.equal(formatSleepFormula(longNapWithNight), '7ч 15м + 8ч 30м');

const longNapOnly = addNapToSleepLog(null, 510, '15:30');
assert.equal(longNapOnly.durationMinutes, 510);
assert.equal(formatSleepFormula(longNapOnly), 'Досып 8ч 30м');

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
    '2026-12-25': {
      ...v17Raw.dailyLogs['2026-12-20']!,
      sleep: longNapWithNight,
    },
  },
};
const parsedV18 = parseBackupJson(JSON.stringify(v18Raw));
assert.equal(parsedV18.error, undefined);
assert.equal(parsedV18.state?.schemaVersion, 18);
assert.equal(parsedV18.state?.dailyLogs['2026-12-22']?.sleep?.durationMinutes, 510);
assert.equal(parsedV18.state?.dailyLogs['2026-12-22']?.sleep?.naps?.length, 2);
assert.equal(parsedV18.state?.dailyLogs['2026-12-23']?.sleep?.durationMinutes, 40);
assert.equal(parsedV18.state?.dailyLogs['2026-12-25']?.sleep?.durationMinutes, 945);
assert.equal(parsedV18.state?.dailyLogs['2026-12-25']?.sleep?.naps?.[0]?.durationMinutes, 510);
assert.equal(
  parsedV18.state?.supplements.find((s) => s.id === 'supp-custom-collagen')?.color,
  'plum',
);

// 9. Автоучёт напитков в воду (100% / 80% / 0%), опциональное поле hydrationMl и безопасный откат
assert.equal(classifyDrinkCategory('Чистая вода'), 'water');
assert.equal(classifyDrinkCategory('Минеральная вода Боржоми'), 'water');
assert.equal(classifyDrinkCategory('Молоко 2,5%'), 'hydrating_100');
assert.equal(classifyDrinkCategory('Кефир 1%'), 'hydrating_100');
assert.equal(classifyDrinkCategory('Протеиновый коктейль'), 'hydrating_100');
assert.equal(classifyDrinkCategory('Травяной чай с ромашкой'), 'hydrating_100');
assert.equal(classifyDrinkCategory('Изотоник'), 'hydrating_100');

assert.equal(classifyDrinkCategory('Капучино'), 'moderate_80');
assert.equal(classifyDrinkCategory('Чёрный чай'), 'moderate_80');
assert.equal(classifyDrinkCategory('Зелёный чай'), 'moderate_80');
assert.equal(classifyDrinkCategory('Апельсиновый сок'), 'moderate_80');
assert.equal(classifyDrinkCategory('Клюквенный морс'), 'moderate_80');
assert.equal(classifyDrinkCategory('Добрый Кола'), 'moderate_80');
assert.equal(classifyDrinkCategory('Энергетик'), 'moderate_80');

assert.equal(classifyDrinkCategory('Пиво светлое'), 'alcohol_0');
assert.equal(classifyDrinkCategory('Красное вино'), 'alcohol_0');
assert.equal(classifyDrinkCategory('Оливковое масло'), 'none');
assert.equal(classifyDrinkCategory('Сырный соус'), 'none');
assert.equal(classifyDrinkCategory('Борщ со сметаной'), 'none');

assert.equal(computeDrinkHydrationMl(300, 'water'), 300);
assert.equal(computeDrinkHydrationMl(300, 'hydrating_100'), 300);
assert.equal(computeDrinkHydrationMl(300, 'moderate_80'), 240);
assert.equal(computeDrinkHydrationMl(500, 'alcohol_0'), 0);

// Чистая вода 0 ккал распознаётся для прямого сохранения в воду
const pureWaterInfo = resolveHydrationInfo({
  dishName: 'Стакан воды',
  drinkVolumeMl: 250,
  drinkCategory: 'water',
  kcal: 0,
  ingredients: [
    {
      id: 'w1',
      name: 'Вода питьевая',
      grams: 250,
      isLiquid: true,
      kcal: 0,
      protein: 0,
      fat: 0,
      carbs: 0,
    },
  ],
});
assert.equal(pureWaterInfo.isPureWater, true);
assert.equal(pureWaterInfo.hydrationMl, 250);

// Обед + напиток: гидратация считается по напитку и пересчитывается при изменении объёма
const mealWithDrink = resolveHydrationInfo({
  dishName: 'Сырники и латте',
  kcal: 540,
  ingredients: [
    { id: 'f1', name: 'Сырники', grams: 200, kcal: 380, protein: 24, fat: 14, carbs: 36 },
    {
      id: 'd1',
      name: 'Латте',
      grams: 300,
      isLiquid: true,
      kcal: 160,
      protein: 8,
      fat: 6,
      carbs: 18,
    },
  ],
});
assert.equal(mealWithDrink.isPureWater, false);
assert.equal(mealWithDrink.hydrationMl, 240);

// Защита от галлюцинации: алкоголь всегда даёт 0 мл, даже если модель прислала иную категорию
const alcoholGuard = resolveHydrationInfo({
  dishName: 'Пиво 0.5',
  drinkVolumeMl: 500,
  drinkCategory: 'hydrating_100',
  kcal: 220,
});
assert.equal(alcoholGuard.drinkCategory, 'alcohol_0');
assert.equal(alcoholGuard.hydrationMl, 0);

// Позиция из чека / этикетки в мл
const orderCola = computeLiquidEntryHydration({
  name: 'Добрый Кола 0,4',
  unit: 'ml',
  amount: 400,
  kcal: 168,
});
assert.equal(orderCola.hydrationMl, 320);

// Безопасный откат воды при удалении записи питания (никогда не уходит в минус)
assert.equal(rollbackWaterMl(1200, 240), 960);
assert.equal(rollbackWaterMl(150, 300), 0);
assert.equal(rollbackWaterMl(500, undefined), 500);

// Обратная совместимость опционального поля hydrationMl в схеме v18
const v18WithHydrationRaw = {
  ...v18Raw,
  dailyLogs: {
    ...v18Raw.dailyLogs,
    '2026-12-24': {
      ...v18Raw.dailyLogs['2026-12-20']!,
      waterMl: 1240,
      freeFoodEntries: [
        {
          id: 'legacy-no-hydration',
          name: 'Гречка с курицей',
          grams: 350,
          kcal: 490,
          protein: 42,
          fat: 11,
          carbs: 54,
          source: 'text' as const,
        },
        {
          id: 'drink-with-hydration',
          name: 'Капучино 300 мл',
          grams: 300,
          isLiquid: true,
          kcal: 150,
          protein: 7,
          fat: 6,
          carbs: 15,
          source: 'photo' as const,
          hydrationMl: 240,
        },
        {
          id: 'invalid-negative-hydration',
          name: 'Тестовый напиток',
          grams: 200,
          isLiquid: true,
          kcal: 80,
          protein: 1,
          fat: 0,
          carbs: 18,
          source: 'photo' as const,
          hydrationMl: -50,
        },
      ],
    },
  },
};
const parsedHydrationBackup = parseBackupJson(JSON.stringify(v18WithHydrationRaw));
assert.equal(parsedHydrationBackup.error, undefined);
assert.equal(parsedHydrationBackup.state?.schemaVersion, 18);
const day24 = parsedHydrationBackup.state?.dailyLogs['2026-12-24'];
assert.ok(day24);
assert.equal(day24.freeFoodEntries.length, 3);
assert.equal(day24.freeFoodEntries[0]?.hydrationMl, undefined);
assert.equal(day24.freeFoodEntries[1]?.hydrationMl, 240);
assert.equal(day24.freeFoodEntries[2]?.hydrationMl, undefined);
assert.equal(rollbackWaterMl(day24.waterMl, day24.freeFoodEntries[1]?.hydrationMl), 1000);

// 10. Редактирование веса существующего инвентаря (3 кг -> 4.5 кг / 14 кг) и обновление рекомендаций
const gearBackup = {
  ...v18Raw,
  equipmentInventory: [
    {
      id: 'eq-db-custom',
      name: 'Гантели',
      category: 'dumbbell' as const,
      weightKg: 4.5,
      isAdjustable: false,
      quantity: 2 as const,
    },
    {
      id: 'eq-bw',
      name: 'Свой вес',
      category: 'bodyweight' as const,
      isAdjustable: false,
      quantity: 1 as const,
    },
  ],
};
const parsedGear = parseBackupJson(JSON.stringify(gearBackup));
assert.equal(parsedGear.error, undefined);
assert.ok(parsedGear.state);
const editedDb = parsedGear.state.equipmentInventory.find((i) => i.id === 'eq-db-custom');
assert.equal(editedDb?.weightKg, 4.5);
assert.equal(editedDb?.quantity, 2);

// Проверяем, что изменение веса в equipmentInventory сразу влияет на рекомендации gearAdvisor
const lightGearRecs = computeGearRecommendations(parsedGear.state);
assert.ok(
  lightGearRecs.some((r) => r.id === 'adjustable-dumbbells'),
  'Light 4.5 kg dumbbells should trigger heavier plates recommendation',
);
const heavyGearState = {
  ...parsedGear.state,
  equipmentInventory: parsedGear.state.equipmentInventory.map((i) =>
    i.id === 'eq-db-custom' ? { ...i, weightKg: 14, maxWeightKg: undefined } : i,
  ),
};
const heavyGearRecs = computeGearRecommendations(heavyGearState);
assert.equal(
  heavyGearRecs.some((r) => r.id === 'adjustable-dumbbells'),
  false,
  'Upgraded 14 kg pair should immediately satisfy dumbbell weight target',
);

// 11. Автоучёт напитков из онлайн-поиска (брендовые энергетики, газировки, повторы)
const bastaEnergy: OnlineFoodProduct = {
  id: 'online-basta-cherry',
  name: 'Энергетик Баста Спелая вишня',
  brand: 'Баста',
  unit: 'ml',
  kcalPer100: 45,
  proteinPer100: 0,
  fatPer100: 0,
  carbsPer100: 11,
  packageAmount: 450,
  servingAmount: 450,
  servingLabel: 'Банка 450 мл',
  source: 'gemini-web',
  sourceBadge: 'Упаковка · интернет',
};
const bastaHydration450 = computeOnlineProductHydration(bastaEnergy, 450);
assert.equal(bastaHydration450.drinkCategory, 'moderate_80');
assert.equal(bastaHydration450.drinkVolumeMl, 450);
assert.equal(bastaHydration450.hydrationMl, 360);
assert.equal(bastaHydration450.isPureWater, false);

// Пересчёт при изменении порции (250 мл -> 200 мл) и работа даже при unit === 'g' (1 г ≈ 1 мл)
assert.equal(computeOnlineProductHydration(bastaEnergy, 250).hydrationMl, 200);
assert.equal(
  computeOnlineProductHydration({ ...bastaEnergy, unit: 'g' }, 450).hydrationMl,
  360,
);

// Извлечение объёма из названия с кириллическими единицами («450 мл», «0.45 л», «0,5л»)
assert.equal(extractDrinkVolumeFromText('Энергетик Баста Спелая вишня 450 мл'), 450);
assert.equal(extractDrinkVolumeFromText('Энергетический напиток Volt Energy 0,45 л'), 450);
assert.equal(extractDrinkVolumeFromText('Вода минеральная 0.5л'), 500);
assert.equal(
  computeOnlineProductHydration({
    ...bastaEnergy,
    name: 'Энергетик Баста Спелая вишня 0,45 л',
    packageAmount: undefined,
    servingAmount: 250,
  }).hydrationMl,
  360,
);

// Защита от ложных срабатываний на твёрдой еде (энергетический/протеиновый батончик)
assert.equal(classifyDrinkCategory('Энергетический батончик с вишней'), 'none');
assert.equal(classifyDrinkCategory('Протеиновый батончик Bombbar'), 'none');
assert.equal(classifyDrinkCategory('Энергетический напиток Баста Спелая вишня'), 'moderate_80');
assert.equal(classifyDrinkCategory('Basta Energy Спелая вишня'), 'moderate_80');

// Повторное добавление: старая запись без hydrationMl пересчитывается через hydration.ts
assert.equal(
  resolveRepeatedEntryHydrationMl({
    name: 'Энергетик Баста Спелая вишня',
    grams: 450,
    isLiquid: false,
    kcal: 203,
  }),
  360,
);
assert.equal(
  resolveRepeatedEntryHydrationMl({
    name: 'Энергетик Баста Спелая вишня',
    grams: 450,
    isLiquid: true,
    kcal: 203,
    hydrationMl: 300,
  }),
  300,
);

// 12. Базовые офлайн-предложения (FOOD_DATABASE), текстовые черновики, комбо и откат воды
const offlineMilk = searchFoodDatabase('молоко', 3).find((f) => f.id === 'milk');
assert.ok(offlineMilk, 'Offline DB should contain milk');
const milkDrafts = parseFreeFoodInput(`${offlineMilk.name.toLowerCase()} 300 мл`);
assert.equal(milkDrafts.length, 1);
const milkHydration = computeFoodItemsHydration(milkDrafts);
assert.equal(milkHydration.drinkCategory, 'hydrating_100');
assert.equal(milkHydration.hydrationMl, 300);

const offlineGainer = searchFoodDatabase('гейнер', 3).find((f) => f.id === 'gainer-drink');
assert.ok(offlineGainer, 'Offline DB should contain gainer drink');
const gainerHydration = computeFoodItemsHydration([
  { name: offlineGainer.name, grams: 350, isLiquid: offlineGainer.isLiquid, kcal: 403 },
]);
assert.equal(gainerHydration.drinkCategory, 'hydrating_100');
assert.equal(gainerHydration.hydrationMl, 350);

const offlineTea = searchFoodDatabase('чай сладкий', 3).find((f) => f.id === 'sweet-tea');
assert.ok(offlineTea, 'Offline DB should contain sweet tea');
assert.equal(
  computeFoodItemsHydration([
    { name: offlineTea.name, grams: 250, isLiquid: offlineTea.isLiquid, kcal: 55 },
  ]).hydrationMl,
  200,
);

const offlineEnergy = searchFoodDatabase('энергетик', 3).find((f) => f.id === 'energy-drink');
assert.ok(offlineEnergy, 'Offline DB should contain energy drink');
assert.equal(
  computeFoodItemsHydration([
    { name: offlineEnergy.name, grams: 450, isLiquid: offlineEnergy.isLiquid, kcal: 207 },
  ]).hydrationMl,
  360,
);

// Смешанный текстовый черновик (молоко + банан): вода считается только за напиток, явное отключение уважается
const mixedDrafts = parseFreeFoodInput('молоко 300 мл и банан 1 шт');
const mixedHydration = computeFoodItemsHydration(mixedDrafts);
assert.equal(mixedHydration.hydrationMl, 300);
assert.deepEqual(
  distributeHydrationOverride(mixedHydration.perItemHydrationMl, null, true),
  [300, undefined],
);
assert.deepEqual(
  distributeHydrationOverride(mixedHydration.perItemHydrationMl, null, false),
  [undefined, undefined],
);
assert.deepEqual(
  distributeHydrationOverride(mixedHydration.perItemHydrationMl, 250, true),
  [250, undefined],
);

// Защита от ложного зачёта сухих продуктов и каш на молоке
assert.equal(classifyDrinkCategory('Протеиновый коктейль (порошок)'), 'none');
assert.equal(classifyDrinkCategory('Овсянка на молоке с бананом и мёдом'), 'none');
assert.equal(classifyDrinkCategory('Гречка на молоке с маслом и сыром'), 'none');
assert.equal(classifyDrinkCategory('Омлет с молоком'), 'none');
assert.equal(classifyDrinkCategory('Сгущёнка'), 'none');

// Комбо-блюдо (сыр + кефир 2,5%) и откат воды при удалении
const comboHydration = computeFoodItemsHydration([
  { name: 'Сыр твёрдый', grams: 60, isLiquid: false, kcal: 210 },
  { name: 'Кефир 2,5%', grams: 300, isLiquid: true, kcal: 159 },
]);
assert.equal(comboHydration.hydrationMl, 300);
assert.equal(rollbackWaterMl(800, comboHydration.hydrationMl), 500);

// 13. v6.2.2 — Необязательные уточнения (0 вопросов без навязывания), цельные готовые блюда и «Этикетка» (таблица + лицевая сторона)
assert.deepEqual(sanitizeQuestions([]), [], 'Empty questions array must NOT inject default questions');
assert.deepEqual(sanitizeQuestions(undefined), [], 'Missing questions must return empty list');

const singleQuestionOnly = sanitizeQuestions([
  {
    id: 'filling',
    question: 'С какой начинкой?',
    category: 'composition',
    allowMultiple: false,
    options: [
      { id: 'potato', label: 'Картошка', isDefault: false },
      { id: 'cabbage', label: 'Капуста', isDefault: false },
    ],
  },
]);
assert.equal(singleQuestionOnly.length, 1, 'Single real ambiguity must stay 1 question (not replaced by defaults)');

const wholePieParsed = sanitizeInitialDishPhotoResult({
  isEdible: true,
  rejectionReason: '',
  inputKind: 'dish_photo',
  dishName: 'Пирожок с картошкой (1 шт)',
  components: ['Пирожок с картошкой (1 шт)'],
  grams: 110,
  kcal: 245,
  protein: 6,
  fat: 7,
  carbs: 39,
  confidence: 'high',
  ingredients: [
    {
      name: 'Пирожок с картошкой (1 шт)',
      grams: 110,
      isLiquid: false,
      kcal: 245,
      protein: 6,
      fat: 7,
      carbs: 39,
    },
  ],
  questions: [],
});
assert.equal(wholePieParsed.isEdible, true);
assert.equal(wholePieParsed.ingredientsBreakdown.length, 1);
assert.equal(wholePieParsed.ingredientsBreakdown[0]?.name, 'Пирожок с картошкой (1 шт)');
assert.equal(wholePieParsed.grams, 110);
assert.equal(wholePieParsed.kcal, 245);
assert.equal(wholePieParsed.questions.length, 0);

// Режим «Этикетка» — Сценарий А (таблица КБЖУ)
const labelTableParsed = sanitizeLabelResult({
  isLabel: true,
  rejectionReason: '',
  recognitionSource: 'table',
  packageAmountEstimated: false,
  productName: 'Творог 5%',
  brand: 'Простоквашино',
  unit: 'g',
  kcalPer100: 121,
  proteinPer100: 16,
  fatPer100: 5,
  carbsPer100: 3,
  packageAmount: 180,
  servingAmount: 180,
  ingredientsText: 'Творог из обезжиренного молока, сливки, закваска',
  compositionSummary: 'Много белка и короткий чистый состав.',
});
assert.equal(labelTableParsed.isLabel, true);
assert.equal(labelTableParsed.recognitionSource, 'table');
assert.equal(labelTableParsed.packageAmountEstimated, undefined);
assert.equal(labelTableParsed.packageAmount, 180);

// Режим «Этикетка» — Сценарий Б (лицевая сторона упаковки / логотип без таблицы КБЖУ, вес подставлен по стандарту)
const labelFrontPackParsed = sanitizeLabelResult({
  isLabel: true,
  rejectionReason: '',
  recognitionSource: 'front_pack',
  packageAmountEstimated: true,
  productName: 'Энергетик Баста Спелая вишня',
  brand: 'Баста',
  unit: 'ml',
  kcalPer100: 45,
  proteinPer100: 0,
  fatPer100: 0,
  carbsPer100: 11,
  packageAmount: 450,
  servingAmount: 0,
  ingredientsText: '',
  compositionSummary: 'Газированный энергетический напиток с кофеином и таурином.',
});
assert.equal(labelFrontPackParsed.isLabel, true);
assert.equal(labelFrontPackParsed.recognitionSource, 'front_pack');
assert.equal(labelFrontPackParsed.packageAmountEstimated, true);
assert.equal(labelFrontPackParsed.packageAmount, 450);
assert.equal(labelFrontPackParsed.ingredientsText, '');
assert.equal(
  computeLiquidEntryHydration({
    name: labelFrontPackParsed.productName,
    unit: labelFrontPackParsed.unit,
    amount: labelFrontPackParsed.packageAmount ?? 450,
    kcal: Math.round((labelFrontPackParsed.kcalPer100 * 450) / 100),
  }).hydrationMl,
  360,
);

// Отказ только на реально нечитаемом кадре
const unreadableLabel = sanitizeLabelResult({
  isLabel: false,
  rejectionReason: 'Фото слишком размыто — логотип и текст не читаются.',
});
assert.equal(unreadableLabel.isLabel, false);
assert.ok(unreadableLabel.rejectionReason?.includes('размыто'));

// 14. v6.2.3 — Напитки в фото и текстовом поиске (калорийные и 0 ккал), парсер и классификация HTTP 400
const cappuccinoPhoto = sanitizeInitialDishPhotoResult({
  isEdible: true,
  rejectionReason: '',
  inputKind: 'dish_photo',
  dishName: 'Капучино 300 мл',
  components: ['Капучино 300 мл'],
  grams: 300,
  kcal: 150,
  protein: 7,
  fat: 6,
  carbs: 15,
  confidence: 'high',
  drinkVolumeMl: 300,
  drinkName: 'Капучино',
  drinkCategory: 'moderate_80',
  hydrationMl: 240,
  ingredients: [
    {
      name: 'Капучино 300 мл',
      grams: 300,
      isLiquid: false, // даже если модель забыла флаг, санитайзер определяет напиток автоматически
      kcal: 150,
      protein: 7,
      fat: 6,
      carbs: 15,
    },
  ],
  questions: [],
});
assert.equal(cappuccinoPhoto.isEdible, true);
assert.equal(cappuccinoPhoto.ingredientsBreakdown.length, 1);
assert.equal(cappuccinoPhoto.ingredientsBreakdown[0]?.isLiquid, true);
assert.equal(cappuccinoPhoto.hydrationMl, 240);
assert.equal(cappuccinoPhoto.isPureWater, undefined);

// Напиток 0 ккал по фото (Кола Зеро 330 мл) — НЕ отбрасывается и правильно считает гидратацию (80% = 264 мл)
const colaZeroPhoto = sanitizeInitialDishPhotoResult({
  isEdible: true,
  rejectionReason: '',
  inputKind: 'dish_photo',
  dishName: 'Кола Зеро',
  components: ['Кола Зеро'],
  grams: 330,
  kcal: 0,
  protein: 0,
  fat: 0,
  carbs: 0,
  confidence: 'high',
  drinkVolumeMl: 330,
  drinkName: 'Кола Зеро',
  drinkCategory: 'moderate_80',
  hydrationMl: 264,
  ingredients: [
    {
      name: 'Кола Зеро',
      grams: 330,
      isLiquid: true,
      kcal: 0,
      protein: 0,
      fat: 0,
      carbs: 0,
    },
  ],
  questions: [],
});
assert.equal(colaZeroPhoto.isEdible, true);
assert.equal(colaZeroPhoto.kcal, 0);
assert.equal(colaZeroPhoto.grams, 330);
assert.equal(colaZeroPhoto.ingredientsBreakdown[0]?.isLiquid, true);
assert.equal(colaZeroPhoto.hydrationMl, 264);
assert.equal(colaZeroPhoto.isPureWater, undefined);

// Текстовый разбор 0 ккал напитка («Чай зелёный без сахара 300 мл») и энергетика («Энергетик 450 мл»)
const greenTeaText = sanitizeTextInitialResult(
  {
    isEdible: true,
    dishName: 'Чай зелёный без сахара',
    confidence: 'high',
    drinkVolumeMl: 300,
    drinkName: 'Чай зелёный',
    drinkCategory: 'moderate_80',
    hydrationMl: 240,
    ingredients: [
      {
        name: 'Чай зелёный без сахара',
        grams: 300,
        isLiquid: true,
        kcal: 0,
        protein: 0,
        fat: 0,
        carbs: 0,
      },
    ],
    questions: [],
  },
  'Чай зелёный без сахара 300 мл',
);
assert.equal(greenTeaText.isEdible, true);
assert.equal(greenTeaText.kcal, 0);
assert.equal(greenTeaText.grams, 300);
assert.equal(greenTeaText.hydrationMl, 240);

const energyDrinkText = sanitizeTextInitialResult(
  {
    isEdible: true,
    dishName: 'Энергетик без сахара 450 мл',
    confidence: 'high',
    drinkVolumeMl: 450,
    drinkName: 'Энергетик без сахара',
    drinkCategory: 'moderate_80',
    hydrationMl: 360,
    ingredients: [],
    questions: [],
  },
  'Энергетик без сахара 450 мл',
);
assert.equal(energyDrinkText.isEdible, true);
assert.equal(energyDrinkText.kcal, 0);
assert.equal(energyDrinkText.grams, 450);
assert.equal(energyDrinkText.ingredientsBreakdown[0]?.isLiquid, true);
assert.equal(energyDrinkText.hydrationMl, 360);

// Локальный парсер для неизвестного напитка ставит isLiquid: true и единицы «мл»
const parsedUnknownCola = parseFreeFoodInput('Кола Зеро 330 мл');
assert.equal(parsedUnknownCola.length, 1);
assert.equal(parsedUnknownCola[0]?.isLiquid, true);
assert.equal(parsedUnknownCola[0]?.grams, 330);
assert.equal(parsedUnknownCola[0]?.unitSummary, '330 мл');

// Раздельная классификация HTTP 400 (регион / ключ / фото / схема) вместо глухого отказа
assert.equal(
  classifyHttpError(400, 'User location is not supported for the API use.', 'FAILED_PRECONDITION')
    .code,
  'region',
);
assert.equal(classifyHttpError(400, 'API key not valid. Please pass a valid API key.').code, 'auth');
assert.equal(classifyHttpError(400, 'Unable to decode image payload').code, 'bad_image');
assert.equal(
  classifyHttpError(400, 'The specified schema produces a constraint with too many states').code,
  'schema',
);
assert.equal(classifyHttpError(429, 'Quota exceeded').code, 'quota');

// 15. v6.2.4 — Бесконечное колесо времени сна, односторонние упражнения (Правая/Левая), единый фото-сканер и фикс региона
// 15A. Циклическая математика колеса времени (23 ↔ 00 и 59 ↔ 00)
assert.equal(wrapCyclicIndex(24, 24), 0);
assert.equal(wrapCyclicIndex(-1, 24), 23);
assert.equal(wrapCyclicIndex(60, 60), 0);
assert.equal(wrapCyclicIndex(-1, 60), 59);
assert.equal(buildCyclicWheelItems(Array.from({ length: 24 }, (_, i) => i)).length, 24 * WHEEL_COPIES);
assert.equal(buildCyclicWheelItems(Array.from({ length: 60 }, (_, i) => i)).length, 60 * WHEEL_COPIES);
assert.equal(toMiddleCopyIndex(23, 24), WHEEL_MID_COPY * 24 + 23);
assert.equal(isOutsideMiddleCopy(toMiddleCopyIndex(23, 24) + 1, 24), true);
assert.equal(isOutsideMiddleCopy(toMiddleCopyIndex(0, 24), 24), false);
assert.equal(getCenteredVirtualIndex(toMiddleCopyIndex(5, 24) * WHEEL_ITEM_HEIGHT + 3, 24 * WHEEL_COPIES), toMiddleCopyIndex(5, 24));
// Кратчайший путь 23 → 00 должен идти вниз (+1 шаг), а не вверх (-23)
const mid23 = toMiddleCopyIndex(23, 24);
assert.equal(findNearestVirtualIndex(mid23, 0, 24), mid23 + 1);
const mid0 = toMiddleCopyIndex(0, 24);
assert.equal(findNearestVirtualIndex(mid0, 23, 24), mid0 - 1);
// Рецентровка во время флинга сохраняет дробный остаток и возвращает скролл в среднюю копию
const hourCyclePx = 24 * WHEEL_ITEM_HEIGHT;
assert.equal(getFlightRecenterScrollTop(WHEEL_MID_COPY * hourCyclePx + 100, 24), null);
const recenteredLow = getFlightRecenterScrollTop(0.2 * hourCyclePx + 7.5, 24);
assert.ok(recenteredLow !== null);
assert.ok(Math.abs(recenteredLow - (WHEEL_MID_COPY * hourCyclePx + 0.2 * hourCyclePx + 7.5)) < 0.01);

// 15B. Односторонние упражнения и 2-фазный цикл (Правая → Левая → Завершить подход)
const allPerSide = EXERCISES_LIBRARY.filter((e) => e.perSide);
assert.equal(allPerSide.length, 31, 'All 31 unilateral exercises must exist');
assert.equal(
  allPerSide.every((e) => e.unilateral === 'arm' || e.unilateral === 'leg' || e.unilateral === 'side'),
  true,
  'Every perSide exercise must have explicit unilateral type',
);
assert.equal(
  resolveExerciseUnilateral({
    name: 'Жим гантели одной рукой',
    repsLabel: '12',
    muscleGroup: 'shoulders',
  }),
  'arm',
);
assert.equal(
  resolveExerciseUnilateral({
    name: 'Отжимания от пола',
    repsLabel: '12–15',
    muscleGroup: 'chest',
  }),
  null,
);
let uState = createInitialUnilateralState('right');
assert.equal(getActiveUnilateralSide(uState), 'right');
assert.equal(getNextUnilateralSide(uState), 'left');
assert.equal(getUnilateralLabels('arm', getActiveUnilateralSide(uState)).full, 'Правая рука');
// Фаза 1 → Фаза 2: подход НЕ завершается (таймер отдыха не запускается)
const step1 = advanceUnilateralSetPhase(uState);
assert.equal(step1.completed, false);
uState = step1.nextState;
assert.equal(uState.phase, 2);
assert.equal(getActiveUnilateralSide(uState), 'left');
assert.equal(getUnilateralLabels('arm', getActiveUnilateralSide(uState)).full, 'Левая рука');
// Фаза 2 → Завершение подхода и сброс фазы на 1 с сохранением стартовой стороны
const step2 = advanceUnilateralSetPhase(uState);
assert.equal(step2.completed, true);
assert.equal(step2.nextState.phase, 1);
assert.equal(step2.nextState.startSide, 'right');
// Переключение стартовой стороны на левую
const swappedStart = toggleUnilateralStartSide(createInitialUnilateralState('right'));
assert.equal(getActiveUnilateralSide(swappedStart), 'left');
assert.equal(getNextUnilateralSide(swappedStart), 'right');

// 15C. Единый умный фото-сканер (dish_photo / label_table / front_pack / order_screenshot)
const unifiedLabelTable = sanitizeUnifiedPhotoResult({
  isEdible: true,
  rejectionReason: '',
  inputKind: 'label_table',
  dishName: 'Творог 5% Простоквашино',
  labelProductName: 'Творог 5%',
  labelBrand: 'Простоквашино',
  labelUnit: 'g',
  kcalPer100: 121,
  proteinPer100: 16,
  fatPer100: 5,
  carbsPer100: 3,
  packageAmount: 180,
  servingAmount: 180,
  packageAmountEstimated: false,
  ingredientsText: 'Творог, сливки',
  compositionSummary: 'Высокобелковый продукт.',
  grams: 180,
  kcal: 218,
  protein: 29,
  fat: 9,
  carbs: 5,
  confidence: 'high',
});
assert.equal(unifiedLabelTable.inputKind, 'label_table');
assert.equal(unifiedLabelTable.contextTag, 'Этикетка');
assert.equal(unifiedLabelTable.labelData?.isLabel, true);
assert.equal(unifiedLabelTable.labelData?.recognitionSource, 'table');
assert.equal(unifiedLabelTable.labelData?.packageAmount, 180);

const unifiedFrontPack = sanitizeUnifiedPhotoResult({
  isEdible: true,
  rejectionReason: '',
  inputKind: 'front_pack',
  dishName: 'Энергетик Баста Спелая вишня',
  labelProductName: 'Энергетик Спелая вишня',
  labelBrand: 'Баста',
  labelUnit: 'ml',
  kcalPer100: 45,
  proteinPer100: 0,
  fatPer100: 0,
  carbsPer100: 11,
  packageAmount: 450,
  packageAmountEstimated: true,
  ingredientsText: '',
  compositionSummary: 'Энергетический напиток 450 мл.',
  grams: 450,
  kcal: 203,
  protein: 0,
  fat: 0,
  carbs: 50,
  confidence: 'medium',
});
assert.equal(unifiedFrontPack.inputKind, 'front_pack');
assert.equal(unifiedFrontPack.contextTag, 'Упаковка');
assert.equal(unifiedFrontPack.labelData?.recognitionSource, 'front_pack');
assert.equal(unifiedFrontPack.labelData?.packageAmountEstimated, true);
assert.equal(unifiedFrontPack.hydrationMl, 360);

const unifiedWaterPhoto = sanitizeUnifiedPhotoResult({
  isEdible: true,
  rejectionReason: '',
  inputKind: 'dish_photo',
  dishName: 'Вода питьевая 300 мл',
  grams: 300,
  kcal: 0,
  protein: 0,
  fat: 0,
  carbs: 0,
  confidence: 'high',
  drinkVolumeMl: 300,
  drinkName: 'Вода',
  drinkCategory: 'water',
  hydrationMl: 300,
  ingredients: [{ name: 'Вода питьевая', grams: 300, isLiquid: true, kcal: 0, protein: 0, fat: 0, carbs: 0 }],
  questions: [],
});
assert.equal(unifiedWaterPhoto.contextTag, 'Напиток');
assert.equal(unifiedWaterPhoto.isPureWater, true);
assert.equal(unifiedWaterPhoto.hydrationMl, 300);

// 15D. Строгий классификатор региональной ошибки (нет ложных срабатываний на обычный FAILED_PRECONDITION / region) + прокси
assert.equal(
  classifyHttpError(400, 'Model precondition failed for schema constraint', 'FAILED_PRECONDITION').code,
  'schema',
  'Generic FAILED_PRECONDITION without geo message must NOT be misclassified as region',
);
assert.equal(
  classifyHttpError(400, 'Invalid region_of_interest bounding box', 'INVALID_ARGUMENT').code,
  'schema',
  'Unrelated word "region" must NOT be misclassified as region error',
);
assert.equal(
  classifyHttpError(400, 'User location is not supported for the API use.', 'FAILED_PRECONDITION').code,
  'region',
);
assert.equal(classifyHttpError(400, 'User location is not supported for the API use.').retryable, true);
assert.equal(classifyHttpError(503, 'Service temporarily unavailable').code, 'server');
assert.deepEqual(
  getConfiguredProxyBaseUrls('https://p1.example.workers.dev/, https://p2.example.workers.dev'),
  ['https://p1.example.workers.dev', 'https://p2.example.workers.dev'],
);
assert.equal(
  buildGeminiEndpoint('gemini-3.5-flash-lite', 'https://p1.example.workers.dev/'),
  'https://p1.example.workers.dev/v1beta/models/gemini-3.5-flash-lite:generateContent',
);

console.log('ALL_MIGRATION_V18_AND_SLEEP_MATH_TESTS_PASSED');
