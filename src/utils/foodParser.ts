import { FOOD_DATABASE, type FoodDbItem } from '../data/foodDatabase';
import { classifyDrinkCategory } from './hydration';

export interface ParsedFoodDraft {
  /** Исходный фрагмент пользовательского текста */
  rawFragment: string;
  /** Найденный продукт из базы (null — если не найден, можно дописать КБЖУ вручную) */
  item: FoodDbItem | null;
  /** Итоговое название */
  name: string;
  /** Итоговая масса/объём в граммах/мл */
  grams: number;
  /** Напиток ли это (отображается как «мл») */
  isLiquid: boolean;
  /** Человеческая подпись порции (например «2 шт · 240 г» или «350 г») */
  unitSummary: string;
  /** Если ввод был в штуках/кусках — храним их число и массу 1 шт для кнопок +/- */
  unitLabel?: string;
  unitCount?: number;
  unitGrams?: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  /** Ближайшие подсказки, если продукт не распознан точно */
  suggestions: FoodDbItem[];
}

function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[^a-zа-я0-9.,\s-]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeFoodMacros(item: FoodDbItem, grams: number) {
  const safeGrams = Math.max(1, Math.round(grams));
  const k = safeGrams / 100;
  return {
    grams: safeGrams,
    kcal: Math.round(item.kcal * k),
    protein: Math.round(item.protein * k),
    fat: Math.round(item.fat * k),
    carbs: Math.round(item.carbs * k),
  };
}

/** Оценка совпадения запроса с продуктом (поддержка русских окончаний и многословных названий) */
function scoreItem(queryNorm: string, item: FoodDbItem): number {
  if (!queryNorm) return 0;
  const nameNorm = normalizeText(item.name);
  const allTerms = [nameNorm, ...item.aliases.map(normalizeText)];

  // 1. Полное совпадение с алиасом или названием
  for (const term of allTerms) {
    if (term === queryNorm) return 100;
  }

  // 2. Начинается с запроса
  for (const term of allTerms) {
    if (term.startsWith(queryNorm)) return 88;
  }

  // 3. Запрос содержит длинный алиас целиком (например «сырная шаурма большая» -> «сырная шаурма»)
  let best = 0;
  for (const term of allTerms) {
    if (term.length >= 3 && queryNorm.includes(term)) {
      best = Math.max(best, 72 + Math.min(14, term.length));
    } else if (queryNorm.length >= 3 && term.includes(queryNorm)) {
      best = Math.max(best, 66);
    }
  }
  if (best > 0) return best;

  // 4. Пословное совпадение с мягким отбрасыванием русских окончаний (стемминг 4+ символов)
  const qWords = queryNorm.split(' ').filter((w) => w.length >= 2);
  if (qWords.length === 0) return 0;

  let matchedWords = 0;
  for (const qw of qWords) {
    const stem = qw.length >= 5 ? qw.slice(0, -1) : qw;
    const hit = allTerms.some((term) =>
      term
        .split(' ')
        .some((tw) => tw.startsWith(stem) || (tw.length >= 4 && qw.startsWith(tw.slice(0, -1)))),
    );
    if (hit) matchedWords += 1;
  }

  if (matchedWords === qWords.length) return 60;
  if (matchedWords > 0) return Math.round((matchedWords / qWords.length) * 48);
  return 0;
}

/** Мгновенное автодополнение по базе продуктов */
export function searchFoodDatabase(rawQuery: string, limit = 7): FoodDbItem[] {
  const clean = normalizeText(
    rawQuery.replace(/\d+[.,]?\d*\s*(кг|г|гр|мл|л|шт|куск\S*|порц\S*|ложк\S*|стак\S*)?/gi, ''),
  );
  if (!clean) return [];

  const scored: { item: FoodDbItem; score: number }[] = [];
  for (const item of FOOD_DATABASE) {
    const sc = scoreItem(clean, item);
    if (sc >= 35) {
      scored.push({ item, score: sc });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.item.name.length - b.item.name.length);
  return scored.slice(0, limit).map((s) => s.item);
}

interface ExtractedQuantity {
  amount: number;
  unitToken: string;
  cleanedName: string;
}

const UNIT_PATTERN =
  /(?:^|\s)(\d+(?:[.,]\d+)?)\s*(кг|гр\.?|грамм\S*|г\.?|мл\.?|л\.?|литр\S*|шт\.?|штук\S*|кусоч\S*|куск\S*|кусок|ломт\S*|порц\S*|тарелк\S*|ст\.?\s*л\.?|ч\.?\s*л\.?|ложк\S*|ложек|стакан\S*|кружк\S*|чашк\S*|баноч\S*|банк\S*|бутыл\S*|пачк\S*|упаковк\S*)?(?=\s|$)/i;

function extractQuantity(fragment: string): ExtractedQuantity | null {
  const match = fragment.match(UNIT_PATTERN);
  if (!match) return null;

  const rawNum = match[1].replace(',', '.');
  const amount = Number.parseFloat(rawNum);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const unitToken = normalizeText(match[2] ?? '');
  const cleanedName =
    `${fragment.slice(0, match.index)} ${fragment.slice((match.index ?? 0) + match[0].length)}`
      .replace(/\s+/g, ' ')
      .trim();

  return { amount, unitToken, cleanedName };
}

function resolveGramsAndLabel(
  item: FoodDbItem | null,
  qty: ExtractedQuantity | null,
): {
  grams: number;
  unitSummary: string;
  unitLabel?: string;
  unitCount?: number;
  unitGrams?: number;
} {
  const defaultGrams = item?.defaultGrams ?? 150;
  const liquid = Boolean(item?.isLiquid);
  const weightSuffix = liquid ? 'мл' : 'г';

  if (!qty) {
    return {
      grams: defaultGrams,
      unitSummary: `${defaultGrams} ${weightSuffix}`,
    };
  }

  const { amount, unitToken } = qty;

  // Явные единицы массы и объёма
  if (unitToken === 'г' || unitToken === 'гр' || unitToken.startsWith('грамм')) {
    const g = Math.max(1, Math.round(amount));
    return { grams: g, unitSummary: `${g} ${weightSuffix}` };
  }
  if (unitToken === 'мл') {
    const ml = Math.max(1, Math.round(amount));
    return { grams: ml, unitSummary: `${ml} мл` };
  }
  if (unitToken === 'кг') {
    const g = Math.max(1, Math.round(amount * 1000));
    return { grams: g, unitSummary: `${g} г` };
  }
  if (unitToken === 'л' || unitToken.startsWith('литр')) {
    const ml = Math.max(1, Math.round(amount * 1000));
    return { grams: ml, unitSummary: `${ml} мл` };
  }

  // Поиск среди типовых единиц конкретного продукта (шт / кусок / стакан / ложка / пачка)
  if (item?.units && item.units.length > 0) {
    if (unitToken) {
      const matchedUnit = item.units.find((u) =>
        u.aliases.some((a) => unitToken === a || unitToken.startsWith(a)),
      );
      if (matchedUnit) {
        const total = Math.max(1, Math.round(amount * matchedUnit.grams));
        return {
          grams: total,
          unitSummary: `${amount} ${matchedUnit.label} · ${total} ${weightSuffix}`,
          unitLabel: matchedUnit.label,
          unitCount: amount,
          unitGrams: matchedUnit.grams,
        };
      }
    } else if (amount <= 10) {
      // Пользователь написал «2 банана» или «пицца 2» без единицы — трактуем как штуки/куски!
      const primary = item.units[0];
      const total = Math.max(1, Math.round(amount * primary.grams));
      return {
        grams: total,
        unitSummary: `${amount} ${primary.label} · ${total} ${weightSuffix}`,
        unitLabel: primary.label,
        unitCount: amount,
        unitGrams: primary.grams,
      };
    }
  }

  // Общие бытовые меры, если продукт не задал свою
  if (
    unitToken.startsWith('стакан') ||
    unitToken.startsWith('круж') ||
    unitToken.startsWith('чаш')
  ) {
    const total = Math.round(amount * 250);
    return {
      grams: total,
      unitSummary: `${amount} стакан · ${total} ${weightSuffix}`,
      unitLabel: 'стакан',
      unitCount: amount,
      unitGrams: 250,
    };
  }
  if (unitToken.startsWith('ч л') || unitToken === 'чл' || unitToken.startsWith('чайн')) {
    const total = Math.round(amount * 8);
    return {
      grams: total,
      unitSummary: `${amount} ч. л. · ${total} г`,
      unitLabel: 'ч. л.',
      unitCount: amount,
      unitGrams: 8,
    };
  }
  if (
    unitToken.startsWith('ложк') ||
    unitToken.startsWith('ст л') ||
    unitToken === 'стл' ||
    unitToken === 'ложек'
  ) {
    const total = Math.round(amount * 20);
    return {
      grams: total,
      unitSummary: `${amount} ст. л. · ${total} г`,
      unitLabel: 'ст. л.',
      unitCount: amount,
      unitGrams: 20,
    };
  }
  if (unitToken.startsWith('куск') || unitToken === 'кусок' || unitToken.startsWith('ломт')) {
    const unitG = item?.units?.[0]?.grams ?? 45;
    const total = Math.round(amount * unitG);
    return {
      grams: total,
      unitSummary: `${amount} кусок · ${total} г`,
      unitLabel: 'кусок',
      unitCount: amount,
      unitGrams: unitG,
    };
  }
  if (unitToken.startsWith('шт') || unitToken.startsWith('порц')) {
    const total = Math.round(amount * defaultGrams);
    return {
      grams: total,
      unitSummary: `${amount} шт · ${total} ${weightSuffix}`,
      unitLabel: 'шт',
      unitCount: amount,
      unitGrams: defaultGrams,
    };
  }

  // Иначе число > 10 без единицы считаем граммами/мл (например «пельмени 250»)
  const g = Math.max(1, Math.round(amount));
  return { grams: g, unitSummary: `${g} ${weightSuffix}` };
}

/**
 * Разбирает свободную русскую строку еды («шаурма 350 г», «сыр 40 г и хлеб 2 куска», «банан 2 шт»)
 * в массив готовых черновиков с автоподсчётом КБЖУ.
 */
export function parseFreeFoodInput(rawInput: string): ParsedFoodDraft[] {
  const trimmed = rawInput.trim();
  if (!trimmed) return [];

  // Разбиваем составной ввод по запятой (кроме десятичной 2,5% / 0,5л), «+», «;», переносу или « и »
  const fragments = trimmed
    .split(/(?:(?<!\d),|,(?!\d)|[;+\n]|\s+и\s+)/i)
    .map((f) => f.trim())
    .filter((f) => f.length > 0);

  return fragments.map((rawFragment) => {
    const qty = extractQuantity(rawFragment);
    const searchPart = normalizeText(qty ? qty.cleanedName : rawFragment);
    const candidates = searchPart ? searchFoodDatabase(searchPart, 5) : [];
    const topMatch = candidates[0] ?? null;
    const topScore = topMatch && searchPart ? scoreItem(searchPart, topMatch) : 0;
    const matchedItem = topMatch && topScore >= 46 ? topMatch : null;

    const resolved = resolveGramsAndLabel(matchedItem, qty);

    if (matchedItem) {
      const macros = computeFoodMacros(matchedItem, resolved.grams);
      return {
        rawFragment,
        item: matchedItem,
        name: matchedItem.name,
        grams: macros.grams,
        isLiquid: Boolean(matchedItem.isLiquid),
        unitSummary: resolved.unitSummary,
        unitLabel: resolved.unitLabel,
        unitCount: resolved.unitCount,
        unitGrams: resolved.unitGrams,
        kcal: macros.kcal,
        protein: macros.protein,
        fat: macros.fat,
        carbs: macros.carbs,
        suggestions: candidates.slice(1, 4),
      };
    }

    const fallbackName =
      (qty?.cleanedName || rawFragment).charAt(0).toUpperCase() +
      (qty?.cleanedName || rawFragment).slice(1);
    const looksLiquid =
      qty?.unitToken === 'мл' ||
      qty?.unitToken === 'л' ||
      Boolean(qty?.unitToken?.startsWith('литр')) ||
      classifyDrinkCategory(fallbackName) !== 'none';
    const fallbackGrams = !qty && looksLiquid ? 250 : resolved.grams;
    const fallbackUnitSummary = looksLiquid
      ? resolved.unitLabel && resolved.unitCount
        ? `${resolved.unitCount} ${resolved.unitLabel} · ${fallbackGrams} мл`
        : `${fallbackGrams} мл`
      : resolved.unitSummary;

    return {
      rawFragment,
      item: null,
      name: fallbackName,
      grams: fallbackGrams,
      isLiquid: looksLiquid,
      unitSummary: fallbackUnitSummary,
      unitLabel: resolved.unitLabel,
      unitCount: resolved.unitCount,
      unitGrams: resolved.unitGrams,
      kcal: 0,
      protein: 0,
      fat: 0,
      carbs: 0,
      suggestions: candidates.slice(0, 4),
    };
  });
}
