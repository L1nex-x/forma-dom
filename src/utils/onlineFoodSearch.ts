/**
 * Гибридный 3-уровневый онлайн-поисковик конкретных брендовых продуктов:
 * 1) Мгновенный локальный кэш (`forma_online_food_cache_v1`, до 250 товаров, работает офлайн);
 * 2) Open Food Facts API (RU поиск, таймаут 3500 мс);
 * 3) Системный `gemini-3.5-flash-lite` с Google Search Grounding (`tools: [{ google_search: {} }]`)
 *    и автоматическим мгновенным фолбэком на структурированный JSON-запрос при 429/ограничении квоты.
 */

import {
  buildGeminiEndpoint,
  FALLBACK_GEMINI_MODEL,
  getConfiguredProxyBaseUrls,
  SYSTEM_GEMINI_MODEL,
} from './foodVision';
import {
  classifyDrinkCategory,
  computeLiquidEntryHydration,
  type DrinkHydrationSummary,
  extractDrinkVolumeFromText,
} from './hydration';

const CACHE_KEY = 'forma_online_food_cache_v1';
const CACHE_LIMIT = 250;
const OFF_SEARCH_TIMEOUT_MS = 3500;
const GEMINI_TIMEOUT_MS = 22000;
function buildSearchGeminiEndpoint(model: string): string {
  const proxies = getConfiguredProxyBaseUrls();
  return buildGeminiEndpoint(model, proxies[0]);
}

/** Если Google Search Grounding вернул 429/403 — не тратим лишний roundtrip 20 минут */
const GROUNDING_COOLDOWN_KEY = 'forma_grounding_cooldown_until';
let groundingCooldownUntilMs = (() => {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.sessionStorage.getItem(GROUNDING_COOLDOWN_KEY);
    return raw ? Number.parseInt(raw, 10) || 0 : 0;
  } catch {
    return 0;
  }
})();

function setGroundingCooldown(untilMs: number): void {
  groundingCooldownUntilMs = untilMs;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(GROUNDING_COOLDOWN_KEY, String(untilMs));
  } catch {
    // ignore
  }
}

export interface OnlineFoodProduct {
  id: string;
  name: string;
  brand?: string;
  unit: 'g' | 'ml';
  kcalPer100: number;
  proteinPer100: number;
  fatPer100: number;
  carbsPer100: number;
  packageAmount?: number;
  servingAmount: number;
  servingLabel: string;
  source: 'off' | 'gemini-web' | 'gemini-ai' | 'cache';
  sourceBadge: string;
  cachedAt?: number;
}

export interface ProductPresetOption {
  label: string;
  amount: number;
}

export interface OnlineFoodSearchResult {
  items: OnlineFoodProduct[];
  offline: boolean;
  usedWebSearch: boolean;
  error?: string;
}

function getSystemGeminiKey(): string {
  const key = import.meta.env.VITE_GEMINI_API_KEY;
  return typeof key === 'string' ? key.trim() : '';
}

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[^a-zа-я0-9%.,\s-]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeQuery(text: string): string[] {
  return normalizeQuery(text)
    .split(' ')
    .filter((w) => w.length >= 2);
}

function roundOneDecimal(n: number): number {
  return Math.round(n * 10) / 10;
}

function clampNum(v: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof v === 'number' ? v : Number.parseFloat(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function isLikelyLiquidName(text: string): boolean {
  if (classifyDrinkCategory(text) !== 'none') return true;
  const norm = normalizeQuery(text);
  return /(сок|нектар|морс|напиток|вода|кола|cola|пепси|лимонад|квас|чай|кофе|молоко|кефир|ряженк|айран|тан|компот|энергетик|смузи|питьев|молочный коктейл|милкшейк|сок-|фреш|тархун|байкал|ситро|sprite|fanta|lipton|rich|добрый|любимый|сады придонья|j7|фруктовый сад)/i.test(
    norm,
  );
}

/** Извлекает объём/массу и единицу измерения из строки упаковки вроде "950 мл", "0,45 л", "130 g" */
function parsePackageQuantity(raw?: string | null): { amount?: number; unit?: 'g' | 'ml' } {
  if (!raw || typeof raw !== 'string') return {};
  const clean = raw.toLowerCase().replace(',', '.');
  const match = clean.match(/(\d+(?:\.\d+)?)\s*(мл|ml|л|l|г|гр|g|кг|kg)(?![а-яёa-z0-9])/i);
  if (!match) return {};
  const val = Number.parseFloat(match[1]);
  if (!Number.isFinite(val) || val <= 0) return {};
  const unitToken = match[2];
  if (unitToken === 'л' || unitToken === 'l') {
    return { amount: Math.round(val * 1000), unit: 'ml' };
  }
  if (unitToken === 'мл' || unitToken === 'ml') {
    return { amount: Math.round(val), unit: 'ml' };
  }
  if (unitToken === 'кг' || unitToken === 'kg') {
    return { amount: Math.round(val * 1000), unit: 'g' };
  }
  return { amount: Math.round(val), unit: 'g' };
}

function makeProductId(name: string, brand?: string): string {
  const slug = normalizeQuery(`${brand ?? ''} ${name}`)
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return `online-${slug || 'item'}`;
}

export function computeOnlineProductMacros(product: OnlineFoodProduct, amount: number) {
  const safeAmount = Math.max(5, Math.min(3000, Math.round(amount)));
  const k = safeAmount / 100;
  return {
    amount: safeAmount,
    kcal: Math.round(product.kcalPer100 * k),
    protein: Math.round(product.proteinPer100 * k),
    fat: Math.round(product.fatPer100 * k),
    carbs: Math.round(product.carbsPer100 * k),
  };
}

/**
 * Определяет вклад продукта из онлайн-поиска в дневную норму воды (100% / 80% / 0%):
 * — распознаёт напитки через `hydration.ts`, даже если источник указал вес в г (для напитков 1 г ≈ 1 мл);
 * — при отсутствии явного объёма берёт объём из названия («450 мл», «0.45 л») или упаковки/порции.
 */
export function computeOnlineProductHydration(
  product: OnlineFoodProduct,
  amount?: number,
  kcal?: number,
): DrinkHydrationSummary {
  const fullName = `${product.brand ?? ''} ${product.name}`.trim();
  const explicitAmount =
    typeof amount === 'number' && Number.isFinite(amount) && amount > 0 ? amount : undefined;
  const resolvedAmount =
    explicitAmount ??
    extractDrinkVolumeFromText(product.name) ??
    product.packageAmount ??
    product.servingAmount;
  const computedKcal =
    typeof kcal === 'number' && Number.isFinite(kcal)
      ? kcal
      : Math.round((product.kcalPer100 * resolvedAmount) / 100);

  return computeLiquidEntryHydration({
    name: fullName,
    unit: product.unit,
    amount: resolvedAmount,
    kcal: computedKcal,
  });
}

/**
 * Умные быстрые пресеты порции и упаковки под конкретный продукт:
 * — для сока 950 мл: Стакан 250 мл · Полпачки 475 мл · Вся пачка 950 мл
 * — для творога/йогурта 130 г: 1 уп. 130 г · 100 г · 2 уп. 260 г
 */
export function buildProductPresets(product: OnlineFoodProduct): ProductPresetOption[] {
  const suffix = product.unit === 'ml' ? 'мл' : 'г';
  const presets: ProductPresetOption[] = [];
  const seen = new Set<number>();

  const pushUnique = (label: string, amount: number) => {
    const safe = Math.max(10, Math.min(3000, Math.round(amount)));
    if (seen.has(safe)) return;
    seen.add(safe);
    presets.push({ label, amount: safe });
  };

  if (product.unit === 'ml') {
    const glass =
      product.servingAmount >= 120 && product.servingAmount <= 350 ? product.servingAmount : 250;
    pushUnique(
      product.servingLabel && product.servingAmount === glass
        ? product.servingLabel
        : `Стакан ${glass} мл`,
      glass,
    );
    if (product.packageAmount && product.packageAmount > glass + 80) {
      const half = Math.round(product.packageAmount / 2);
      if (half >= 150 && Math.abs(half - glass) >= 60) {
        pushUnique(`Полпачки ${half} мл`, half);
      }
      pushUnique(`Вся упаковка ${product.packageAmount} мл`, product.packageAmount);
    } else if (product.packageAmount) {
      pushUnique(`Упаковка ${product.packageAmount} мл`, product.packageAmount);
    } else {
      pushUnique('Бутылка 500 мл', 500);
    }
    if (presets.length < 3) {
      pushUnique(`100 ${suffix}`, 100);
    }
    return presets.slice(0, 4);
  }

  // Твёрдая еда / йогурт / батончик / бургер
  if (product.packageAmount && product.packageAmount >= 20 && product.packageAmount <= 450) {
    pushUnique(`1 уп. · ${product.packageAmount} г`, product.packageAmount);
    if (product.servingAmount && product.servingAmount !== product.packageAmount) {
      pushUnique(
        product.servingLabel || `Порция ${product.servingAmount} г`,
        product.servingAmount,
      );
    }
    if (product.packageAmount >= 220) {
      pushUnique(
        `Полпачки ${Math.round(product.packageAmount / 2)} г`,
        Math.round(product.packageAmount / 2),
      );
    } else if (product.packageAmount <= 180) {
      pushUnique(`2 уп. · ${product.packageAmount * 2} г`, product.packageAmount * 2);
    }
    pushUnique('100 г', 100);
  } else {
    pushUnique(
      product.servingLabel || `Порция ${product.servingAmount} г`,
      product.servingAmount || 150,
    );
    pushUnique('100 г', 100);
    if (product.packageAmount && product.packageAmount <= 1200) {
      pushUnique(
        `Полпачки ${Math.round(product.packageAmount / 2)} г`,
        Math.round(product.packageAmount / 2),
      );
      pushUnique(`Вся пачка ${product.packageAmount} г`, product.packageAmount);
    } else {
      pushUnique('200 г', 200);
    }
  }

  return presets.slice(0, 4);
}

// ==================== УРОВЕНЬ 1: ЛОКАЛЬНЫЙ КЭШ (до 250 товаров) ====================

function readCacheRaw(): OnlineFoodProduct[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OnlineFoodProduct =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as OnlineFoodProduct).name === 'string' &&
        typeof (item as OnlineFoodProduct).kcalPer100 === 'number',
    );
  } catch {
    return [];
  }
}

function writeCacheRaw(items: OnlineFoodProduct[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = [...items]
      .sort((a, b) => (b.cachedAt ?? 0) - (a.cachedAt ?? 0))
      .slice(0, CACHE_LIMIT);
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // Превышена квота localStorage — безопасно пропускаем
  }
}

export function saveProductsToCache(products: OnlineFoodProduct[]): void {
  if (products.length === 0) return;
  const existing = readCacheRaw();
  const byId = new Map<string, OnlineFoodProduct>();
  for (const item of existing) {
    byId.set(item.id, item);
  }
  const now = Date.now();
  for (const prod of products) {
    byId.set(prod.id, {
      ...prod,
      cachedAt: now,
    });
  }
  writeCacheRaw(Array.from(byId.values()));
}

function scoreProductMatch(query: string, product: OnlineFoodProduct): number {
  const qNorm = normalizeQuery(query);
  if (!qNorm) return 0;
  const haystack = normalizeQuery(`${product.brand ?? ''} ${product.name}`);
  if (!haystack) return 0;
  if (haystack === qNorm) return 1;
  if (haystack.includes(qNorm)) return 0.92;

  const qTokens = tokenizeQuery(qNorm);
  if (qTokens.length === 0) return 0;
  const hWords = haystack.split(' ');
  let matched = 0;
  for (const qt of qTokens) {
    const stem = qt.length >= 5 ? qt.slice(0, -1) : qt;
    if (hWords.some((hw) => hw.startsWith(stem) || hw.includes(qt))) {
      matched += 1;
    }
  }
  return matched / qTokens.length;
}

/** Мгновенный офлайн-поиск по ранее найденным брендовым товарам */
export function searchOnlineFoodCache(query: string, limit = 6): OnlineFoodProduct[] {
  const qNorm = normalizeQuery(query);
  if (qNorm.length < 2) return [];
  const all = readCacheRaw();
  const scored: { item: OnlineFoodProduct; score: number }[] = [];

  for (const item of all) {
    const score = scoreProductMatch(qNorm, item);
    if (score >= 0.55) {
      scored.push({
        item: {
          ...item,
          source: 'cache',
          sourceBadge: item.sourceBadge || 'Кэш',
        },
        score,
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || (b.item.cachedAt ?? 0) - (a.item.cachedAt ?? 0))
    .slice(0, limit)
    .map((s) => s.item);
}

// ==================== УРОВЕНЬ 2A: OPEN FOOD FACTS API ====================

interface OffRawProduct {
  product_name?: string;
  product_name_ru?: string;
  brands?: string;
  quantity?: string;
  serving_size?: string;
  nutriments?: Record<string, unknown>;
}

function mapOffProduct(raw: OffRawProduct): OnlineFoodProduct | null {
  const rawName = (raw.product_name_ru || raw.product_name || '').trim();
  if (!rawName || rawName.length < 2) return null;

  const nut = raw.nutriments ?? {};
  const kcalRaw =
    nut['energy-kcal_100g'] ??
    nut['energy-kcal_100ml'] ??
    nut['energy-kcal'] ??
    (typeof nut.energy_100g === 'number' ? nut.energy_100g / 4.184 : undefined);
  const kcalPer100 = clampNum(kcalRaw, -1, 0, 950);
  if (kcalPer100 < 0) return null;

  const proteinPer100 = roundOneDecimal(
    clampNum(nut.proteins_100g ?? nut.proteins_100ml ?? nut.proteins, 0, 0, 100),
  );
  const fatPer100 = roundOneDecimal(clampNum(nut.fat_100g ?? nut.fat_100ml ?? nut.fat, 0, 0, 100));
  const carbsPer100 = roundOneDecimal(
    clampNum(nut.carbohydrates_100g ?? nut.carbohydrates_100ml ?? nut.carbohydrates, 0, 0, 100),
  );

  const brand = raw.brands?.split(',')[0]?.trim();
  const displayName =
    brand && !normalizeQuery(rawName).includes(normalizeQuery(brand))
      ? `${rawName} · ${brand}`
      : rawName;

  const pkgParsed = parsePackageQuantity(raw.quantity);
  const nameParsed = parsePackageQuantity(rawName);
  const srvParsed = parsePackageQuantity(raw.serving_size);
  const detectedDrink = classifyDrinkCategory(`${brand ?? ''} ${rawName}`) !== 'none';
  const unit: 'g' | 'ml' = detectedDrink
    ? 'ml'
    : (pkgParsed.unit ??
      nameParsed.unit ??
      srvParsed.unit ??
      (isLikelyLiquidName(`${brand ?? ''} ${rawName}`) ? 'ml' : 'g'));

  const packageAmount = pkgParsed.amount ?? nameParsed.amount;
  const servingAmount =
    srvParsed.amount ??
    (unit === 'ml'
      ? packageAmount && packageAmount <= 350
        ? packageAmount
        : 250
      : packageAmount && packageAmount <= 250
        ? packageAmount
        : 100);
  const servingLabel =
    unit === 'ml'
      ? servingAmount === packageAmount
        ? `Упаковка ${servingAmount} мл`
        : `Стакан ${servingAmount} мл`
      : servingAmount === packageAmount
        ? `1 уп. ${servingAmount} г`
        : `Порция ${servingAmount} г`;

  return {
    id: makeProductId(displayName, brand),
    name: displayName.slice(0, 92),
    brand: brand?.slice(0, 40),
    unit,
    kcalPer100: Math.round(kcalPer100),
    proteinPer100,
    fatPer100,
    carbsPer100,
    packageAmount,
    servingAmount,
    servingLabel,
    source: 'off',
    sourceBadge: 'Open Food Facts',
  };
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<T | null> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function searchOpenFoodFacts(
  query: string,
  signal?: AbortSignal,
): Promise<OnlineFoodProduct[]> {
  const encoded = encodeURIComponent(query.trim());
  const url =
    `https://ru.openfoodfacts.org/cgi/search.pl?search_terms=${encoded}` +
    '&search_simple=1&action=process&json=1&page_size=8' +
    '&fields=product_name,product_name_ru,brands,quantity,serving_size,nutriments';

  const data = await fetchJsonWithTimeout<{ products?: OffRawProduct[] }>(
    url,
    OFF_SEARCH_TIMEOUT_MS,
    signal,
  );
  if (!data?.products || !Array.isArray(data.products)) return [];

  const out: OnlineFoodProduct[] = [];
  const seen = new Set<string>();
  for (const raw of data.products) {
    const mapped = mapOffProduct(raw);
    if (!mapped || seen.has(mapped.id)) continue;
    seen.add(mapped.id);
    out.push(mapped);
  }
  return out;
}

// ==================== УРОВЕНЬ 2B: GEMINI 3.5 FLASH-LITE + GOOGLE SEARCH GROUNDING ====================

function parseJsonArrayLoose(rawText: string): Record<string, unknown>[] {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  const tryParse = (s: string): Record<string, unknown>[] | null => {
    try {
      const parsed = JSON.parse(s);
      if (Array.isArray(parsed)) {
        return parsed.filter((x): x is Record<string, unknown> =>
          Boolean(x && typeof x === 'object'),
        );
      }
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.items)) {
          return obj.items.filter((x): x is Record<string, unknown> =>
            Boolean(x && typeof x === 'object'),
          );
        }
        if (typeof obj.name === 'string') return [obj];
      }
      return null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(candidate);
  if (direct) return direct;

  const firstArr = candidate.indexOf('[');
  const lastArr = candidate.lastIndexOf(']');
  if (firstArr >= 0 && lastArr > firstArr) {
    const sliced = tryParse(candidate.slice(firstArr, lastArr + 1));
    if (sliced) return sliced;
  }

  const firstObj = candidate.indexOf('{');
  const lastObj = candidate.lastIndexOf('}');
  if (firstObj >= 0 && lastObj > firstObj) {
    const sliced = tryParse(candidate.slice(firstObj, lastObj + 1));
    if (sliced) return sliced;
  }

  return [];
}

function extractGeminiAnswerText(data: {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
}): string {
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const answerParts = parts.filter((p) => typeof p.text === 'string' && !p.thought);
  const chosen = answerParts.length > 0 ? answerParts : parts;
  return chosen
    .map((p) => p.text ?? '')
    .join('')
    .trim();
}

function sanitizeGeminiProduct(
  raw: Record<string, unknown>,
  viaWebSearch: boolean,
): OnlineFoodProduct | null {
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 92) : '';
  if (!name || name.length < 2) return null;

  const brand =
    typeof raw.brand === 'string' && raw.brand.trim() ? raw.brand.trim().slice(0, 40) : undefined;
  const rawUnit = String(raw.unit ?? '')
    .toLowerCase()
    .trim();
  const fullLabel = `${brand ?? ''} ${name}`;
  const nameParsed = parsePackageQuantity(name);
  const detectedDrink = classifyDrinkCategory(fullLabel) !== 'none';
  const unit: 'g' | 'ml' = detectedDrink
    ? 'ml'
    : rawUnit === 'ml' || rawUnit === 'мл'
      ? 'ml'
      : rawUnit === 'g' || rawUnit === 'г'
        ? 'g'
        : (nameParsed.unit ?? (isLikelyLiquidName(fullLabel) ? 'ml' : 'g'));

  const kcalPer100 = Math.round(clampNum(raw.kcalPer100, -1, 0, 950));
  if (kcalPer100 < 0) return null;

  const proteinPer100 = roundOneDecimal(clampNum(raw.proteinPer100, 0, 0, 100));
  const fatPer100 = roundOneDecimal(clampNum(raw.fatPer100, 0, 0, 100));
  const carbsPer100 = roundOneDecimal(clampNum(raw.carbsPer100, 0, 0, 100));

  const pkgRaw = clampNum(raw.packageAmount, 0, 0, 5000);
  const packageAmount = pkgRaw >= 15 ? Math.round(pkgRaw) : nameParsed.amount;
  const servingRaw = clampNum(raw.servingAmount, 0, 0, 2000);
  const servingAmount =
    servingRaw >= 15
      ? Math.round(servingRaw)
      : unit === 'ml'
        ? packageAmount && packageAmount <= 350
          ? packageAmount
          : 250
        : packageAmount && packageAmount <= 250
          ? packageAmount
          : 100;

  const rawLabel = typeof raw.servingLabel === 'string' ? raw.servingLabel.trim().slice(0, 32) : '';
  const servingLabel =
    rawLabel || (unit === 'ml' ? `Стакан ${servingAmount} мл` : `Порция ${servingAmount} г`);

  return {
    id: makeProductId(name, brand),
    name,
    brand,
    unit,
    kcalPer100,
    proteinPer100,
    fatPer100,
    carbsPer100,
    packageAmount,
    servingAmount,
    servingLabel,
    source: viaWebSearch ? 'gemini-web' : 'gemini-ai',
    sourceBadge: viaWebSearch ? 'Упаковка · интернет' : 'Этикетка · база',
  };
}

function buildGeminiSearchPrompt(query: string): string {
  return `Найди точные данные с этикетки/упаковки (или официального меню сети РФ/СНГ) для запроса: "${query}".
Правила:
1. Если запрос — реально несъедобный предмет или мусор, верни пустой массив [].
2. ЛЮБЫЕ НАПИТКИ (вода, минералка, чай, кофе, американо, капучино, латте, раф, соки, морсы, компот, лимонады, газировки обычные и Zero / без сахара, энергетики обычные и без сахара, молоко, кефир, питьевые йогурты, смузи, молочные/протеиновые коктейли, гейнеры, какао, квас, изотоники, безалкогольные и алкогольные напитки) — ПОЛНОЦЕННЫЕ ВАЛИДНЫЕ ПРОДУКТЫ! Никогда не возвращай [] для напитков, в том числе с 0 ккал (вода, чай без сахара, Cola Zero, энергетик Zero — ставь kcalPer100: 0, proteinPer100: 0, fatPer100: 0, carbsPer100: 0).
3. Верни 1–4 наиболее точных реальных варианта (с брендом, точным вкусом, процентом жирности или позицией из сети).
4. Для всех напитков ОБЯЗАТЕЛЬНО ставь "unit": "ml", для твёрдой еды — "unit": "g".
5. КБЖУ указывай строго на 100 г или 100 мл (>= 0). packageAmount — реальный вес/объём стандартной упаковки (напр. 450 для банки энергетика, 330 для банки газировки, 950 для сока, 130 для йогурта Epica, 180 для творога). servingAmount — удобная порция (напр. 250 для стакана или объём 1 банки/бутылки).
Верни ТОЛЬКО чистый JSON-массив без markdown и пояснений строго вида:
[{"name":"Точное название с брендом и вкусом","brand":"Бренд","unit":"ml","kcalPer100":45,"proteinPer100":0,"fatPer100":0,"carbsPer100":11,"packageAmount":450,"servingAmount":450,"servingLabel":"Банка 450 мл"}]`;
}

async function queryGeminiFoodProducts(
  query: string,
  options: { signal?: AbortSignal } = {},
): Promise<{ items: OnlineFoodProduct[]; usedWebSearch: boolean }> {
  const apiKey = getSystemGeminiKey();
  if (!apiKey) return { items: [], usedWebSearch: false };

  const prompt = buildGeminiSearchPrompt(query);

  const runRequest = async (model: string, mode: 'grounding' | 'structured' | 'plain') => {
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onAbort, { once: true });
    const timer = window.setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

    try {
      const body: Record<string, unknown> = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig:
          mode === 'grounding'
            ? {
                temperature: 0.1,
                thinkingConfig: { thinkingLevel: 'minimal' },
              }
            : mode === 'plain'
              ? {
                  temperature: 0.1,
                  responseMimeType: 'application/json',
                }
              : {
                  temperature: 0.1,
                  thinkingConfig: { thinkingLevel: 'minimal' },
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: 'OBJECT',
                    properties: {
                      items: {
                        type: 'ARRAY',
                        items: {
                          type: 'OBJECT',
                          properties: {
                            name: { type: 'STRING' },
                            brand: { type: 'STRING' },
                            unit: { type: 'STRING', enum: ['g', 'ml'] },
                            kcalPer100: { type: 'NUMBER' },
                            proteinPer100: { type: 'NUMBER' },
                            fatPer100: { type: 'NUMBER' },
                            carbsPer100: { type: 'NUMBER' },
                            packageAmount: { type: 'INTEGER' },
                            servingAmount: { type: 'INTEGER' },
                            servingLabel: { type: 'STRING' },
                          },
                          required: [
                            'name',
                            'unit',
                            'kcalPer100',
                            'proteinPer100',
                            'fatPer100',
                            'carbsPer100',
                            'servingAmount',
                            'servingLabel',
                          ],
                        },
                      },
                    },
                    required: ['items'],
                  },
                },
      };

      if (mode === 'grounding') {
        body.tools = [{ google_search: {} }];
      }

      const resp = await fetch(buildSearchGeminiEndpoint(model), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!resp.ok) {
        const errJson = (await resp.json().catch(() => null)) as {
          error?: { status?: string; message?: string };
        } | null;
        console.warn(
          '[Forma Search] HTTP error:',
          model,
          mode,
          resp.status,
          errJson?.error?.status ?? '',
          errJson?.error?.message ?? '',
        );
        return { ok: false as const, status: resp.status };
      }

      const data = (await resp.json()) as {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
      };
      const rawText = extractGeminiAnswerText(data);
      const rows = parseJsonArrayLoose(rawText);
      const parsed = rows
        .map((row) => sanitizeGeminiProduct(row, mode === 'grounding'))
        .filter((x): x is OnlineFoodProduct => Boolean(x))
        .slice(0, 4);

      return { ok: true as const, items: parsed };
    } catch {
      return { ok: false as const, status: 0 };
    } finally {
      window.clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
    }
  };

  // 1. Пробуем живой Google Search Grounding (если не на cooldown)
  const canTryGrounding = Date.now() >= groundingCooldownUntilMs;
  if (canTryGrounding) {
    const grounded = await runRequest(SYSTEM_GEMINI_MODEL, 'grounding');
    if (grounded.ok && grounded.items.length > 0) {
      return { items: grounded.items, usedWebSearch: true };
    }
    if (
      !grounded.ok &&
      (grounded.status === 429 || grounded.status === 403 || grounded.status === 400)
    ) {
      setGroundingCooldown(Date.now() + 20 * 60 * 1000);
    }
  }

  // 2. Структурированный запрос на основной модели
  const structured = await runRequest(SYSTEM_GEMINI_MODEL, 'structured');
  if (structured.ok && structured.items.length > 0) {
    return { items: structured.items, usedWebSearch: false };
  }

  // 3. Failover на резервную модель (и при 400 — чистый JSON без responseSchema)
  if (!options.signal?.aborted) {
    const fallbackMode = structured.status === 400 ? 'plain' : 'structured';
    const backup = await runRequest(FALLBACK_GEMINI_MODEL, fallbackMode);
    if (backup.ok) {
      return { items: backup.items, usedWebSearch: false };
    }
    if (backup.status === 400 && fallbackMode !== 'plain') {
      const plainBackup = await runRequest(FALLBACK_GEMINI_MODEL, 'plain');
      if (plainBackup.ok) {
        return { items: plainBackup.items, usedWebSearch: false };
      }
    }
  }

  return { items: [], usedWebSearch: false };
}

// ==================== ПУБЛИЧНЫЕ ТОЧКИ ВХОДА ====================

/**
 * Единый онлайн-поиск конкретного брендового продукта:
 * 1) сначала проверяет Open Food Facts (3500 мс);
 * 2) если нет точного совпадения по бренду + вкусу (или передан forceWeb) — подключает Gemini 3.5 Flash-Lite;
 * 3) сливает, сортирует по релевантности и кэширует результаты локально.
 */
export async function searchOnlineFoodProducts(
  query: string,
  options: { forceGemini?: boolean; signal?: AbortSignal } = {},
): Promise<OnlineFoodSearchResult> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return { items: [], offline: false, usedWebSearch: false };
  }

  const cachedHits = searchOnlineFoodCache(trimmed, 4);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      items: cachedHits,
      offline: true,
      usedWebSearch: false,
    };
  }

  // Источник А: Open Food Facts (быстрый запрос с таймаутом 3.5 сек)
  const offItems = await searchOpenFoodFacts(trimmed, options.signal);
  const bestOffScore = offItems.reduce(
    (best, item) => Math.max(best, scoreProductMatch(trimmed, item)),
    0,
  );

  let geminiItems: OnlineFoodProduct[] = [];
  let usedWebSearch = false;

  // Источник Б: запускаем автоматически, если OFF не дал сильного точного совпадения по бренду+вкусу
  const needGemini = options.forceGemini || offItems.length === 0 || bestOffScore < 0.78;
  if (needGemini && !options.signal?.aborted) {
    const gemRes = await queryGeminiFoodProducts(trimmed, { signal: options.signal });
    geminiItems = gemRes.items;
    usedWebSearch = gemRes.usedWebSearch;
  }

  // Объединяем и дедуплицируем: точные совпадения выше
  const mergedMap = new Map<string, OnlineFoodProduct>();
  for (const item of [...geminiItems, ...offItems, ...cachedHits]) {
    const normKey = normalizeQuery(`${item.brand ?? ''} ${item.name}`);
    if (!mergedMap.has(normKey)) {
      mergedMap.set(normKey, item);
    }
  }

  const ranked = Array.from(mergedMap.values())
    .sort((a, b) => {
      const sa = scoreProductMatch(trimmed, a) + (a.source === 'gemini-web' ? 0.08 : 0);
      const sb = scoreProductMatch(trimmed, b) + (b.source === 'gemini-web' ? 0.08 : 0);
      return sb - sa;
    })
    .slice(0, 6);

  // Сохраняем свежие онлайн-результаты в локальный кэш (до 250 товаров)
  const freshToCache = [...geminiItems, ...offItems];
  if (freshToCache.length > 0) {
    saveProductsToCache(freshToCache);
  }

  return {
    items: ranked,
    offline: false,
    usedWebSearch,
  };
}
