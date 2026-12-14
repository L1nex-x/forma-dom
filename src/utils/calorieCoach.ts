import { calculateDailyNutritionTotals } from '../data/nutrition';
import type { AppState, WeightEntry } from '../types/app';
import { daysBetween, parseDateKey, toDateKey } from './dates';

export type CalorieCoachStatus =
  | 'insufficient'
  | 'add-kcal'
  | 'trim-kcal'
  | 'optimal'
  | 'target-reached';

export interface CalorieCoachInsight {
  status: CalorieCoachStatus;
  actionable: boolean;
  dismissedToday: boolean;
  /** Короткий заголовок (2–4 слова) */
  title: string;
  /** Конкретная одна строка с цифрами */
  detail: string;
  /** Предлагаемая поправка, если actionable === true */
  deltaKcal: number;
  deltaProtein: number;
  /** Тренд веса в кг/нед по 14-дневному EWMA (null если мало замеров) */
  weeklyRateKg: number | null;
  /** Текущий сглаженный вес (EWMA) */
  currentTrendKg: number | null;
  /** Средние учтённые калории за последние 10–14 дней (где велся дневник) */
  avgLoggedKcal: number | null;
  trackedDays: number;
  weightSpanDays: number;
}

/** Временной EWMA-ряд веса (адаптивная сглаживающая альфа по интервалу между замерами) */
export function computeEwmaWeightSeries(
  entries: WeightEntry[],
): { dateKey: string; kg: number; trendKg: number }[] {
  const sorted = [...entries].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  if (sorted.length === 0) return [];

  let ewma = sorted[0].kg;
  return sorted.map((entry, idx) => {
    if (idx > 0) {
      const gapDays = Math.max(1, daysBetween(sorted[idx - 1].dateKey, entry.dateKey));
      const alpha = Math.max(0.22, Math.min(0.75, 1 - Math.exp(-gapDays / 4)));
      ewma = alpha * entry.kg + (1 - alpha) * ewma;
    }
    return {
      dateKey: entry.dateKey,
      kg: entry.kg,
      trendKg: Math.round(ewma * 100) / 100,
    };
  });
}

/** Средние учтённые ккал за последние 14 дней (учитываются только дни с >= 600 ккал в дневнике) */
function computeRecentAvgKcal(
  state: AppState,
  todayKey: string,
): { avgKcal: number | null; trackedDays: number } {
  const today = parseDateKey(todayKey);
  let sum = 0;
  let count = 0;

  for (let offset = 0; offset < 14; offset += 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const key = toDateKey(d);
    const log = state.dailyLogs[key];
    if (!log) continue;
    const totals = calculateDailyNutritionTotals(
      log.selectedMealPlanId,
      log.mealsDone,
      log.freeFoodEntries,
    );
    if (totals.kcal >= 600) {
      sum += totals.kcal;
      count += 1;
    }
  }

  return {
    avgKcal: count > 0 ? Math.round(sum / count) : null,
    trackedDays: count,
  };
}

/**
 * Адаптивный коуч калорий и веса (в духе MacroFactor / Happy Scale):
 * анализирует 10–14-дневный EWMA-тренд веса относительно цели (напр. 62–64 кг)
 * и реально записанных калорий, предлагая точечную поправку в 1 тап.
 */
export function computeCalorieCoach(
  state: AppState,
  todayKey: string = toDateKey(),
): CalorieCoachInsight {
  const dismissedToday = state.calorieCoachDismissedDateKey === todayKey;
  const { avgKcal, trackedDays } = computeRecentAvgKcal(state, todayKey);
  const series = computeEwmaWeightSeries(state.weightEntries);

  if (series.length < 2) {
    return {
      status: 'insufficient',
      actionable: false,
      dismissedToday,
      title: 'Коуч собирает тренд',
      detail: 'Добавь ещё 2–3 замера веса за 10–14 дней — подскажу точную норму ккал',
      deltaKcal: 0,
      deltaProtein: 0,
      weeklyRateKg: null,
      currentTrendKg: series[0]?.trendKg ?? null,
      avgLoggedKcal: avgKcal,
      trackedDays,
      weightSpanDays: 0,
    };
  }

  const latest = series[series.length - 1];
  // Ищем опорную точку примерно 10–18 дней назад (или самую раннюю, если окно ≥ 9 дней)
  const targetRefIdx = (() => {
    for (let i = series.length - 2; i >= 0; i -= 1) {
      const span = daysBetween(series[i].dateKey, latest.dateKey);
      if (span >= 10 && span <= 21) return i;
    }
    return 0;
  })();

  const baseline = series[targetRefIdx];
  const spanDays = Math.max(0, daysBetween(baseline.dateKey, latest.dateKey));

  if (spanDays < 9 || series.length < 3) {
    return {
      status: 'insufficient',
      actionable: false,
      dismissedToday,
      title: 'Тренд набирается',
      detail: `Замеров: ${series.length}, окно ${spanDays} дн. · автокоррекция включится от 10 дней`,
      deltaKcal: 0,
      deltaProtein: 0,
      weeklyRateKg: null,
      currentTrendKg: latest.trendKg,
      avgLoggedKcal: avgKcal,
      trackedDays,
      weightSpanDays: spanDays,
    };
  }

  const ewmaDeltaKg = latest.trendKg - baseline.trendKg;
  const rawDeltaKg = latest.kg - baseline.kg;
  const effectiveDeltaKg =
    spanDays >= 12 && Math.abs(rawDeltaKg) <= 0.15
      ? Math.min(ewmaDeltaKg, rawDeltaKg)
      : ewmaDeltaKg;
  const weeklyRateKg = Math.round((effectiveDeltaKg / spanDays) * 7 * 100) / 100;
  const rateText = `${weeklyRateKg >= 0 ? '+' : ''}${weeklyRateKg.toFixed(2).replace('.', ',')} кг/нед`;
  const { targetWeightMin, targetWeightMax } = state.profile;
  const inTargetCorridor = latest.trendKg >= targetWeightMin && latest.trendKg <= targetWeightMax;
  const belowTarget = latest.trendKg < targetWeightMin;
  const aboveTarget = latest.trendKg > targetWeightMax;

  // Если за последние 7 дней уже применяли правку коуча — не спамим новой сразу
  const lastAdj = state.calorieCoachHistory[0];
  const recentlyAdjusted = Boolean(lastAdj) && daysBetween(lastAdj.dateKey, todayKey) < 7;

  if (inTargetCorridor && weeklyRateKg >= -0.15 && weeklyRateKg <= 0.35) {
    return {
      status: 'target-reached',
      actionable: false,
      dismissedToday,
      title: 'Вес в целевой зоне',
      detail: `Тренд ${latest.trendKg.toFixed(1).replace('.', ',')} кг (${rateText}) · держим текущую норму`,
      deltaKcal: 0,
      deltaProtein: 0,
      weeklyRateKg,
      currentTrendKg: latest.trendKg,
      avgLoggedKcal: avgKcal,
      trackedDays,
      weightSpanDays: spanDays,
    };
  }

  // Цель — набор массы (ниже targetWeightMin), а вес стоит или падает 10–14+ дней
  if (belowTarget && weeklyRateKg < 0.12) {
    const kcalContext = avgKcal ? ` · факт ~${avgKcal} ккал` : '';
    return {
      status: 'add-kcal',
      actionable: !recentlyAdjusted,
      dismissedToday,
      title: weeklyRateKg < -0.05 ? 'Вес снижается' : 'Плато веса',
      detail: `Тренд ${rateText} за ${spanDays} дн.${kcalContext} · добавить +150 ккал и +10 г белка`,
      deltaKcal: 150,
      deltaProtein: 10,
      weeklyRateKg,
      currentTrendKg: latest.trendKg,
      avgLoggedKcal: avgKcal,
      trackedDays,
      weightSpanDays: spanDays,
    };
  }

  // Слишком быстрый набор (> +0.7 кг/нед) или уже выше цели и продолжает расти
  if (weeklyRateKg > 0.7 || (aboveTarget && weeklyRateKg > 0.25)) {
    return {
      status: 'trim-kcal',
      actionable: !recentlyAdjusted,
      dismissedToday,
      title: 'Быстрый набор',
      detail: `Тренд ${rateText} за ${spanDays} дн. · снизить цель на −150 ккал для чистого набора`,
      deltaKcal: -150,
      deltaProtein: 0,
      weeklyRateKg,
      currentTrendKg: latest.trendKg,
      avgLoggedKcal: avgKcal,
      trackedDays,
      weightSpanDays: spanDays,
    };
  }

  // Идеальный темп набора (+0.15..+0.6 кг/нед)
  return {
    status: 'optimal',
    actionable: false,
    dismissedToday,
    title: 'Идеальный темп',
    detail: `Тренд ${rateText} за ${spanDays} дн. — чистый набор без лишнего`,
    deltaKcal: 0,
    deltaProtein: 0,
    weeklyRateKg,
    currentTrendKg: latest.trendKg,
    avgLoggedKcal: avgKcal,
    trackedDays,
    weightSpanDays: spanDays,
  };
}
