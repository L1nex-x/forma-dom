import type { AppState, SessionEffortRating } from '../types/app';
import { analyzeAthleticBackground } from './athleticBackgroundEngine';
import { daysBetween, parseDateKey, toDateKey } from './dates';
import { inferSessionEffortFromExercises } from './progressionEngine';
import { formatSleepDuration, getNapsMinutes, hasMainSleepInterval } from './sleep';

export type ReadinessTier = 'peak' | 'steady' | 'gentle' | 'recover';

export interface ReadinessFactor {
  id: 'sleep' | 'load' | 'mode' | 'hydration';
  label: string;
  valueLabel: string;
  /** Влияние в баллах (−40 .. +20) */
  delta: number;
  tone: 'good' | 'neutral' | 'caution';
}

export interface DailyReadinessReport {
  score: number;
  tier: ReadinessTier;
  statusLabel: string;
  shortLabel: string;
  advice: string;
  factors: ReadinessFactor[];
  sleepFromBackground: boolean;
}

function getOffsetDateKey(baseDateKey: string, deltaDays: number): string {
  const d = parseDateKey(baseDateKey);
  d.setDate(d.getDate() + deltaDays);
  return toDateKey(d);
}

function countConsecutiveTrainingDays(state: AppState, todayKey: string): number {
  const dates = new Set(state.workoutHistory.map((w) => w.dateKey));
  let streak = 0;
  for (let offset = 1; offset <= 7; offset += 1) {
    const dk = getOffsetDateKey(todayKey, -offset);
    if (dates.has(dk)) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Индекс готовности дня (0–100) на основе реальных данных приложения:
 * 1) сон прошлой ночью + 3-дневный фон;
 * 2) тяжесть последних 1–2 тренировок (RPE / sessionEffort) и подряд идущие дни;
 * 3) режим паузы/болезни или период мягкого вкатывания;
 * 4) вода и базовое восстановление за вчера.
 */
export function computeDailyReadiness(
  state: AppState,
  todayKey: string = toDateKey(),
): DailyReadinessReport {
  const factors: ReadinessFactor[] = [];
  let score = 74;

  // ==================== 1. СОН (прошлая ночь + досыпы + 3-дневный фон) ====================
  const todaySleep = state.dailyLogs[todayKey]?.sleep;
  const todayHasMainSleep = hasMainSleepInterval(todaySleep);
  const todaySleepMin =
    todaySleep && todayHasMainSleep && todaySleep.durationMinutes > 0
      ? todaySleep.durationMinutes
      : null;
  const todayNapOnlyMin = todaySleep && !todayHasMainSleep ? getNapsMinutes(todaySleep) : 0;

  const bgSleepMins: number[] = [];
  for (let off = 1; off <= 3; off += 1) {
    const s = state.dailyLogs[getOffsetDateKey(todayKey, -off)]?.sleep;
    const m = s && hasMainSleepInterval(s) ? s.durationMinutes : undefined;
    if (typeof m === 'number' && m >= 120 && m <= 1200) {
      bgSleepMins.push(m);
    }
  }
  const avg3Min =
    bgSleepMins.length > 0
      ? Math.round(bgSleepMins.reduce((a, b) => a + b, 0) / bgSleepMins.length)
      : null;

  const sleepFromBackground = todaySleepMin === null;
  const effectiveSleepMin = todaySleepMin ?? avg3Min;

  let sleepDelta = 0;
  let sleepValue = 'нет записи';
  let sleepTone: ReadinessFactor['tone'] = 'neutral';

  if (effectiveSleepMin !== null) {
    const formatted = formatSleepDuration(effectiveSleepMin);
    sleepValue = sleepFromBackground
      ? todayNapOnlyMin > 0
        ? `${formatted} (фон) + ${formatSleepDuration(todayNapOnlyMin, true)}`
        : `${formatted} (фон 3 дн.)`
      : formatted;
    if (effectiveSleepMin >= 465) {
      // ≥ 7ч 45м
      sleepDelta = sleepFromBackground ? 11 : 15;
      sleepTone = 'good';
    } else if (effectiveSleepMin >= 420) {
      // 7ч – 7ч 44м
      sleepDelta = sleepFromBackground ? 6 : 9;
      sleepTone = 'good';
    } else if (effectiveSleepMin >= 360) {
      // 6ч – 6ч 59м
      sleepDelta = -4;
      sleepTone = 'neutral';
    } else {
      // < 6ч
      sleepDelta = -18;
      sleepTone = 'caution';
    }
    if (sleepFromBackground && todayNapOnlyMin >= 20) {
      sleepDelta += 3;
    }
    // Если сегодня выспался, но 3-дневный фон слабый — лёгкая поправка
    if (!sleepFromBackground && avg3Min !== null && avg3Min < 360) {
      sleepDelta -= 5;
    }
  } else if (todayNapOnlyMin > 0) {
    sleepDelta = todayNapOnlyMin >= 20 ? 4 : 2;
    sleepValue = `досып +${formatSleepDuration(todayNapOnlyMin, true)}`;
    sleepTone = 'good';
  } else if (state.dailyLogs[todayKey]?.sleepChecked) {
    sleepDelta = 6;
    sleepValue = 'режим отмечен';
    sleepTone = 'good';
  }

  score += sleepDelta;
  factors.push({
    id: 'sleep',
    label: 'Сон',
    valueLabel: sleepValue,
    delta: sleepDelta,
    tone: sleepTone,
  });

  // ==================== 2. НАГРУЗКА (последние 1–2 тренировки + подряд идущие дни) ====================
  const recentFull = state.workoutHistory.filter((l) => !l.isPlanB && !l.isDeload).slice(0, 2);
  const consecutiveDays = countConsecutiveTrainingDays(state, todayKey);
  const lastLog = recentFull[0] ?? null;
  const daysSinceLast = lastLog ? Math.max(0, daysBetween(lastLog.dateKey, todayKey)) : null;

  let loadDelta = 0;
  let loadValue = 'свежий фон';
  let loadTone: ReadinessFactor['tone'] = 'good';

  if (lastLog && daysSinceLast !== null) {
    const feel: SessionEffortRating =
      lastLog.sessionEffort ?? inferSessionEffortFromExercises(lastLog.exerciseEffort);

    if (daysSinceLast <= 1) {
      if (feel === 'too-hard') {
        loadDelta -= 18;
        loadValue = 'вчера «Слишком тяжело»';
        loadTone = 'caution';
      } else if (feel === 'hard') {
        loadDelta -= 10;
        loadValue = 'вчера «Тяжело»';
        loadTone = 'caution';
      } else if (feel === 'easy') {
        loadDelta += 6;
        loadValue = 'вчера «Легко»';
        loadTone = 'good';
      } else {
        loadDelta += 2;
        loadValue = 'вчера «Оптимально»';
        loadTone = 'neutral';
      }
    } else if (daysSinceLast === 2) {
      loadDelta += feel === 'too-hard' ? -5 : 7;
      loadValue = feel === 'too-hard' ? '2 дн. после тяжёлой' : '2 дн. восстановления';
      loadTone = feel === 'too-hard' ? 'neutral' : 'good';
    } else {
      loadDelta += 8;
      loadValue = `${daysSinceLast} дн. без тяжёлых`;
      loadTone = 'good';
    }

    if (consecutiveDays >= 3) {
      loadDelta -= 10;
      loadValue = `${consecutiveDays} дня подряд`;
      loadTone = 'caution';
    } else if (recentFull.length === 2) {
      const prev2Feel =
        recentFull[1].sessionEffort ??
        inferSessionEffortFromExercises(recentFull[1].exerciseEffort);
      if (
        (feel === 'hard' || feel === 'too-hard') &&
        (prev2Feel === 'hard' || prev2Feel === 'too-hard')
      ) {
        loadDelta -= 6;
      }
    }
  } else {
    loadDelta += 6;
  }

  score += loadDelta;
  factors.push({
    id: 'load',
    label: 'Нагрузка',
    valueLabel: loadValue,
    delta: loadDelta,
    tone: loadTone,
  });

  // ==================== 3. РЕЖИМ (Болезнь / Пауза / Плавный возврат / Разгрузка) ====================
  let modeDelta = 0;
  let modeValue = 'обычный режим';
  let modeTone: ReadinessFactor['tone'] = 'neutral';

  if (state.sickMode.active) {
    modeDelta = -40;
    modeValue = 'режим паузы / болезни';
    modeTone = 'caution';
  } else if (state.sickMode.rampUpRemaining > 0) {
    modeDelta = -14;
    modeValue = `мягкий возврат (ост. ${state.sickMode.rampUpRemaining})`;
    modeTone = 'caution';
  } else if (state.deloadActive) {
    modeDelta = -8;
    modeValue = 'разгрузочная неделя';
    modeTone = 'neutral';
  }

  score += modeDelta;
  if (modeDelta !== 0) {
    factors.push({
      id: 'mode',
      label: 'Режим',
      valueLabel: modeValue,
      delta: modeDelta,
      tone: modeTone,
    });
  }

  // ==================== 4. ВОДА И БАЗОВОЕ ВОССТАНОВЛЕНИЕ ЗА ВЧЕРА ====================
  const yestKey = getOffsetDateKey(todayKey, -1);
  const yestLog = state.dailyLogs[yestKey];
  const waterTargetMl = Math.max(500, Math.round(state.profile.waterLiters * 1000));
  let hydrDelta = 0;
  let hydrValue = 'нет данных за вчера';
  let hydrTone: ReadinessFactor['tone'] = 'neutral';

  if (yestLog) {
    const waterPct = Math.min(1.2, yestLog.waterMl / waterTargetMl);
    const enabledSupps = state.supplements.filter((s) => s.enabled);
    const doneSupps = enabledSupps.filter((s) =>
      s.id === 'creatine'
        ? Boolean(yestLog.creatineDone || yestLog.supplementsDone?.creatine)
        : Boolean(yestLog.supplementsDone?.[s.id]),
    ).length;
    const suppPct = enabledSupps.length > 0 ? doneSupps / enabledSupps.length : 1;

    if (waterPct >= 0.85 && suppPct >= 0.7) {
      hydrDelta = 6;
      hydrValue = `вода ${(yestLog.waterMl / 1000).toFixed(1).replace('.', ',')} л · база закрыта`;
      hydrTone = 'good';
    } else if (waterPct >= 0.6) {
      hydrDelta = 1;
      hydrValue = `вода ${(yestLog.waterMl / 1000).toFixed(1).replace('.', ',')} л вчера`;
      hydrTone = 'neutral';
    } else if (yestLog.waterMl > 0) {
      hydrDelta = -5;
      hydrValue = `мало воды вчера (${(yestLog.waterMl / 1000).toFixed(1).replace('.', ',')} л)`;
      hydrTone = 'caution';
    }
  }

  score += hydrDelta;
  factors.push({
    id: 'hydration',
    label: 'Вода и база',
    valueLabel: hydrValue,
    delta: hydrDelta,
    tone: hydrTone,
  });

  // Итоговое ограничение 10..98 (при активной болезни потолок 36)
  const cappedScore = state.sickMode.active
    ? Math.max(12, Math.min(36, Math.round(score)))
    : Math.max(15, Math.min(98, Math.round(score)));

  let tier: ReadinessTier;
  let statusLabel: string;
  let shortLabel: string;
  let advice: string;

  const bg = analyzeAthleticBackground(state.profile);
  const earlyReturn =
    (bg.muscleMemoryActive || bg.gentleReturnSuggested) && state.workoutHistory.length < 6;

  if (cappedScore >= 80) {
    tier = 'peak';
    statusLabel = 'Пик формы';
    shortLabel = 'Пик';
    advice = earlyReturn
      ? 'Свежее восстановление — мышечная память поможет спокойно вернуться к нагрузкам без перегрузки.'
      : effectiveSleepMin && !sleepFromBackground
        ? `Сон ${formatSleepDuration(effectiveSleepMin)} и свежее восстановление — отличный день для прогрессии.`
        : 'Свежее восстановление — можно уверенно работать и добавлять повторения.';
  } else if (cappedScore >= 60) {
    tier = 'steady';
    statusLabel = 'Ровный ритм';
    shortLabel = 'Ровно';
    advice = earlyReturn
      ? 'Возврат после спортивного опыта — держи чистую технику с запасом 2 повторения.'
      : sleepFromBackground
        ? 'Хороший рабочий фон — держи план и отметь сон, чтобы индекс был ещё точнее.'
        : 'Ровный рабочий день — иди по базовому плану с запасом 1–2 повтора.';
  } else if (cappedScore >= 40) {
    tier = 'gentle';
    statusLabel = 'Бережный темп';
    shortLabel = 'Бережно';
    advice = 'Накопилась усталость — работай мягче, удлини отдых или выбери План Б.';
  } else {
    tier = 'recover';
    statusLabel = 'Восстановление';
    shortLabel = 'Покой';
    advice = state.sickMode.active
      ? 'Сейчас главный приоритет — сон, вода и спокойное восстановление без спешки.'
      : 'Организм просит паузу — сегодня лучше отдохнуть, выспаться и добрать воду.';
  }

  return {
    score: cappedScore,
    tier,
    statusLabel,
    shortLabel,
    advice,
    factors,
    sleepFromBackground,
  };
}
