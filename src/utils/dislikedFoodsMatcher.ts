import type { Recipe } from '../types/app';

/**
 * Единый точный матчер нелюбимых / запрещённых продуктов для русского языка.
 * — Никаких наивных `.includes()` по всей строке (исправляет ложные срабатывания вроде
 *   «печень» внутри «печеньем», «мак» внутри «макароны», «соль» внутри «фасоль»).
 * — Токенизация строго по границам букв + явный словарь словоформ и исключений омонимов
 *   для встроенных и популярных продуктов + безопасный стемминг для произвольных слов пользователя.
 */

interface DislikeRule {
  /** Нормализованные варианты названия в списке нелюбимых */
  aliases: string[];
  /** Точные разрешённые словоформы (в нижнем регистре, ё → е) */
  exactWords: string[];
  /** Безопасные префиксы целого слова (только если не пересекаются с омонимами) */
  safePrefixes?: string[];
  /** Слова/префиксы-исключения, которые НИКОГДА не должны матчиться этим правилом */
  excludeWords?: string[];
  excludePrefixes?: string[];
  /** Особый предикат для редких контекстных омонимов (например, «с печенью» vs «к печенью») */
  contextualCheck?: (tokens: string[]) => boolean;
}

const KNOWN_DISLIKE_RULES: DislikeRule[] = [
  {
    aliases: ['печень', 'печенка', 'печени', 'печеночный'],
    exactWords: [
      'печень',
      'печени',
      'печенка',
      'печенки',
      'печенку',
      'печенкой',
      'печенке',
      'печеночный',
      'печеночная',
      'печеночное',
      'печеночные',
      'печеночным',
      'печеночного',
      'печеночной',
      'печеночных',
    ],
    excludeWords: [
      'печенье',
      'печенья',
      'печеньем',
      'печеньям',
      'печеньями',
      'печеньях',
      'печений',
      'печенька',
      'печеньки',
      'печеньку',
      'печенькой',
      'печеньке',
      'выпечка',
      'выпечки',
      'выпечку',
      'выпечкой',
      'печеный',
      'печеная',
      'печеное',
      'печеные',
      'печеным',
      'печеного',
      'печеной',
      'печеных',
    ],
    excludePrefixes: ['печеньк', 'выпеч', 'запечен'],
    contextualCheck: (tokens) => {
      // «печенью» бывает и у «печень» (с печенью), и у «печенье» (к печенью):
      // считаем субпродуктом только если рядом нет слов про сладкое/овсяное печенье
      const idx = tokens.indexOf('печенью');
      if (idx === -1) return false;
      const prev = tokens[idx - 1] ?? '';
      if (prev === 'к' || /^(овсян|сладк|песочн|шоколадн|крошк)/.test(prev)) return false;
      return prev === 'с' || prev === 'со' || /^(курин|говяж|свин|инде)/.test(prev);
    },
  },
  {
    aliases: ['соль', 'соленое', 'соленый'],
    exactWords: [
      'соль',
      'соли',
      'солью',
      'соленый',
      'соленая',
      'соленое',
      'соленые',
      'соленых',
      'соленым',
      'соленой',
      'подсоленный',
      'подсоленная',
      'подсолить',
      'посолить',
      'посоли',
    ],
    excludeWords: ['фасоль', 'фасоли', 'фасолью', 'фасолевый', 'рассол', 'рассоле', 'рассольник'],
    excludePrefixes: ['фасол', 'рассол'],
  },
  {
    aliases: ['мак', 'маковый'],
    exactWords: [
      'мак',
      'мака',
      'маку',
      'маком',
      'маке',
      'маковый',
      'маковая',
      'маковое',
      'маковые',
      'маковой',
      'маковым',
      'маковых',
    ],
    excludePrefixes: ['макарон', 'макарош', 'макат', 'смак', 'максим'],
  },
  {
    aliases: ['рис', 'рисовый'],
    exactWords: [
      'рис',
      'риса',
      'рису',
      'рисом',
      'рисе',
      'рисовый',
      'рисовая',
      'рисовое',
      'рисовые',
      'рисовой',
      'рисовым',
      'рисовых',
    ],
    excludePrefixes: ['барбарис', 'ирис', 'абрикос', 'крисп', 'рисун', 'риск'],
  },
  {
    aliases: ['уха'],
    exactWords: ['уха', 'ухи', 'ухе', 'уху', 'ухой'],
    excludePrefixes: ['сухар', 'бухан', 'сух'],
  },
  {
    aliases: ['сыр', 'сыры', 'сырный'],
    exactWords: [
      'сыр',
      'сыра',
      'сыру',
      'сыром',
      'сыре',
      'сыры',
      'сыров',
      'сырам',
      'сырами',
      'сырный',
      'сырная',
      'сырное',
      'сырные',
      'сырным',
      'сырной',
      'сырных',
      'сырник',
      'сырники',
      'сырников',
      'сырниками',
      'сырок',
      'сырка',
      'сырков',
      'сырком',
      'моцарелла',
      'моцареллы',
      'моцареллой',
      'пармезан',
      'пармезана',
      'пармезаном',
      'чеддер',
      'сулугуни',
      'брынза',
      'брынзы',
      'фета',
      'феты',
      'адыгейский',
      'адыгейского',
    ],
    excludeWords: ['сырой', 'сырая', 'сырое', 'сырые', 'сырых', 'сырым', 'сыромятный', 'сырость'],
    excludePrefixes: ['сырост'],
  },
  {
    aliases: ['мед', 'медовый'],
    exactWords: [
      'мед',
      'меда',
      'меду',
      'медом',
      'меде',
      'медовый',
      'медовая',
      'медовое',
      'медовые',
      'медовой',
      'медовым',
      'медовых',
    ],
    excludePrefixes: ['медлен', 'медиц', 'медал'],
  },
  {
    aliases: ['рыба', 'рыбное', 'рыбный', 'морепродукты'],
    exactWords: [
      'рыба',
      'рыбы',
      'рыбе',
      'рыбу',
      'рыбой',
      'рыбка',
      'рыбки',
      'рыбку',
      'тунец',
      'тунца',
      'тунцом',
      'лосось',
      'лосося',
      'лососем',
      'семга',
      'семги',
      'семгой',
      'форель',
      'форели',
      'треска',
      'трески',
      'минтай',
      'минтая',
      'скумбрия',
      'скумбрии',
      'горбуша',
      'горбуши',
      'сельдь',
      'селедка',
      'селедки',
      'креветка',
      'креветки',
      'креветок',
      'кальмар',
      'кальмары',
      'кальмаров',
    ],
    safePrefixes: ['рыбн', 'морепродукт'],
  },
  {
    aliases: ['сосиски', 'сосиска', 'сардельки'],
    exactWords: [
      'сосиска',
      'сосиски',
      'сосисок',
      'сосиску',
      'сосиской',
      'сосисками',
      'сарделька',
      'сардельки',
      'сарделек',
    ],
  },
  {
    aliases: ['колбаса', 'колбасы', 'колбасные'],
    exactWords: [
      'колбаса',
      'колбасы',
      'колбасу',
      'колбасой',
      'колбаска',
      'колбаски',
      'колбасок',
      'колбасный',
      'колбасная',
      'колбасное',
      'колбасные',
      'ветчина',
      'ветчины',
      'ветчину',
      'ветчиной',
      'бекон',
      'бекона',
      'беконом',
      'сервелат',
      'салями',
    ],
  },
  {
    aliases: ['красное мясо', 'говядина', 'свинина', 'баранина'],
    exactWords: [
      'говядина',
      'говядины',
      'говядину',
      'говядиной',
      'говяжий',
      'говяжья',
      'говяжье',
      'говяжьим',
      'свинина',
      'свинины',
      'свинину',
      'свининой',
      'свиной',
      'свиная',
      'свиное',
      'свиным',
      'баранина',
      'баранины',
      'баранину',
      'телятина',
      'телятины',
      'телятину',
      'стейк',
      'стейка',
      'бекон',
      'бекона',
      'ветчина',
      'ветчины',
    ],
  },
  {
    aliases: ['лук', 'луковица', 'луковый'],
    exactWords: [
      'лук',
      'лука',
      'луку',
      'луком',
      'луке',
      'луковица',
      'луковицы',
      'луковицу',
      'луковый',
      'луковая',
      'луковое',
      'луковые',
      'лучок',
      'лучка',
      'шалот',
      'порей',
    ],
    excludePrefixes: ['глубок', 'случа', 'каблук', 'плуг', 'излуч'],
  },
  {
    aliases: ['грибы', 'гриб', 'шампиньоны'],
    exactWords: [
      'гриб',
      'гриба',
      'грибы',
      'грибов',
      'грибами',
      'грибах',
      'грибной',
      'грибная',
      'грибное',
      'грибные',
      'грибным',
      'шампиньон',
      'шампиньоны',
      'шампиньонов',
      'шампиньонами',
      'вешенки',
      'вешенок',
      'опята',
      'опят',
      'лисички',
      'лисичек',
    ],
  },
  {
    aliases: ['творог', 'творожный'],
    exactWords: [
      'творог',
      'творога',
      'творогу',
      'творогом',
      'твороге',
      'творожный',
      'творожная',
      'творожное',
      'творожные',
      'творожным',
      'творожной',
      'творожок',
      'творожка',
      'творожком',
      'сырник',
      'сырники',
      'сырников',
      'сырниками',
    ],
  },
  {
    aliases: ['орехи', 'орех', 'арахис'],
    exactWords: [
      'орех',
      'ореха',
      'орехи',
      'орехов',
      'орехами',
      'орехах',
      'ореховый',
      'ореховая',
      'ореховое',
      'ореховые',
      'ореховой',
      'орешек',
      'орешки',
      'орешков',
      'арахис',
      'арахиса',
      'арахисом',
      'арахисовый',
      'арахисовая',
      'арахисовое',
      'арахисовой',
      'арахисовую',
      'арахисовым',
      'миндаль',
      'миндаля',
      'миндальный',
      'фундук',
      'фундука',
      'кешью',
      'грецкий',
      'грецкого',
      'грецких',
      'фисташки',
      'фисташек',
      'пекан',
    ],
  },
  {
    aliases: ['яйца', 'яйцо', 'омлет'],
    exactWords: [
      'яйцо',
      'яйца',
      'яиц',
      'яйцом',
      'яйцами',
      'яйце',
      'яйцах',
      'яичница',
      'яичницы',
      'яичницу',
      'яичный',
      'яичная',
      'яичное',
      'яичные',
      'омлет',
      'омлета',
      'омлетом',
      'скрэмбл',
      'скрембл',
      'глазунья',
      'желток',
      'желтка',
      'желтков',
    ],
  },
  {
    aliases: ['молоко', 'молочное', 'молочный'],
    exactWords: [
      'молоко',
      'молока',
      'молоку',
      'молоком',
      'молоке',
      'молочный',
      'молочная',
      'молочное',
      'молочные',
      'молочной',
      'молочным',
      'молочных',
    ],
    excludePrefixes: ['молот'],
  },
  {
    aliases: ['курица', 'куриное', 'куриная'],
    exactWords: [
      'курица',
      'курицы',
      'курицу',
      'курицей',
      'куриный',
      'куриная',
      'куриное',
      'куриные',
      'куриного',
      'куриной',
      'куриным',
      'куриных',
      'курочка',
      'курочки',
      'курочку',
    ],
  },
  {
    aliases: ['чеснок'],
    exactWords: [
      'чеснок',
      'чеснока',
      'чесноку',
      'чесноком',
      'чесночный',
      'чесночная',
      'чесночное',
      'чесночные',
      'чесночком',
    ],
  },
  {
    aliases: ['овсянка', 'овсяные хлопья', 'геркулес'],
    exactWords: [
      'овсянка',
      'овсянки',
      'овсянку',
      'овсянкой',
      'овсяный',
      'овсяная',
      'овсяное',
      'овсяные',
      'овсяных',
      'овсяным',
      'овсяной',
      'геркулес',
      'геркулеса',
    ],
  },
];

/** Быстрый индекс правил по нормализованному alias */
const RULE_BY_ALIAS = new Map<string, DislikeRule>();
for (const rule of KNOWN_DISLIKE_RULES) {
  for (const alias of rule.aliases) {
    RULE_BY_ALIAS.set(alias, rule);
  }
}

/** Допустимые русские падежные/прилагательные окончания для произвольных слов пользователя */
const ALLOWED_RU_SUFFIXES = new Set([
  '',
  'а',
  'я',
  'у',
  'ю',
  'о',
  'е',
  'и',
  'ы',
  'ь',
  'й',
  'ом',
  'ем',
  'ой',
  'ей',
  'ою',
  'ею',
  'ов',
  'ев',
  'ам',
  'ям',
  'ах',
  'ях',
  'ами',
  'ями',
  'ок',
  'ек',
  'ка',
  'ки',
  'ку',
  'ке',
  'кой',
  'ный',
  'ная',
  'ное',
  'ные',
  'ного',
  'ной',
  'ным',
  'ных',
  'овый',
  'овая',
  'овое',
  'овые',
  'ового',
  'овой',
  'овым',
  'овых',
  'евый',
  'евая',
  'евое',
  'евые',
]);

export function normalizeRussianText(raw: string): string {
  return raw.trim().toLowerCase().replace(/ё/g, 'е');
}

/** Разбивает текст на цельные слова-токены строго по границам букв (а-я, a-z) */
export function tokenizeRussianWords(raw: string): string[] {
  const norm = normalizeRussianText(raw);
  if (!norm) return [];
  return norm.split(/[^а-яa-z]+/i).filter((t) => t.length > 0);
}

/** Аккуратная основа для произвольного пользовательского слова (длина основы >= 4) */
function computeSafeRussianStem(word: string): string {
  if (word.length <= 4) return word;
  const twoCharEndings = [
    'ом',
    'ем',
    'ой',
    'ей',
    'ов',
    'ев',
    'ам',
    'ям',
    'ах',
    'ях',
    'ий',
    'ый',
    'ая',
    'ое',
    'ые',
    'ие',
  ];
  for (const end of twoCharEndings) {
    if (word.endsWith(end) && word.length - end.length >= 4) {
      return word.slice(0, -end.length);
    }
  }
  const oneCharEndings = ['а', 'я', 'у', 'ю', 'ы', 'и', 'е', 'о', 'ь', 'й'];
  for (const end of oneCharEndings) {
    if (word.endsWith(end) && word.length - 1 >= 4) {
      return word.slice(0, -1);
    }
  }
  return word;
}

/** Проверяет, совпадает ли один пользовательский токен (произвольное слово) с целым словом текста */
function matchArbitraryWordToken(dislikeWord: string, targetTokens: string[]): boolean {
  if (dislikeWord.length < 2) return false;

  // Короткие слова (2–3 буквы): только точное слово или базовый падеж (без чужих корней)
  if (dislikeWord.length <= 3) {
    for (const tok of targetTokens) {
      if (tok === dislikeWord) return true;
      if (tok.startsWith(dislikeWord)) {
        const tail = tok.slice(dislikeWord.length);
        if (
          tail === 'а' ||
          tail === 'у' ||
          tail === 'е' ||
          tail === 'и' ||
          tail === 'ы' ||
          tail === 'ом' ||
          tail === 'ой' ||
          tail === 'ов'
        ) {
          return true;
        }
      }
    }
    return false;
  }

  const stem = computeSafeRussianStem(dislikeWord);
  for (const tok of targetTokens) {
    if (tok === dislikeWord) return true;
    if (tok.startsWith(stem)) {
      const tail = tok.slice(stem.length);
      if (ALLOWED_RU_SUFFIXES.has(tail)) {
        return true;
      }
    }
  }
  return false;
}

interface CompiledRuleSets {
  exactSet: Set<string>;
  excludeSet: Set<string>;
  excludePrefixes: string[];
  safePrefixes: string[];
}

const COMPILED_RULE_CACHE = new WeakMap<DislikeRule, CompiledRuleSets>();
const RECIPE_TOKENS_CACHE = new WeakMap<Recipe, string[]>();

function getCompiledRuleSets(rule: DislikeRule): CompiledRuleSets {
  let cached = COMPILED_RULE_CACHE.get(rule);
  if (!cached) {
    cached = {
      exactSet: new Set(rule.exactWords),
      excludeSet: new Set(rule.excludeWords ?? []),
      excludePrefixes: rule.excludePrefixes ?? [],
      safePrefixes: rule.safePrefixes ?? [],
    };
    COMPILED_RULE_CACHE.set(rule, cached);
  }
  return cached;
}

function matchRuleAgainstTokens(rule: DislikeRule, tokens: string[]): boolean {
  const { exactSet, excludeSet, excludePrefixes, safePrefixes } = getCompiledRuleSets(rule);

  for (const tok of tokens) {
    if (excludeSet.has(tok)) continue;
    if (excludePrefixes.length > 0 && excludePrefixes.some((p) => tok.startsWith(p))) continue;

    if (exactSet.has(tok)) return true;
    if (safePrefixes.length > 0 && safePrefixes.some((p) => tok.startsWith(p))) return true;
  }

  if (rule.contextualCheck?.(tokens)) {
    return true;
  }

  return false;
}

/** Проверяет, содержит ли текст конкретный запрещённый продукт (строго по цельным словам и омонимам) */
export function matchesDislikedFoodInTokens(rawDislike: string, targetTokens: string[]): boolean {
  const norm = normalizeRussianText(rawDislike);
  if (!norm || targetTokens.length === 0) return false;

  // 1. Точное совпадение с правилом (целиком или по основному слову, например «печень куриная» → правило «печень»)
  const directRule = RULE_BY_ALIAS.get(norm);
  if (directRule) {
    return matchRuleAgainstTokens(directRule, targetTokens);
  }

  // 2. Произвольная фраза или слово пользователя: разбиваем на цельные слова
  const dislikeTokens = tokenizeRussianWords(norm);
  if (dislikeTokens.length === 0) return false;

  // Все слова фразы должны совпасть в целевых токенах (с учётом словаря правил для каждого слова)
  return dislikeTokens.every((dw) => {
    const wordRule = RULE_BY_ALIAS.get(dw);
    if (wordRule) {
      return matchRuleAgainstTokens(wordRule, targetTokens);
    }
    return matchArbitraryWordToken(dw, targetTokens);
  });
}

/** Возвращает список сработавших нелюбимых продуктов для произвольного текста */
export function findDislikedFoodHitsInText(text: string, dislikedFoods: string[]): string[] {
  if (dislikedFoods.length === 0 || !text.trim()) return [];
  const tokens = tokenizeRussianWords(text);
  if (tokens.length === 0) return [];

  const hits: string[] = [];
  for (const rawDislike of dislikedFoods) {
    if (matchesDislikedFoodInTokens(rawDislike, tokens)) {
      hits.push(rawDislike);
    }
  }
  return hits;
}

/**
 * Единая точка проверки рецепта на нелюбимые продукты.
 * Проверяет название, список ингредиентов и теги рецепта строго по цельным словам.
 */
export function findRecipeDislikedHits(recipe: Recipe, dislikedFoods: string[]): string[] {
  if (dislikedFoods.length === 0) return [];
  let tokens = RECIPE_TOKENS_CACHE.get(recipe);
  if (!tokens) {
    const combined = `${recipe.title} ${recipe.ingredients.join(' ')} ${recipe.ingredientTags.join(' ')}`;
    tokens = tokenizeRussianWords(combined);
    RECIPE_TOKENS_CACHE.set(recipe, tokens);
  }
  if (tokens.length === 0) return [];
  const hits: string[] = [];
  for (const rawDislike of dislikedFoods) {
    if (matchesDislikedFoodInTokens(rawDislike, tokens)) {
      hits.push(rawDislike);
    }
  }
  return hits;
}
