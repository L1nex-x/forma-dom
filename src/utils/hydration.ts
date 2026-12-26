import type { DishIngredientBreakdownItem } from '../types/app';

/**
 * Категория напитка для расчёта вклада в дневную норму воды:
 * - water: чистая / минеральная вода (100%, 0 ккал)
 * - hydrating_100: молоко, кефир, протеин, гейнер, травяной чай, изотоник (100%)
 * - moderate_80: кофе, чёрный/зелёный чай, сок, морс, газировка, энергетик (80%)
 * - alcohol_0: алкогольные напитки (0%)
 * - none: твёрдая еда, соусы, масла, супы
 */
export type DrinkCategory = 'water' | 'hydrating_100' | 'moderate_80' | 'alcohol_0' | 'none';

export interface DrinkHydrationSummary {
  drinkVolumeMl: number;
  drinkName?: string;
  drinkCategory: DrinkCategory;
  hydrationMl: number;
  isPureWater: boolean;
}

const NON_DRINK_LIQUID_RE =
  /(?<![а-яёa-z0-9])(масл[оаеу]|оливков[а-яё]*|подсолнечн[а-яё]*|соус[а-яё]*|майонез[а-яё]*|кетчуп[а-яё]*|горчиц[а-яё]*|заправк[а-яё]*|уксус[а-яё]*|сироп[а-яё]*|мёд|мед|варень[а-яё]*|джем[а-яё]*|сметан[а-яё]*|сливк[иа]|суп[а-яё]*|борщ[а-яё]*|щи|солянк[а-яё]*|уха|окрошк[а-яё]*|рассольник[а-яё]*|харчо|крем-суп[а-яё]*|подлив[а-яё]*|oil|sauce|dressing|syrup|soup|gravy)(?![а-яёa-z0-9])/i;

const NON_ALCOHOLIC_RE =
  /(?<![а-яёa-z0-9])(безалкогольн[а-яё]*|non[- ]?alcoholic|alcohol[- ]?free|0[.,]0%?|б\/а)(?![а-яёa-z0-9])/i;

const ALCOHOL_RE =
  /(?<![а-яёa-z0-9])(алкогол[а-яё]*|пив[оауе]|вин[оауе]|шампанск[а-яё]*|игрист[а-яё]*|просекко|сидр[а-яё]*|водк[а-яё]*|виски|ром|джин|текил[а-яё]*|коньяк[а-яё]*|бренди|ликёр[а-яё]*|ликер[а-яё]*|вермут[а-яё]*|апероль|глинтвейн[а-яё]*|медовух[а-яё]*|саке|настойк[а-яё]*|самогон[а-яё]*|шот|beer|wine|vodka|whiskey|whisky|rum|gin|tequila|brandy|cognac|cider|champagne|prosecco|cocktail|alcohol)(?![а-яёa-z0-9])/i;

const PURE_WATER_RE =
  /(?<![а-яёa-z0-9])(вод[аыуе]|минерал[а-яё]*|боржоми|ессентуки|нарзан|святой источник|шишкин лес|bonaqua|aqua minerale|evian|vittel|perrier|san pellegrino|кипяток|water|sparkling water|mineral water|still water)(?![а-яёa-z0-9])/i;

const HYDRATING_100_RE =
  /(?<![а-яёa-z0-9])(молок[оауе]|кефир[а-яё]*|ряженк[а-яё]*|айран[а-яё]*|тан|простокваш[а-яё]*|снежок|питьев[а-яё]*\s+йогурт[а-яё]*|йогурт[а-яё]*\s+питьев[а-яё]*|протеин[а-яё]*|гейнер[а-яё]*|изотоник[а-яё]*|электролит[а-яё]*|кокосов[а-яё]*\s+вод[а-яё]*|травян[а-яё]*\s+ча[йяю]|ромашк[а-яё]*|мятн[а-яё]*\s+ча[йяю]|ройбуш[а-яё]*|каркаде|иван-чай|шиповник[а-яё]*|milk|kefir|protein shake|whey|gainer|herbal tea|chamomile|rooibos|isotonic|electrolyte|coconut water)(?![а-яёa-z0-9])/i;

const MODERATE_80_RE =
  /(?<![а-яёa-z0-9])(кофе[а-яё]*|американо|эспрессо|капучино|латте|раф|флэт\s*уайт|мокко|макиато|фраппе|айс[- ]?кофе|ча[йяю]|зелён[а-яё]*\s+ча[йяю]|зелен[а-яё]*\s+ча[йяю]|чёрн[а-яё]*\s+ча[йяю]|черн[а-яё]*\s+ча[йяю]|улун[а-яё]*|пуэр[а-яё]*|матч[аи]|сок[а-яё]*|фреш[а-яё]*|морс[а-яё]*|компот[а-яё]*|кисел[а-яё]*|смузи|лимонад[а-яё]*|газировк[а-яё]*|кола|кока[- ]?кола|пепси|спрайт|фанта|швепс|тархун|байкал|дюшес|буратино|добрый|энергетик[а-яё]*|ред\s*булл|адреналин|бёрн|берн|монстр|квас[а-яё]*|какао|горяч[а-яё]*\s+шоколад[а-яё]*|молочн[а-яё]*\s+коктейл[а-яё]*|милкшейк[а-яё]*|coffee|espresso|americano|cappuccino|latte|tea|matcha|juice|smoothie|lemonade|soda|cola|coke|pepsi|sprite|fanta|energy drink|red bull|monster|kvass|cocoa|milkshake)(?![а-яёa-z0-9])/i;

/** Коэффициент зачёта напитка в дневную норму воды */
export function getHydrationFactor(category: DrinkCategory): number {
  switch (category) {
    case 'water':
    case 'hydrating_100':
      return 1;
    case 'moderate_80':
      return 0.8;
    case 'alcohol_0':
    case 'none':
      return 0;
  }
}

/** Классификация напитка по русскому/английскому названию */
export function classifyDrinkCategory(name: string): DrinkCategory {
  const clean = name.trim().toLowerCase();
  if (!clean) return 'none';

  // Исключаем соусы, масла, заправки и супы (они не напитки)
  if (NON_DRINK_LIQUID_RE.test(clean)) {
    // Исключение: «кофе с сиропом» или «латте с сиропом» — это всё равно кофе!
    if (!MODERATE_80_RE.test(clean) && !HYDRATING_100_RE.test(clean)) {
      return 'none';
    }
  }

  // Безалкогольное пиво / вино считаем как умеренный напиток (80%), обычный алкоголь — строго 0%
  if (ALCOHOL_RE.test(clean)) {
    return NON_ALCOHOLIC_RE.test(clean) ? 'moderate_80' : 'alcohol_0';
  }

  // Сначала проверяем сложные напитки, в названии которых может встречаться слово «вода» (кокосовая вода, газированная сладкая вода)
  if (HYDRATING_100_RE.test(clean)) return 'hydrating_100';
  if (MODERATE_80_RE.test(clean)) return 'moderate_80';
  if (PURE_WATER_RE.test(clean)) return 'water';

  return 'none';
}

export function isValidDrinkCategory(value: unknown): value is DrinkCategory {
  return (
    value === 'water' ||
    value === 'hydrating_100' ||
    value === 'moderate_80' ||
    value === 'alcohol_0' ||
    value === 'none'
  );
}

/** Расчёт вклада в воду (мл) по объёму напитка и категории */
export function computeDrinkHydrationMl(volumeMl: number, category: DrinkCategory): number {
  if (!Number.isFinite(volumeMl) || volumeMl <= 0) return 0;
  const safeVol = Math.max(0, Math.min(3000, volumeMl));
  return Math.round(safeVol * getHydrationFactor(category));
}

export function getDrinkCategoryShortLabel(category: DrinkCategory): string {
  switch (category) {
    case 'water':
      return '100% · вода';
    case 'hydrating_100':
      return '100%';
    case 'moderate_80':
      return '80%';
    case 'alcohol_0':
      return '0% · алкоголь';
    case 'none':
      return '';
  }
}

/**
 * Сверяет данные от Gemini с локальной классификацией и составом ингредиентов:
 * — гарантирует строгое соблюдение правил 100% / 80% / 0%;
 * — пересчитывает hydrationMl, если изменились объёмы жидких ингредиентов или сработал fallback;
 * — определяет чистую воду (0 ккал) для чистого сохранения сразу в воду.
 */
export function resolveHydrationInfo(params: {
  dishName?: string;
  drinkVolumeMl?: number;
  drinkName?: string;
  drinkCategory?: unknown;
  kcal?: number;
  ingredients?: DishIngredientBreakdownItem[];
}): DrinkHydrationSummary {
  const ingredients = params.ingredients ?? [];
  const totalKcal = Math.max(0, Math.round(params.kcal ?? 0));

  // 1. Сначала пробуем посчитать по явным напиткам среди ингредиентов (наиболее точно при редактировании граммов!)
  let ingVolumeMl = 0;
  let ingHydrationMl = 0;
  let primaryIngCategory: DrinkCategory = 'none';
  let primaryIngName: string | undefined;

  for (const ing of ingredients) {
    const cat = classifyDrinkCategory(ing.name);
    if (cat === 'none') continue;
    // Если твёрдое блюдо содержит слово типа «винный соус», NON_DRINK_LIQUID_RE уже отсеял его;
    // дополнительно проверяем, что это либо жидкость (isLiquid), либо единственный компонент / напиток
    const looksLikeDrinkRow = Boolean(ing.isLiquid) || ingredients.length <= 2 || ing.grams >= 80;
    if (!looksLikeDrinkRow) continue;

    ingVolumeMl += Math.max(0, Math.round(ing.grams));
    ingHydrationMl += computeDrinkHydrationMl(ing.grams, cat);
    if (primaryIngCategory === 'none' || cat === 'alcohol_0') {
      primaryIngCategory = cat;
      primaryIngName = ing.name;
    }
  }

  // 2. Сверяем с полями, которые вернул Gemini Vision
  const modelVol =
    typeof params.drinkVolumeMl === 'number' && Number.isFinite(params.drinkVolumeMl)
      ? Math.max(0, Math.min(3000, Math.round(params.drinkVolumeMl)))
      : 0;
  const modelDrinkName =
    typeof params.drinkName === 'string' && params.drinkName.trim()
      ? params.drinkName.trim().slice(0, 64)
      : undefined;

  const classifiedByName = classifyDrinkCategory(modelDrinkName ?? params.dishName ?? '');
  let resolvedCategory: DrinkCategory = isValidDrinkCategory(params.drinkCategory)
    ? params.drinkCategory
    : 'none';

  // Защита от галлюцинации: алкоголь всегда 0%, а если модель забыла категорию — определяем по названию
  if (classifiedByName === 'alcohol_0') {
    resolvedCategory = 'alcohol_0';
  } else if (resolvedCategory === 'none' && classifiedByName !== 'none') {
    resolvedCategory = classifiedByName;
  }

  // Выбираем источник объёма: приоритет у явных ингредиентов-напитков (они меняются при масштабе и ручной правке),
  // иначе берём drinkVolumeMl от модели (или общий объём, если вся позиция — напиток)
  if (ingVolumeMl > 0) {
    const finalCat =
      primaryIngCategory === 'alcohol_0' || resolvedCategory === 'alcohol_0'
        ? 'alcohol_0'
        : primaryIngCategory !== 'none'
          ? primaryIngCategory
          : resolvedCategory;
    const hydrationMl = finalCat === 'alcohol_0' ? 0 : Math.min(3000, ingHydrationMl);
    const isPureWater =
      finalCat === 'water' &&
      totalKcal <= 5 &&
      ingredients.every(
        (it) =>
          classifyDrinkCategory(it.name) === 'water' ||
          /(?<![а-яёa-z0-9])(лёд|лед|лимон[а-яё]*|лайм[а-яё]*|мят[аы]|ice|lemon|lime|mint)(?![а-яёa-z0-9])/i.test(
            it.name,
          ),
      );
    return {
      drinkVolumeMl: Math.min(3000, ingVolumeMl),
      drinkName: modelDrinkName ?? primaryIngName ?? params.dishName,
      drinkCategory: finalCat,
      hydrationMl,
      isPureWater,
    };
  }

  if (modelVol > 0 && resolvedCategory !== 'none') {
    const hydrationMl = computeDrinkHydrationMl(modelVol, resolvedCategory);
    const isPureWater = resolvedCategory === 'water' && totalKcal <= 5;
    return {
      drinkVolumeMl: modelVol,
      drinkName: modelDrinkName ?? params.dishName,
      drinkCategory: resolvedCategory,
      hydrationMl,
      isPureWater,
    };
  }

  return {
    drinkVolumeMl: 0,
    drinkCategory: 'none',
    hydrationMl: 0,
    isPureWater: false,
  };
}

/** Расчёт вклада в воду для позиции из чека/заказа или этикетки (unit === 'ml') */
export function computeLiquidEntryHydration(params: {
  name: string;
  unit: 'g' | 'ml';
  amount: number;
  kcal?: number;
  explicitCategory?: DrinkCategory;
}): DrinkHydrationSummary {
  const byName = classifyDrinkCategory(params.name);
  let category: DrinkCategory =
    params.explicitCategory && params.explicitCategory !== 'none'
      ? params.explicitCategory
      : byName;

  if (byName === 'alcohol_0') {
    category = 'alcohol_0';
  } else if (category === 'none' && params.unit === 'ml') {
    // Если явно указано в мл и это не масло/соус — относим к умеренным напиткам (80%)
    category = NON_DRINK_LIQUID_RE.test(params.name) ? 'none' : 'moderate_80';
  }

  if (category === 'none' || params.amount <= 0) {
    return {
      drinkVolumeMl: 0,
      drinkCategory: 'none',
      hydrationMl: 0,
      isPureWater: false,
    };
  }

  const drinkVolumeMl = Math.max(0, Math.min(3000, Math.round(params.amount)));
  const hydrationMl = computeDrinkHydrationMl(drinkVolumeMl, category);
  const isPureWater = category === 'water' && (params.kcal ?? 0) <= 5;
  return {
    drinkVolumeMl,
    drinkName: params.name,
    drinkCategory: category,
    hydrationMl,
    isPureWater,
  };
}

/**
 * Безопасный откат воды при удалении записи питания, которая ранее добавила `hydrationMl` в воду:
 * никогда не уходит ниже 0 мл.
 */
export function rollbackWaterMl(currentWaterMl: number, removedHydrationMl?: number): number {
  const safeCurrent = Number.isFinite(currentWaterMl) ? Math.max(0, Math.round(currentWaterMl)) : 0;
  const safeRemoved =
    typeof removedHydrationMl === 'number' && Number.isFinite(removedHydrationMl)
      ? Math.max(0, Math.round(removedHydrationMl))
      : 0;
  return Math.max(0, safeCurrent - safeRemoved);
}
