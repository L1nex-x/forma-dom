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

const NON_DRINK_SOLID_RE =
  /(?<![а-яёa-z0-9])(батончик[а-яё]*|шоколадк[а-яё]*|печень[а-яё]*|вафл[а-яё]*|торт[а-яё]*|пирожн[а-яё]*|конфет[а-яё]*|мармелад[а-яё]*|морожен[а-яё]*|чипс[а-яё]*|хлопь[а-яё]*|мюсл[а-яё]*|каш[аиуе]|овсянк[а-яё]*|гречк[а-яё]*|омлет[а-яё]*|сгущён[а-яё]*|сгущен[а-яё]*|порош[оа]к|творог[а-яё]*|сырник[а-яё]*|bar|cookie|cake|candy|chocolate bar|powder)(?![а-яёa-z0-9])/i;

const NON_ALCOHOLIC_RE =
  /(?<![а-яёa-z0-9])(безалкогольн[а-яё]*|non[- ]?alcoholic|alcohol[- ]?free|0[.,]0%?|б\/а)(?![а-яёa-z0-9])/i;

const ALCOHOL_RE =
  /(?<![а-яёa-z0-9])(алкогол[а-яё]*|пив[оауе]|вин[оауе]|шампанск[а-яё]*|игрист[а-яё]*|просекко|сидр[а-яё]*|водк[а-яё]*|виски|ром|джин|текил[а-яё]*|коньяк[а-яё]*|бренди|ликёр[а-яё]*|ликер[а-яё]*|вермут[а-яё]*|апероль|глинтвейн[а-яё]*|медовух[а-яё]*|саке|настойк[а-яё]*|самогон[а-яё]*|шот|beer|wine|vodka|whiskey|whisky|rum|gin|tequila|brandy|cognac|cider|champagne|prosecco|cocktail|alcohol)(?![а-яёa-z0-9])/i;

const PURE_WATER_RE =
  /(?<![а-яёa-z0-9])(вод[аыуе]|минерал[а-яё]*|боржоми|ессентуки|нарзан|святой источник|шишкин лес|bonaqua|aqua minerale|evian|vittel|perrier|san pellegrino|кипяток|water|sparkling water|mineral water|still water)(?![а-яёa-z0-9])/i;

const HYDRATING_100_RE =
  /(?<![а-яёa-z0-9])(молок[оауе]|кефир[а-яё]*|ряженк[а-яё]*|айран[а-яё]*|тан|простокваш[а-яё]*|снежок|питьев[а-яё]*\s+йогурт[а-яё]*|йогурт[а-яё]*\s+питьев[а-яё]*|протеин[а-яё]*|гейнер[а-яё]*|изотоник[а-яё]*|электролит[а-яё]*|кокосов[а-яё]*\s+вод[а-яё]*|травян[а-яё]*\s+ча[йяю]|ромашк[а-яё]*|мятн[а-яё]*\s+ча[йяю]|ройбуш[а-яё]*|каркаде|иван-чай|шиповник[а-яё]*|milk|kefir|protein shake|whey|gainer|herbal tea|chamomile|rooibos|isotonic|electrolyte|coconut water)(?![а-яёa-z0-9])/i;

const MODERATE_80_RE =
  /(?<![а-яёa-z0-9])(кофе[а-яё]*|кофейн[а-яё]*|американо|эспрессо|капучино|латте|раф|флэт\s*уайт|мокко|макиато|фраппе|айс[- ]?(?:кофе|латте|матч[аи])|бабл[- ]?ти|ча[йяю]|чайн[а-яё]*|зелён[а-яё]*\s+ча[йяю]|зелен[а-яё]*\s+ча[йяю]|чёрн[а-яё]*\s+ча[йяю]|черн[а-яё]*\s+ча[йяю]|улун[а-яё]*|пуэр[а-яё]*|матч[аи]|комбуч[аи]|сок[а-яё]*|сокосодержащ[а-яё]*|нектар[а-яё]*|фреш[а-яё]*|морс[а-яё]*|компот[а-яё]*|кисел[а-яё]*|смузи|лимонад[а-яё]*|газировк[а-яё]*|газированн[а-яё]*|тоник[а-яё]*|ситро|барбарис|крем[- ]?сода|кола|кока[- ]?кола|пепси|спрайт|фанта|швепс|тархун|байкал|дюшес|буратино|добрый|липтон|фьюз|энергетик[а-яё]*|энергетическ[а-яё]*|ред\s*булл|адреналин|бёрн|берн|монстр|торнадо|горилл[аы]|вольт|флеш|драйв|лит\s*энерджи|квас[а-яё]*|какао|горяч[а-яё]*\s+шоколад[а-яё]*|молочн[а-яё]*\s+коктейл[а-яё]*|милкшейк[а-яё]*|coffee|espresso|americano|cappuccino|latte|tea|matcha|kombucha|juice|nectar|smoothie|lemonade|soda|tonic|cola|coke|pepsi|sprite|fanta|schweppes|dr\.?\s*pepper|lipton|fuzetea|energy(?:\s+drink)?|red bull|monster|tornado|gorilla|volt|flash|drive me|lit energy|burn|adrenaline|kvass|cocoa|milkshake)(?![а-яёa-z0-9])/i;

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

  // Исключаем твёрдые продукты с «напиточными» словами (энергетический/протеиновый батончик, молочный шоколад, каша на молоке)
  if (NON_DRINK_SOLID_RE.test(clean)) {
    return 'none';
  }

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

/** Извлекает объём напитка (в мл) из названия/упаковки вида «450 мл», «0.45 л», «0,5л» */
export function extractDrinkVolumeFromText(raw?: string | null): number | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const clean = raw.toLowerCase().replace(',', '.');
  const match = clean.match(/(\d+(?:\.\d+)?)\s*(мл|ml|л|l)(?![а-яёa-z0-9])/i);
  if (!match) return undefined;
  const val = Number.parseFloat(match[1]);
  if (!Number.isFinite(val) || val <= 0) return undefined;
  const unitToken = match[2];
  const ml = unitToken === 'л' || unitToken === 'l' ? Math.round(val * 1000) : Math.round(val);
  return ml >= 15 && ml <= 3000 ? ml : undefined;
}

/** Возвращает вклад в воду для повторно добавляемой записи (сохранённый или пересчитанный для старых записей) */
export function resolveRepeatedEntryHydrationMl(item: {
  name: string;
  grams: number;
  isLiquid?: boolean;
  kcal?: number;
  hydrationMl?: number;
}): number | undefined {
  if (
    typeof item.hydrationMl === 'number' &&
    Number.isFinite(item.hydrationMl) &&
    item.hydrationMl > 0
  ) {
    return Math.max(0, Math.min(3000, Math.round(item.hydrationMl)));
  }
  const summary = computeLiquidEntryHydration({
    name: item.name,
    unit: item.isLiquid ? 'ml' : 'g',
    amount: item.grams,
    kcal: item.kcal,
  });
  return summary.hydrationMl > 0 ? summary.hydrationMl : undefined;
}

/**
 * Суммарный расчёт вклада в воду для списка позиций (офлайн-черновики, комбо, вечерний добор):
 * — считает вклад строго по напиткам в составе;
 * — возвращает суммарный итог + разбивку по позициям для точного сохранения и отката при удалении.
 */
export function computeFoodItemsHydration(
  items: Array<{ name: string; grams: number; isLiquid?: boolean; kcal?: number }>,
): DrinkHydrationSummary & { perItemHydrationMl: number[] } {
  const perItemHydrationMl: number[] = [];
  let drinkVolumeMl = 0;
  let hydrationMl = 0;
  let primaryCategory: DrinkCategory = 'none';
  let primaryName: string | undefined;
  let hasNonWaterItem = false;

  for (const item of items) {
    const info = computeLiquidEntryHydration({
      name: item.name,
      unit: item.isLiquid ? 'ml' : 'g',
      amount: item.grams,
      kcal: item.kcal,
    });
    perItemHydrationMl.push(info.hydrationMl);
    if (info.drinkCategory !== 'none') {
      drinkVolumeMl += info.drinkVolumeMl;
      hydrationMl += info.hydrationMl;
      if (primaryCategory === 'none' || info.drinkCategory === 'alcohol_0') {
        primaryCategory = info.drinkCategory;
        primaryName = item.name;
      }
      if (!info.isPureWater) {
        hasNonWaterItem = true;
      }
    } else {
      hasNonWaterItem = true;
    }
  }

  return {
    drinkVolumeMl: Math.min(3000, drinkVolumeMl),
    drinkName: primaryName,
    drinkCategory: primaryCategory,
    hydrationMl: Math.min(3000, hydrationMl),
    isPureWater: items.length > 0 && !hasNonWaterItem && primaryCategory === 'water',
    perItemHydrationMl,
  };
}

/** Распределяет итоговый (или вручную скорректированный) объём воды по позициям черновика */
export function distributeHydrationOverride(
  perItemAutoMl: number[],
  overrideTotalMl: number | null,
  enabled: boolean,
): (number | undefined)[] {
  if (!enabled || overrideTotalMl === 0) {
    return perItemAutoMl.map(() => undefined);
  }
  if (overrideTotalMl === null) {
    return perItemAutoMl.map((ml) => (ml > 0 ? ml : undefined));
  }
  const safeTarget = Math.max(0, Math.min(3000, Math.round(overrideTotalMl)));
  if (safeTarget === 0) return perItemAutoMl.map(() => undefined);

  const drinkIndices = perItemAutoMl
    .map((ml, idx) => (ml > 0 ? idx : -1))
    .filter((idx) => idx >= 0);
  if (drinkIndices.length === 0) return perItemAutoMl.map(() => undefined);

  const autoSum = drinkIndices.reduce((s, idx) => s + perItemAutoMl[idx], 0);
  const out: (number | undefined)[] = perItemAutoMl.map(() => undefined);
  let assigned = 0;

  for (let i = 0; i < drinkIndices.length; i += 1) {
    const idx = drinkIndices[i];
    if (i === drinkIndices.length - 1) {
      const rem = Math.max(0, safeTarget - assigned);
      out[idx] = rem > 0 ? rem : undefined;
    } else {
      const share = Math.round((perItemAutoMl[idx] / Math.max(1, autoSum)) * safeTarget);
      out[idx] = share > 0 ? share : undefined;
      assigned += share;
    }
  }
  return out;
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
