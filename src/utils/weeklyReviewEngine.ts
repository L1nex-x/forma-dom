import { getExerciseById } from '../data/exercises';
import { calculateDailyNutritionTotals } from '../data/nutrition';
import type { AppState, CompletedWorkoutLog } from '../types/app';
import { analyzeAthleticBackground } from './athleticBackgroundEngine';
import { computeAutoWaterNorm, FITNESS_GOAL_META, getLatestWeightKg } from './autoNorms';
import { formatShortDate, getIsoWeekKey, parseDateKey, toDateKey } from './dates';
import { SYSTEM_GEMINI_MODEL } from './foodVision';

const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${SYSTEM_GEMINI_MODEL}:generateContent`;

export interface WeeklyMetricRing {
  id: 'workouts' | 'nutrition' | 'water' | 'sleep';
  label: string;
  valueText: string;
  subText: string;
  progress: number;
  colorVar: string;
}

export interface WeeklyReviewReport {
  weekOffset: number;
  weekKey: string;
  rangeLabel: string;
  startDateKey: string;
  endDateKey: string;
  hasAnyData: boolean;
  overallScore: number;
  tone: 'great' | 'good' | 'mixed' | 'recovery';
  verdictTitle: string;
  verdictSummary: string;
  rings: WeeklyMetricRing[];
  wins: string[];
  growth: string[];
  gaps: string[];
  nextWeekFocus: string[];
  /** Сырые метрики для ИИ-комментария */
  metrics: {
    workoutsDone: number;
    workoutsTarget: number;
    totalSets: number;
    avgKcal: number | null;
    avgProtein: number | null;
    avgWaterLiters: number | null;
    avgSleepHours: number | null;
    prCount: number;
    limitExercisesCount: number;
  };
}

function getMondayOfOffsetWeek(now: Date, weekOffset: number): Date {
  const day = now.getDay();
  const monDelta = (day + 6) % 7;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - monDelta - weekOffset * 7);
}

function getWeekDateKeys(monday: Date): string[] {
  const keys: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    keys.push(toDateKey(d));
  }
  return keys;
}

function sumExerciseTotalReps(log: CompletedWorkoutLog, exId: string): number {
  const sets = log.exercises[exId] ?? [];
  return sets.reduce((sum, s) => sum + (s.completed ? s.reps : 0), 0);
}

/**
 * Определяет, нужно ли показать баннер «Итог недели готов» на главном экране «Сегодня»:
 * — в воскресенье вечером (с 17:00) за текущую неделю (offset = 0);
 * — в понедельник в течение дня за прошлую неделю (offset = 1);
 * — скрывается сразу после просмотра (`lastViewedWeeklyReviewKey === weekKey`).
 */
export function shouldPromptWeeklyReviewOnToday(
  state: AppState,
  now: Date = new Date(),
): { shouldShow: boolean; weekOffset: number; weekKey: string } {
  const day = now.getDay(); // 0 = Sun, 1 = Mon
  const hour = now.getHours();

  let weekOffset = -1;
  if (day === 0 && hour >= 17) {
    weekOffset = 0;
  } else if (day === 1) {
    weekOffset = 1;
  }

  if (weekOffset < 0) {
    return { shouldShow: false, weekOffset: 0, weekKey: getIsoWeekKey(now) };
  }

  const monday = getMondayOfOffsetWeek(now, weekOffset);
  const weekKey = getIsoWeekKey(monday);
  const alreadyViewed = state.lastViewedWeeklyReviewKey === weekKey;

  return {
    shouldShow: !alreadyViewed,
    weekOffset,
    weekKey,
  };
}

/**
 * Честный офлайн-движок подробного «Итога недели» (v5.0):
 * сравнивает неделю с целями и предыдущей неделей и собирает 4 конкретных блока.
 */
export function computeWeeklyReview(
  state: AppState,
  weekOffset = 0,
  now: Date = new Date(),
): WeeklyReviewReport {
  const todayKey = toDateKey(now);
  const monday = getMondayOfOffsetWeek(now, weekOffset);
  const weekKeys = getWeekDateKeys(monday);
  const weekSet = new Set(weekKeys);
  const weekKey = getIsoWeekKey(monday);
  const startDateKey = weekKeys[0];
  const endDateKey = weekKeys[6];
  const rangeLabel = `${formatShortDate(startDateKey)} – ${formatShortDate(endDateKey)}`;

  // Прошлая неделя (для честного сравнения «где прибавил / где сбавил»)
  const prevMonday = getMondayOfOffsetWeek(now, weekOffset + 1);
  const prevWeekSet = new Set(getWeekDateKeys(prevMonday));

  // Сколько дней этой недели уже прошло (если смотрим текущую неделю)
  const elapsedDays =
    weekOffset === 0 ? Math.max(1, weekKeys.filter((k) => k <= todayKey).length) : 7;

  const workoutsThisWeek = state.workoutHistory.filter((w) => weekSet.has(w.dateKey));
  const workoutsPrevWeek = state.workoutHistory.filter((w) => prevWeekSet.has(w.dateKey));

  const workoutsTarget = Math.max(2, Math.min(6, state.profile.workoutsPerWeek || 4));
  const workoutsDone = workoutsThisWeek.length;
  const totalSets = workoutsThisWeek.reduce((s, w) => s + w.totalSetsDone, 0);

  // Агрегация дневников питания, воды, сна и добавок за выбранную неделю
  const weightKg = getLatestWeightKg(state.weightEntries, state.profile.startWeightKg);
  const athleticBg = analyzeAthleticBackground(state.profile);
  const baseWaterMl = computeAutoWaterNorm(
    weightKg,
    false,
    athleticBg.activeSportBonusWaterMl,
  ).effectiveMl;

  let foodDays = 0;
  let kcalSum = 0;
  let proteinSum = 0;
  let waterDaysLogged = 0;
  let waterDaysHit = 0;
  let waterMlSum = 0;
  let sleepDays = 0;
  let sleepMinSum = 0;
  let sleepGoodDays = 0;

  for (const dk of weekKeys) {
    if (dk > todayKey) continue;
    const log = state.dailyLogs[dk];
    if (!log) continue;

    const totals = calculateDailyNutritionTotals(
      log.selectedMealPlanId,
      log.mealsDone,
      log.freeFoodEntries,
    );
    if (totals.kcal >= 450) {
      foodDays += 1;
      kcalSum += totals.kcal;
      proteinSum += totals.protein;
    }

    if (log.waterMl > 0) {
      waterDaysLogged += 1;
      waterMlSum += log.waterMl;
      if (log.waterMl >= baseWaterMl * 0.9) {
        waterDaysHit += 1;
      }
    }

    if (log.sleep?.durationMinutes && log.sleep.durationMinutes >= 180) {
      sleepDays += 1;
      sleepMinSum += log.sleep.durationMinutes;
      if (log.sleep.durationMinutes >= 440) {
        sleepGoodDays += 1;
      }
    }
  }

  const avgKcal = foodDays > 0 ? Math.round(kcalSum / foodDays) : null;
  const avgProtein = foodDays > 0 ? Math.round(proteinSum / foodDays) : null;
  const avgWaterLiters =
    waterDaysLogged > 0 ? Math.round((waterMlSum / waterDaysLogged / 1000) * 10) / 10 : null;
  const avgSleepMin = sleepDays > 0 ? Math.round(sleepMinSum / sleepDays) : null;
  const avgSleepHours = avgSleepMin !== null ? Math.round((avgSleepMin / 60) * 10) / 10 : null;

  // Проверяем PR, апгрейды и тяжёлые/предельные упражнения этой недели
  const priorLogs = state.workoutHistory.filter((w) => w.dateKey < startDateKey);
  const priorBestByEx = new Map<string, number>();
  for (const log of priorLogs) {
    for (const exId of Object.keys(log.exercises)) {
      const total = sumExerciseTotalReps(log, exId);
      if (total > (priorBestByEx.get(exId) ?? 0)) {
        priorBestByEx.set(exId, total);
      }
    }
  }

  const prNames: string[] = [];
  const limitNames: string[] = [];
  const seenPr = new Set<string>();
  const seenLimit = new Set<string>();

  for (const log of workoutsThisWeek) {
    for (const exId of Object.keys(log.exercises)) {
      const total = sumExerciseTotalReps(log, exId);
      const prevBest = priorBestByEx.get(exId) ?? 0;
      const exObj = getExerciseById(exId, state.customExercises);
      const exName = exObj?.name ?? exId;

      if (prevBest > 0 && total > prevBest && !seenPr.has(exId)) {
        seenPr.add(exId);
        prNames.push(exName);
      }

      const effort = log.exerciseEffort?.[exId];
      if (effort === 'limit' && !seenLimit.has(exId)) {
        seenLimit.add(exId);
        limitNames.push(exName);
      }
    }
  }

  const weekLevelUps = state.levelUpHistory.filter((lu) => weekSet.has(lu.dateKey));

  // Динамика веса за неделю
  const weightsThisWeek = state.weightEntries
    .filter((e) => weekSet.has(e.dateKey))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const priorWeights = state.weightEntries
    .filter((e) => e.dateKey < startDateKey)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const prevWeight = priorWeights[priorWeights.length - 1]?.kg ?? null;
  const endWeight = weightsThisWeek[weightsThisWeek.length - 1]?.kg ?? null;
  const weightDelta =
    prevWeight !== null && endWeight !== null
      ? Math.round((endWeight - prevWeight) * 10) / 10
      : null;

  // Считаем 4 кольца метрик (0..1)
  const expectedWorkoutsSoFar =
    weekOffset === 0 ? Math.max(1, Math.round((workoutsTarget * elapsedDays) / 7)) : workoutsTarget;
  const workoutProgress = Math.min(1, workoutsDone / Math.max(1, expectedWorkoutsSoFar));

  const proteinTargetMin = state.profile.proteinMin;
  const kcalMid = Math.round((state.profile.kcalMin + state.profile.kcalMax) / 2);
  const nutritionProgress =
    avgProtein !== null && avgKcal !== null
      ? Math.min(
          1,
          Math.min(1, avgProtein / Math.max(1, proteinTargetMin)) * 0.6 +
            Math.max(0, 1 - Math.abs(avgKcal - kcalMid) / Math.max(400, kcalMid * 0.35)) * 0.4,
        )
      : 0;

  const waterProgress =
    waterDaysLogged > 0 ? Math.min(1, waterDaysHit / Math.max(1, elapsedDays)) : 0;
  const sleepProgress = avgSleepMin !== null ? Math.min(1, avgSleepMin / 480) : 0;

  const rings: WeeklyMetricRing[] = [
    {
      id: 'workouts',
      label: 'Тренировки',
      valueText: `${workoutsDone}/${workoutsTarget}`,
      subText: totalSets > 0 ? `${totalSets} подх.` : 'нет записей',
      progress: workoutProgress,
      colorVar: 'var(--accent)',
    },
    {
      id: 'nutrition',
      label: 'Питание',
      valueText: avgProtein !== null ? `${avgProtein} г Б` : '—',
      subText: avgKcal !== null ? `~${avgKcal} ккал` : 'нет записей',
      progress: nutritionProgress,
      colorVar: 'var(--sage)',
    },
    {
      id: 'water',
      label: 'Вода',
      valueText: avgWaterLiters !== null ? `${avgWaterLiters.toFixed(1).replace('.', ',')} л` : '—',
      subText: `${waterDaysHit}/${elapsedDays} дн. в цель`,
      progress: waterProgress,
      colorVar: 'var(--water)',
    },
    {
      id: 'sleep',
      label: 'Сон',
      valueText: avgSleepHours !== null ? `${avgSleepHours.toFixed(1).replace('.', ',')} ч` : '—',
      subText: sleepDays > 0 ? `${sleepGoodDays} дн. ≥7,3ч` : 'нет записей',
      progress: sleepProgress,
      colorVar: 'var(--sleep)',
    },
  ];

  const hasAnyData = workoutsDone > 0 || foodDays > 0 || waterDaysLogged > 0 || sleepDays > 0;

  const activeRingWeights = [
    { p: workoutProgress, w: 0.38 },
    { p: foodDays > 0 ? nutritionProgress : 0, w: foodDays > 0 ? 0.24 : 0 },
    { p: waterDaysLogged > 0 ? waterProgress : 0, w: waterDaysLogged > 0 ? 0.19 : 0 },
    { p: sleepDays > 0 ? sleepProgress : 0, w: sleepDays > 0 ? 0.19 : 0 },
  ];
  const totalWeight = activeRingWeights.reduce((s, r) => s + r.w, 0) || 1;
  const overallScore = hasAnyData
    ? Math.round((activeRingWeights.reduce((s, r) => s + r.p * r.w, 0) / totalWeight) * 100)
    : 0;

  // ==================== 4 ЧЕСТНЫХ БЛОКА РАЗБОРА ====================
  const wins: string[] = [];
  const growth: string[] = [];
  const gaps: string[] = [];
  const nextWeekFocus: string[] = [];

  // 1. Где ты молодец
  if (workoutsDone >= workoutsTarget) {
    wins.push(
      `Закрыт полный план тренировок: ${workoutsDone} из ${workoutsTarget} (${totalSets} рабочих подходов).`,
    );
  } else if (workoutsDone > 0 && workoutsDone >= expectedWorkoutsSoFar) {
    wins.push(`Идёшь ровно по графику тренировок: ${workoutsDone} (${totalSets} подходов).`);
  }

  if (avgProtein !== null && avgProtein >= proteinTargetMin) {
    wins.push(
      `Стабильный белок: в среднем ${avgProtein} г/день (норма от ${proteinTargetMin} г закрыта).`,
    );
  }

  if (waterDaysHit >= Math.ceil(elapsedDays * 0.7) && waterDaysLogged > 0) {
    wins.push(`Хороший водный режим: норма воды закрыта в ${waterDaysHit} из ${elapsedDays} дней.`);
  }

  if (avgSleepMin !== null && avgSleepMin >= 450) {
    wins.push(
      `Качественный сон: в среднем ${avgSleepHours?.toFixed(1).replace('.', ',')} ч за ночь.`,
    );
  }

  if (prNames.length > 0) {
    wins.push(
      `Новые личные рекорды (${prNames.length}): ${prNames.slice(0, 2).join(', ')}${prNames.length > 2 ? ' и др.' : ''}.`,
    );
  }

  if (athleticBg.muscleMemoryActive && state.workoutHistory.length <= 8 && workoutsDone >= 2) {
    wins.push(
      `Уверенный возврат после спортивного опыта (${athleticBg.summaryBadge ?? 'мышечная память'}) — тело быстро вспоминает ритм.`,
    );
  }

  if (wins.length === 0 && hasAnyData) {
    wins.push(
      'Ты продолжаешь вести дневник и держать ритм — регулярная фиксация сама по себе двигает результат.',
    );
  }

  // 2. Где прибавил
  if (workoutsDone > workoutsPrevWeek.length && workoutsPrevWeek.length > 0) {
    growth.push(
      `Тренировок больше, чем на прошлой неделе: ${workoutsDone} против ${workoutsPrevWeek.length}.`,
    );
  }
  const prevTotalSets = workoutsPrevWeek.reduce((s, w) => s + w.totalSetsDone, 0);
  if (totalSets > prevTotalSets && prevTotalSets > 0) {
    growth.push(
      `Рабочий объём вырос: ${totalSets} подходов против ${prevTotalSets} на прошлой неделе (+${totalSets - prevTotalSets}).`,
    );
  }
  if (weekLevelUps.length > 0) {
    growth.push(
      `Переход на более сложный уровень: ${weekLevelUps
        .map((u) => `«${u.toName}»`)
        .slice(0, 2)
        .join(', ')}.`,
    );
  }
  if (prNames.length > 0) {
    growth.push(`Выросла сила/повторения в: ${prNames.slice(0, 3).join(', ')}.`);
  }
  if (weightDelta !== null && Math.abs(weightDelta) >= 0.2) {
    const sign = weightDelta > 0 ? '+' : '';
    const goal = state.profile.goal ?? 'tone';
    const aligned =
      (goal === 'bulk' && weightDelta > 0) ||
      (goal === 'cut' && weightDelta < 0) ||
      (goal === 'recomp' && Math.abs(weightDelta) <= 0.4);
    if (aligned) {
      growth.push(
        `Вес движется точно к цели (${FITNESS_GOAL_META[goal].shortLabel.toLowerCase()}): ${sign}${weightDelta.toFixed(1).replace('.', ',')} кг за неделю.`,
      );
    }
  }
  if (growth.length === 0 && hasAnyData) {
    growth.push('Неделя прошла в стабильном режиме закрепления техники и базового объёма.');
  }

  // 3. Где сбавил / недобрал
  if (workoutsDone < expectedWorkoutsSoFar && !state.sickMode.active) {
    const missed = expectedWorkoutsSoFar - workoutsDone;
    gaps.push(
      `Не хватило ${missed} трен. до плана (${workoutsDone} из ${expectedWorkoutsSoFar}${weekOffset === 0 ? ' к сегодняшнему дню' : ''}).`,
    );
  }

  if (avgProtein !== null && avgProtein < proteinTargetMin - 8) {
    const gapG = proteinTargetMin - avgProtein;
    gaps.push(
      `Белка в среднем ${avgProtein} г при цели от ${proteinTargetMin} г — не хватало ~${gapG} г/день.`,
    );
  } else if (foodDays === 0) {
    gaps.push('Питание на этой неделе не фиксировалось — не видно реального баланса КБЖУ.');
  }

  if (avgKcal !== null && avgKcal < state.profile.kcalMin - 200) {
    gaps.push(
      `Калорийность просела: ~${avgKcal} ккал/день при коридоре ${state.profile.kcalMin}–${state.profile.kcalMax}.`,
    );
  } else if (avgKcal !== null && avgKcal > state.profile.kcalMax + 250) {
    gaps.push(
      `Калорийность выше коридора: ~${avgKcal} ккал/день (норма до ${state.profile.kcalMax}).`,
    );
  }

  if (limitNames.length > 0) {
    gaps.push(
      `На пределе дались: ${limitNames.slice(0, 2).join(', ')} — движок уже мягко скорректирует их в следующей сессии.`,
    );
  }

  if (avgSleepMin !== null && avgSleepMin < 410) {
    gaps.push(
      `Недосып: в среднем ${avgSleepHours?.toFixed(1).replace('.', ',')} ч — при < 7 ч восстановление мышц замедляется.`,
    );
  }

  if (waterDaysLogged > 0 && waterDaysHit < Math.floor(elapsedDays * 0.5)) {
    gaps.push(
      `Вода: норма закрывалась только в ${waterDaysHit} из ${elapsedDays} дней (в среднем ${avgWaterLiters?.toFixed(1).replace('.', ',')} л).`,
    );
  }

  if (gaps.length === 0 && hasAnyData) {
    gaps.push(
      'Явных провалов на этой неделе нет — баланс нагрузки, еды и восстановления выдержан.',
    );
  }

  // 4. Фокус на следующую неделю (2–3 конкретных шага)
  if (avgProtein !== null && avgProtein < proteinTargetMin - 8) {
    const gapG = proteinTargetMin - avgProtein;
    nextWeekFocus.push(
      `Закрывай белок (+${gapG} г/день): пользуйся кнопкой «Добор дня» вечером (творог, йогурт или порция курицы).`,
    );
  }
  if (workoutsDone < workoutsTarget && !state.sickMode.active) {
    nextWeekFocus.push(
      `В загруженные дни не пропускай полностью — включай «План Б · 15 мин», чтобы сохранить темп и стрик.`,
    );
  }
  if (avgSleepMin !== null && avgSleepMin < 420) {
    nextWeekFocus.push(
      'Сдвинь отбой на 30 минут раньше хотя бы в 4 днях недели — силовые сразу пойдут легче.',
    );
  }
  if (waterDaysHit < Math.ceil(elapsedDays * 0.6)) {
    nextWeekFocus.push(
      'Выпивай первый стакан 250–500 мл сразу после пробуждения — так дневная авто-норма закроется без усилий.',
    );
  }
  if (limitNames.length > 0) {
    nextWeekFocus.push(
      `В «${limitNames[0]}» прими предложенное упрощение или шаг веса ниже и пройди чисто все 3 подхода.`,
    );
  }
  if (nextWeekFocus.length < 2) {
    nextWeekFocus.push(
      'Сохраняй текущий ритм тренировок и добавляй +1 повторение или шаг веса там, где стояло «Легко».',
    );
  }

  // Итоговый вердикт недели
  let tone: WeeklyReviewReport['tone'] = 'good';
  let verdictTitle = 'Рабочая сильная неделя';
  let verdictSummary = 'База выполнена, форма стабильно движется вверх.';

  if (!hasAnyData) {
    tone = 'recovery';
    verdictTitle = 'За эту неделю пока мало записей';
    verdictSummary =
      'Отмечай тренировки, воду, сон и еду — и здесь появится честный разбор по цифрам.';
  } else if (state.sickMode.active) {
    tone = 'recovery';
    verdictTitle = 'Неделя восстановления';
    verdictSummary =
      'Серия защищена паузой — главный фокус сейчас на воде, сне и спокойном возврате.';
  } else if (overallScore >= 82) {
    tone = 'great';
    verdictTitle = 'Мощная неделя — почти идеальный ритм';
    verdictSummary = `Индекс недели ${overallScore}/100: отличная дисциплина по нагрузке и режиму.`;
  } else if (overallScore >= 60) {
    tone = 'good';
    verdictTitle = 'Хорошая рабочая неделя';
    verdictSummary = `Индекс ${overallScore}/100 — фундамент на месте, есть 1–2 понятные точки роста.`;
  } else {
    tone = 'mixed';
    verdictTitle = 'Непростая неделя — перезапускаем ритм';
    verdictSummary = `Индекс ${overallScore}/100: без чувства вины, берём фокус на 2 простых шага ниже.`;
  }

  return {
    weekOffset,
    weekKey,
    rangeLabel,
    startDateKey,
    endDateKey,
    hasAnyData,
    overallScore,
    tone,
    verdictTitle,
    verdictSummary,
    rings,
    wins: wins.slice(0, 4),
    growth: growth.slice(0, 4),
    gaps: gaps.slice(0, 4),
    nextWeekFocus: nextWeekFocus.slice(0, 3),
    metrics: {
      workoutsDone,
      workoutsTarget,
      totalSets,
      avgKcal,
      avgProtein,
      avgWaterLiters,
      avgSleepHours,
      prCount: prNames.length,
      limitExercisesCount: limitNames.length,
    },
  };
}

/**
 * Опциональный 1-тап «Личный разбор от ИИ-тренера» по цифрам выбранной недели (Gemini 3.5 Flash-Lite).
 */
export async function generateAiWeeklyCoachComment(
  review: WeeklyReviewReport,
  state: AppState,
): Promise<string> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Для разбора от ИИ-тренера нужен интернет.');
  }
  const key =
    typeof import.meta.env.VITE_GEMINI_API_KEY === 'string'
      ? import.meta.env.VITE_GEMINI_API_KEY.trim()
      : '';
  if (!key) {
    throw new Error('ИИ-тренер временно недоступен в этой сборке.');
  }

  const goalLabel = FITNESS_GOAL_META[state.profile.goal ?? 'tone'].label;
  const athleticBg = analyzeAthleticBackground(state.profile);
  const bgLine = athleticBg.hasBackground ? `\n- Спортивный фон: ${athleticBg.promptSummary}` : '';
  const prompt = `Ты — спокойный, честный и практичный персональный тренер (без воды, канцеляризмов и фальшивой патетики).
Дай короткий живой разбор недели (ровно 3–4 коротких предложения на русском, без списков и markdown) по реальным цифрам подопечного:
- Период: ${review.rangeLabel}
- Возраст: ${state.profile.age} лет, цель: ${goalLabel}${bgLine}
- Тренировки: ${review.metrics.workoutsDone} из ${review.metrics.workoutsTarget} (${review.metrics.totalSets} подходов, PR: ${review.metrics.prCount}, на пределе: ${review.metrics.limitExercisesCount})
- Среднее питание: ${review.metrics.avgKcal ?? 'нет данных'} ккал, белок ${review.metrics.avgProtein ?? 'нет данных'} г (цель от ${state.profile.proteinMin} г)
- Средняя вода: ${review.metrics.avgWaterLiters ?? 'нет данных'} л, сон: ${review.metrics.avgSleepHours ?? 'нет данных'} ч
- Плюсы недели: ${review.wins.join(' ')}
- Пробелы: ${review.gaps.join(' ')}

Похвали за конкретный факт, честно назови главный рычаг на следующую неделю и дай один практичный совет. Если возраст < 18 — тон особенно бережный и без крайностей.`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20000);
  try {
    const resp = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.45, maxOutputTokens: 280 },
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      throw new Error(`Сервис ИИ-тренера вернул HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const text = parts
      .filter((p) => typeof p.text === 'string' && !p.thought)
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    if (!text) {
      throw new Error('Не удалось получить комментарий. Попробуй ещё раз.');
    }
    return text.replace(/[*#_`]/g, '').trim();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Превышено время ожидания ответа ИИ-тренера.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Вспомогательный форматтер подписи в переключателе архива недель */
export function getWeekOffsetLabel(weekOffset: number, now: Date = new Date()): string {
  if (weekOffset === 0) return 'Эта';
  if (weekOffset === 1) return 'Прошлая';
  const monday = getMondayOfOffsetWeek(now, weekOffset);
  return formatShortDate(toDateKey(parseDateKey(toDateKey(monday))));
}
