import { FOOD_DATABASE, type FoodDbItem } from '../data/foodDatabase';
import { calculateDailyNutritionTotals } from '../data/nutrition';
import { parsePrepMinutes, RECIPES } from '../data/recipes';
import type { AppState, DailyLog, MealCombo, Recipe, SavedFoodTemplate } from '../types/app';
import { findDislikedFoodHitsInText, findRecipeDislikedHits } from './dislikedFoodsMatcher';

export interface TopUpGap {
  consumedKcal: number;
  consumedProtein: number;
  targetKcalMin: number;
  targetKcalMax: number;
  targetProteinMin: number;
  targetProteinMax: number;
  remainingKcal: number;
  remainingProtein: number;
  isGoalMet: boolean;
  summaryLine: string;
}

export interface TopUpItemDetail {
  name: string;
  grams: number;
  isLiquid?: boolean;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
}

export interface TopUpSuggestion {
  id: string;
  title: string;
  kindLabel: string;
  prepNote: string;
  totalGrams: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  items: TopUpItemDetail[];
  /** Чем меньше, тем ближе к остатку ккал и белка */
  fitScore: number;
  /** Ключ семейства, чтобы выдавать 2–3 разных по типу варианта */
  familyKey: string;
}

export interface EveningTopUpResult {
  gap: TopUpGap;
  suggestions: TopUpSuggestion[];
}

function roundToStep(val: number, step: number): number {
  return Math.max(step, Math.round(val / step) * step);
}

function isFoodItemAllowed(item: FoodDbItem, dislikedFoods: string[]): boolean {
  if (dislikedFoods.length === 0) return true;
  const text = `${item.name} ${item.aliases.join(' ')}`;
  return findDislikedFoodHitsInText(text, dislikedFoods).length === 0;
}

function isComboAllowed(combo: MealCombo, dislikedFoods: string[]): boolean {
  if (dislikedFoods.length === 0) return true;
  const text = `${combo.name} ${combo.items.map((i) => i.name).join(' ')}`;
  return findDislikedFoodHitsInText(text, dislikedFoods).length === 0;
}

function isFavoriteAllowed(fav: SavedFoodTemplate, dislikedFoods: string[]): boolean {
  if (dislikedFoods.length === 0) return true;
  return findDislikedFoodHitsInText(fav.name, dislikedFoods).length === 0;
}

function computeFitScore(
  candKcal: number,
  candProtein: number,
  needKcal: number,
  needProtein: number,
): number {
  const safeNeedKcal = Math.max(120, needKcal);
  const kcalErr = Math.abs(candKcal - safeNeedKcal) / safeNeedKcal;
  // Лёгкий штраф за сильный перебор по ккал (> +18%)
  const overPenalty = candKcal > safeNeedKcal * 1.18 ? 0.35 : 0;

  let protScore = 0;
  if (needProtein >= 12) {
    const protRatio = candProtein / Math.max(1, needProtein);
    if (protRatio < 0.55) {
      protScore = 0.65 * (0.55 - protRatio);
    } else if (protRatio <= 1.25) {
      protScore = Math.abs(1 - protRatio) * 0.25;
    } else {
      protScore = 0.12;
    }
  } else {
    protScore = candProtein >= 8 ? 0 : 0.08;
  }

  return kcalErr + overPenalty + protScore;
}

function buildComboCandidate(
  combo: MealCombo,
  needKcal: number,
  needProtein: number,
): TopUpSuggestion | null {
  if (combo.kcal < 80 || combo.totalGrams < 20) return null;
  const rawScale = needKcal / combo.kcal;
  const scale = Math.max(0.5, Math.min(1.5, rawScale));
  const scaledGrams = roundToStep(combo.totalGrams * scale, 10);
  const actualRatio = scaledGrams / Math.max(1, combo.totalGrams);

  const kcal = Math.round(combo.kcal * actualRatio);
  const protein = Math.round(combo.protein * actualRatio);
  const fat = Math.round(combo.fat * actualRatio);
  const carbs = Math.round(combo.carbs * actualRatio);

  // Должен укладываться хотя бы в ±30% от потребности
  if (kcal < needKcal * 0.5 || kcal > Math.max(needKcal * 1.35, needKcal + 160)) return null;

  return {
    id: `topup-combo-${combo.id}`,
    title: combo.name,
    kindLabel: 'Твоё комбо',
    prepNote: '1 тап',
    totalGrams: scaledGrams,
    kcal,
    protein,
    fat,
    carbs,
    items: combo.items.map((it) => ({
      name: it.name,
      grams: Math.max(5, Math.round(it.grams * actualRatio)),
      isLiquid: it.isLiquid,
      kcal: Math.round(it.kcal * actualRatio),
      protein: Math.round(it.protein * actualRatio),
      fat: Math.round(it.fat * actualRatio),
      carbs: Math.round(it.carbs * actualRatio),
    })),
    fitScore: computeFitScore(kcal, protein, needKcal, needProtein) - 0.08, // небольшой приоритет любимым комбо
    familyKey: `combo:${combo.id}`,
  };
}

function buildRecipeCandidate(
  recipe: Recipe,
  needKcal: number,
  needProtein: number,
): TopUpSuggestion | null {
  if (recipe.kcal < 100) return null;
  const prepMin = parsePrepMinutes(recipe.prepTime);
  if (prepMin > 20 && recipe.category !== 'evening' && recipe.category !== 'snack') return null;

  const baseGrams = 300;
  const rawScale = needKcal / recipe.kcal;
  if (rawScale < 0.5 || rawScale > 1.65) return null;

  const scale = Math.max(0.6, Math.min(1.5, rawScale));
  const totalGrams = roundToStep(baseGrams * scale, 10);
  const ratio = totalGrams / baseGrams;

  const kcal = Math.round(recipe.kcal * ratio);
  const protein = Math.round(recipe.protein * ratio);
  const fat = Math.round(recipe.fat * ratio);
  const carbs = Math.round(recipe.carbs * ratio);

  const fastBonus = prepMin <= 10 ? -0.04 : 0;
  const family = recipe.ingredientTags[0] ?? recipe.category;

  return {
    id: `topup-recipe-${recipe.id}`,
    title: recipe.title,
    kindLabel: 'Рецепт',
    prepNote: recipe.prepTime,
    totalGrams,
    kcal,
    protein,
    fat,
    carbs,
    items: [
      {
        name: recipe.title,
        grams: totalGrams,
        kcal,
        protein,
        fat,
        carbs,
      },
    ],
    fitScore: computeFitScore(kcal, protein, needKcal, needProtein) + fastBonus,
    familyKey: `recipe:${family}`,
  };
}

function buildFavoriteCandidate(
  fav: SavedFoodTemplate,
  needKcal: number,
  needProtein: number,
): TopUpSuggestion | null {
  if (fav.kcal < 60 || fav.grams < 10) return null;
  const rawScale = needKcal / fav.kcal;
  if (rawScale < 0.55 || rawScale > 1.75) return null;

  const scale = Math.max(0.6, Math.min(1.6, rawScale));
  const grams = roundToStep(fav.grams * scale, 10);
  const ratio = grams / Math.max(1, fav.grams);

  const kcal = Math.round(fav.kcal * ratio);
  const protein = Math.round(fav.protein * ratio);
  const fat = Math.round(fav.fat * ratio);
  const carbs = Math.round(fav.carbs * ratio);

  return {
    id: `topup-fav-${fav.id}`,
    title: fav.name,
    kindLabel: 'Частое',
    prepNote: 'Сразу готово',
    totalGrams: grams,
    kcal,
    protein,
    fat,
    carbs,
    items: [
      {
        name: fav.name,
        grams,
        isLiquid: fav.isLiquid,
        kcal,
        protein,
        fat,
        carbs,
      },
    ],
    fitScore: computeFitScore(kcal, protein, needKcal, needProtein) - 0.05,
    familyKey: `fav:${fav.name.toLowerCase().slice(0, 8)}`,
  };
}

/** Быстрые проверенные 2-позиционные связки без блендера из офлайн-базы FOOD_DATABASE */
const QUICK_PAIR_TEMPLATES: {
  key: string;
  primaryMatch: (f: FoodDbItem) => boolean;
  secondaryMatch: (f: FoodDbItem) => boolean;
  primaryShare: number;
  prepNote: string;
}[] = [
  {
    key: 'curd-banana',
    primaryMatch: (f) => /творог/i.test(f.name) && f.protein >= 14,
    secondaryMatch: (f) => /^банан$/i.test(f.name) || /банан/i.test(f.name),
    primaryShare: 0.62,
    prepNote: '2 мин',
  },
  {
    key: 'yogurt-oats',
    primaryMatch: (f) => /греческий йогурт|йогурт/i.test(f.name) && f.protein >= 6,
    secondaryMatch: (f) => /овсян|банан|мёд|мед/i.test(f.name),
    primaryShare: 0.6,
    prepNote: '2 мин',
  },
  {
    key: 'chicken-lavash',
    primaryMatch: (f) => /курин.*грудк|филе курин/i.test(f.name) && f.protein >= 20,
    secondaryMatch: (f) => /лаваш|хлеб/i.test(f.name),
    primaryShare: 0.58,
    prepNote: '5 мин',
  },
  {
    key: 'cheese-kefir',
    primaryMatch: (f) => /сыр/i.test(f.name) && f.protein >= 18 && f.category === 'dairy',
    secondaryMatch: (f) => /кефир|ряженк/i.test(f.name),
    primaryShare: 0.52,
    prepNote: '1 мин',
  },
  {
    key: 'kefir-nuts',
    primaryMatch: (f) => /кефир|ряженк/i.test(f.name),
    secondaryMatch: (f) => /арахис|орех/i.test(f.name) && f.category === 'nuts',
    primaryShare: 0.45,
    prepNote: '1 мин',
  },
];

function buildQuickPairCandidates(
  dislikedFoods: string[],
  needKcal: number,
  needProtein: number,
): TopUpSuggestion[] {
  const allowedFoods = FOOD_DATABASE.filter(
    (f) => f.kcal > 25 && isFoodItemAllowed(f, dislikedFoods),
  );
  const out: TopUpSuggestion[] = [];

  for (const tpl of QUICK_PAIR_TEMPLATES) {
    const primary = allowedFoods.find(tpl.primaryMatch);
    const secondary = allowedFoods.find((f) => f.id !== primary?.id && tpl.secondaryMatch(f));
    if (!primary || !secondary) continue;

    // Если сильно нужен белок, чуть увеличиваем долю белкового продукта
    const pShare = needProtein >= 25 ? Math.min(0.74, tpl.primaryShare + 0.1) : tpl.primaryShare;
    const sShare = 1 - pShare;

    const pGramsRaw = ((needKcal * pShare) / Math.max(1, primary.kcal)) * 100;
    const sGramsRaw = ((needKcal * sShare) / Math.max(1, secondary.kcal)) * 100;

    // Разумные реалистичные границы граммовок для одного перекуса/ужина
    const pMax = primary.isLiquid ? 450 : primary.category === 'nuts' ? 60 : 300;
    const sMax = secondary.isLiquid ? 450 : secondary.category === 'nuts' ? 55 : 260;

    const pGrams = Math.min(pMax, Math.max(30, roundToStep(pGramsRaw, 10)));
    const sGrams = Math.min(sMax, Math.max(20, roundToStep(sGramsRaw, 10)));

    const calc = (item: FoodDbItem, g: number): TopUpItemDetail => ({
      name: item.name,
      grams: g,
      isLiquid: item.isLiquid,
      kcal: Math.round((item.kcal * g) / 100),
      protein: Math.round((item.protein * g) / 100),
      fat: Math.round((item.fat * g) / 100),
      carbs: Math.round((item.carbs * g) / 100),
    });

    const pDet = calc(primary, pGrams);
    const sDet = calc(secondary, sGrams);
    const kcal = pDet.kcal + sDet.kcal;
    const protein = pDet.protein + sDet.protein;
    const fat = pDet.fat + sDet.fat;
    const carbs = pDet.carbs + sDet.carbs;

    if (kcal < needKcal * 0.55 || kcal > needKcal * 1.3) continue;

    out.push({
      id: `topup-pair-${tpl.key}`,
      title: `${primary.name} + ${secondary.name.toLowerCase()}`,
      kindLabel: 'Быстрая связка',
      prepNote: tpl.prepNote,
      totalGrams: pGrams + sGrams,
      kcal,
      protein,
      fat,
      carbs,
      items: [pDet, sDet],
      fitScore: computeFitScore(kcal, protein, needKcal, needProtein) - 0.02,
      familyKey: `pair:${tpl.key}`,
    });
  }

  return out;
}

/**
 * Умный офлайн-алгоритм «Добор дня»:
 * вычисляет остаток ккал и белка за сегодня и мгновенно подбирает 2–3 реалистичных
 * варианта без блендера с учётом фильтра нелюбимых продуктов (`dislikedFoodsMatcher`).
 */
export function computeEveningTopUp(state: AppState, todayKey: string): EveningTopUpResult {
  const log: DailyLog | undefined = state.dailyLogs[todayKey];
  const profile = state.profile;

  const totals = log
    ? calculateDailyNutritionTotals(log.selectedMealPlanId, log.mealsDone, log.freeFoodEntries)
    : { kcal: 0, protein: 0, fat: 0, carbs: 0 };

  const remainingKcal = Math.max(0, profile.kcalMin - totals.kcal);
  const remainingProtein = Math.max(0, profile.proteinMin - totals.protein);

  const isGoalMet = remainingKcal <= 90 && remainingProtein <= 10;

  const summaryLine = isGoalMet
    ? `Цель дня закрыта · ${totals.kcal} ккал · Б ${totals.protein} г`
    : remainingKcal > 0 && remainingProtein > 0
      ? `Осталось ${remainingKcal} ккал · ${remainingProtein} г белка`
      : remainingKcal > 0
        ? `Осталось ${remainingKcal} ккал до цели`
        : `Добрать ${remainingProtein} г белка`;

  const gap: TopUpGap = {
    consumedKcal: totals.kcal,
    consumedProtein: totals.protein,
    targetKcalMin: profile.kcalMin,
    targetKcalMax: profile.kcalMax,
    targetProteinMin: profile.proteinMin,
    targetProteinMax: profile.proteinMax,
    remainingKcal,
    remainingProtein,
    isGoalMet,
    summaryLine,
  };

  if (isGoalMet) {
    return { gap, suggestions: [] };
  }

  // Целевая порция одного приёма добора: если не хватает > 900 ккал, подбираем один плотный приём (~650 ккал),
  // а если <= 900 ккал — стараемся закрыть остаток целиком в пределах ±10%.
  const effectiveNeedKcal =
    remainingKcal >= 120 ? Math.min(820, remainingKcal) : Math.max(160, remainingProtein * 7);
  const effectiveNeedProtein = Math.min(55, remainingProtein);

  const candidates: TopUpSuggestion[] = [];

  // 1. Пользовательские комбо-блюда
  for (const combo of state.mealCombos) {
    if (!isComboAllowed(combo, state.dislikedFoods)) continue;
    const cand = buildComboCandidate(combo, effectiveNeedKcal, effectiveNeedProtein);
    if (cand) candidates.push(cand);
  }

  // 2. Избранные частые блюда
  for (const fav of state.favoriteFoods) {
    if (!isFavoriteAllowed(fav, state.dislikedFoods)) continue;
    const cand = buildFavoriteCandidate(fav, effectiveNeedKcal, effectiveNeedProtein);
    if (cand) candidates.push(cand);
  }

  // 3. Быстрые рецепты из базы 80 рецептов (строго через dislikedFoodsMatcher)
  for (const recipe of RECIPES) {
    if (findRecipeDislikedHits(recipe, state.dislikedFoods).length > 0) continue;
    const cand = buildRecipeCandidate(recipe, effectiveNeedKcal, effectiveNeedProtein);
    if (cand) candidates.push(cand);
  }

  // 4. Быстрые 2-позиционные связки без блендера из офлайн-базы
  candidates.push(
    ...buildQuickPairCandidates(state.dislikedFoods, effectiveNeedKcal, effectiveNeedProtein),
  );

  candidates.sort((a, b) => a.fitScore - b.fitScore);

  // Отбираем 3 разнообразных лучших варианта (не повторяя одинаковую основу)
  const picked: TopUpSuggestion[] = [];
  const usedFamilies = new Set<string>();
  const usedTitles = new Set<string>();

  for (const cand of candidates) {
    const titleKey = cand.title.toLowerCase();
    if (usedTitles.has(titleKey) || usedFamilies.has(cand.familyKey)) continue;
    usedTitles.add(titleKey);
    usedFamilies.add(cand.familyKey);
    picked.push(cand);
    if (picked.length >= 3) break;
  }

  // Если осталось меньше 2 вариантов из-за строгого фильтра семейств — добираем по лучшему score
  if (picked.length < 2) {
    for (const cand of candidates) {
      const titleKey = cand.title.toLowerCase();
      if (usedTitles.has(titleKey)) continue;
      usedTitles.add(titleKey);
      picked.push(cand);
      if (picked.length >= 3) break;
    }
  }

  return { gap, suggestions: picked };
}
