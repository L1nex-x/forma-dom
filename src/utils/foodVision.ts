/**
 * Системный модуль ИИ «Формы» v6.2 (Google Gemini 3.5 Flash-Lite + резерв Gemini 3.1 Flash-Lite):
 * — работает полностью «из коробки» через сборочный секрет VITE_GEMINI_API_KEY;
 * — минимальная задержка за счёт thinkingLevel: 'minimal', mediaResolution, maxOutputTokens и компактного JPEG (~896px);
 * — EXIF-ориентация через createImageBitmap, AbortController-отмена, автоматический ретрай/failover при 429/5xx;
 * — понятные человеческие ошибки (FoodAiError) без глухих заглушек.
 */

import type { DishClarificationRecord, DishIngredientBreakdownItem } from '../types/app';
import {
  classifyDrinkCategory,
  computeLiquidEntryHydration,
  type DrinkCategory,
  isValidDrinkCategory,
  resolveHydrationInfo,
} from './hydration';

export const SYSTEM_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const MAX_VISION_PAYLOAD_BYTES = 450 * 1024;
const DIRECT_GEMINI_ORIGIN = 'https://generativelanguage.googleapis.com';

/**
 * Возвращает список настроенных URL прокси-серверов (через запятую в VITE_GEMINI_PROXY_URL).
 * Если прокси настроены, клиент маршрутизирует запросы СТРОГО через них и никогда
 * не откатывается втихую на прямой generativelanguage.googleapis.com.
 */
export function getConfiguredProxyBaseUrls(rawOverride?: string): string[] {
  const raw =
    rawOverride !== undefined
      ? rawOverride
      : typeof import.meta.env?.VITE_GEMINI_PROXY_URL === 'string'
        ? import.meta.env.VITE_GEMINI_PROXY_URL
        : '';
  return raw
    .split(/[\s,;]+/)
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter((u) => /^https?:\/\//i.test(u));
}

export function buildGeminiEndpoint(model: string, proxyBaseUrl?: string): string {
  const base = proxyBaseUrl?.trim().replace(/\/+$/, '');
  if (base) {
    if (base.includes('{model}')) {
      return base.replace('{model}', encodeURIComponent(model));
    }
    if (/\/v1beta\/models\/[^/]+:generateContent$/i.test(base)) {
      return base;
    }
    return `${base}/v1beta/models/${model}:generateContent`;
  }
  return `${DIRECT_GEMINI_ORIGIN}/v1beta/models/${model}:generateContent`;
}

/**
 * Строгий детектор реальной региональной блокировки Gemini API:
 * срабатывает ТОЛЬКО на явные гео-сообщения Google и НИКОГДА не даёт ложных срабатываний
 * на обычный HTTP 400, FAILED_PRECONDITION без гео-контекста или произвольное слово "region".
 */
const EXPLICIT_REGION_BLOCK_RE =
  /user location is not supported|location is not supported|country,\s*region,\s*or territory not supported|not available in your (?:country|region|location)|unsupported (?:region|country|location)/i;

export type FoodAiErrorCode =
  | 'offline'
  | 'no_key'
  | 'timeout'
  | 'quota'
  | 'auth'
  | 'region'
  | 'schema'
  | 'network'
  | 'server'
  | 'blocked'
  | 'parse'
  | 'bad_image'
  | 'aborted';

export class FoodAiError extends Error {
  readonly code: FoodAiErrorCode;
  readonly httpStatus?: number;
  readonly retryable: boolean;

  constructor(
    code: FoodAiErrorCode,
    message: string,
    options?: { httpStatus?: number; retryable?: boolean },
  ) {
    super(message);
    this.name = 'FoodAiError';
    this.code = code;
    this.httpStatus = options?.httpStatus;
    this.retryable = options?.retryable ?? true;
  }
}

export function isAbortError(err: unknown): boolean {
  if (err instanceof FoodAiError && err.code === 'aborted') return true;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  return false;
}

export function formatFoodAiError(
  err: unknown,
  fallback = 'Не удалось разобрать снимок. Нажми «Повторить».',
): string {
  if (err instanceof FoodAiError) return err.message;
  if (err instanceof DOMException && err.name === 'AbortError') {
    return 'Запрос отменён.';
  }
  if (err instanceof TypeError && /fetch|network|load/i.test(err.message)) {
    return 'Не удалось связаться с сервером. Проверь интернет и нажми «Повторить».';
  }
  if (err instanceof Error && err.message.trim()) {
    const m = err.message.trim();
    // Отфильтровываем сырые англоязычные ошибки браузера / JSON-парсера
    if (/unexpected token|unexpected end|json|failed to fetch|networkerror/i.test(m)) {
      return fallback;
    }
    return m;
  }
  return fallback;
}

export interface RecognizedOrderItem {
  id: string;
  name: string;
  portionLabel?: string;
  qty: number;
  grams: number;
  unit: 'g' | 'ml';
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  drinkCategory?: DrinkCategory;
  hydrationMl?: number;
}

export interface FoodPhotoAnalysisResult {
  isEdible: boolean;
  rejectionReason?: string;
  inputKind: 'dish_photo' | 'order_screenshot';
  merchantName?: string;
  dishName: string;
  components: string[];
  grams: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  confidence: 'high' | 'medium' | 'low';
  note?: string;
  orderItems?: RecognizedOrderItem[];
  drinkVolumeMl?: number;
  drinkName?: string;
  drinkCategory?: DrinkCategory;
  hydrationMl?: number;
  isPureWater?: boolean;
  elapsedMs?: number;
}

export interface GeneratedDishResult {
  isEdible: boolean;
  rejectionReason?: string;
  dishName: string;
  prepMinutes: number;
  grams: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  ingredients: string[];
  steps: string[];
  tip?: string;
}

export interface FoodLabelAnalysisResult {
  isLabel: boolean;
  rejectionReason?: string;
  /** Источник распознавания: таблица КБЖУ/состав с этикетки или лицевая сторона упаковки / бренд / логотип */
  recognitionSource?: 'table' | 'front_pack';
  /** true, если вес нетто на лицевой стороне не виден и подставлен стандартный вес заводской упаковки */
  packageAmountEstimated?: boolean;
  productName: string;
  brand?: string;
  unit: 'g' | 'ml';
  kcalPer100: number;
  proteinPer100: number;
  fatPer100: number;
  carbsPer100: number;
  packageAmount?: number;
  servingAmount?: number;
  ingredientsText: string;
  compositionSummary: string;
  elapsedMs?: number;
}

export interface FoodClarificationOption {
  id: string;
  label: string;
  isDefault?: boolean;
}

export interface FoodClarificationQuestion {
  id: string;
  question: string;
  category: 'composition' | 'cooking' | 'portion' | 'sauce';
  allowMultiple: boolean;
  options: FoodClarificationOption[];
}

export type FoodPhotoInputKind = 'dish_photo' | 'order_screenshot' | 'label_table' | 'front_pack';
export type FoodPhotoContextTag = 'Этикетка' | 'Упаковка' | 'Блюдо' | 'Напиток' | 'Заказ';

export interface FoodInitialAnalysisResult {
  isEdible: boolean;
  rejectionReason?: string;
  inputKind: FoodPhotoInputKind;
  /** Короткий контекстный тег, автоматически выбранный ИИ по снимку */
  contextTag?: FoodPhotoContextTag;
  /** Заполняется автоматически при распознавании таблицы КБЖУ или лицевой стороны упаковки */
  labelData?: FoodLabelAnalysisResult;
  merchantName?: string;
  dishName: string;
  components: string[];
  ingredientsBreakdown: DishIngredientBreakdownItem[];
  questions: FoodClarificationQuestion[];
  grams: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  confidence: 'high' | 'medium' | 'low';
  note?: string;
  orderItems?: RecognizedOrderItem[];
  drinkVolumeMl?: number;
  drinkName?: string;
  drinkCategory?: DrinkCategory;
  hydrationMl?: number;
  isPureWater?: boolean;
  elapsedMs?: number;
}

export interface FoodRefinedBreakdownResult {
  dishName: string;
  note?: string;
  confidence: 'high' | 'medium' | 'low';
  ingredientsBreakdown: DishIngredientBreakdownItem[];
  grams: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  drinkVolumeMl?: number;
  drinkName?: string;
  drinkCategory?: DrinkCategory;
  hydrationMl?: number;
  isPureWater?: boolean;
  usedFallback?: boolean;
}

export interface CompressedPhoto {
  base64: string;
  mimeType: 'image/jpeg';
  previewDataUrl: string;
  width: number;
  height: number;
  sizeKb: number;
}

function getSystemGeminiKey(): string {
  const key = import.meta.env.VITE_GEMINI_API_KEY;
  return typeof key === 'string' ? key.trim() : '';
}

export function isSystemAiReady(): boolean {
  return getSystemGeminiKey().length > 0;
}

const DRINKS_VALID_RULE = `ВАЖНОЕ ПРАВИЛО ПО НАПИТКАМ:
- ЛЮБЫЕ НАПИТКИ — ВСЕГДА ВАЛИДНЫЙ ПИЩЕВОЙ ВВОД ("isEdible": true), НИКОГДА НЕ ОТКЛОНЯЙ ИХ КАК «НЕ ЕДУ»: вода (обычная, минеральная), чай, кофе (эспрессо, американо, капучино, латте, раф, айс-кофе), соки, морсы, газировки (обычные и Zero / без сахара), энергетики, молоко, кефир, питьевые йогурты, смузи, молочные и протеиновые коктейли, гейнеры, лимонады, какао, компот, квас, алкогольные и безалкогольные напитки — в стакане, кружке, шейкере, бутылке, банке или пакете.
- Напитки с 0 ккал (вода, чай без сахара, чёрный кофе/американо, Cola Zero, энергетики без сахара) полностью валидны ("isEdible": true, kcal=0, protein=0, fat=0, carbs=0).
- Сложный напиток (например, «Капучино 300 мл» или «Энергетик 450 мл») возвращай ЦЕЛИКОМ 1 позицией с isLiquid: true и объёмом в мл в "grams" (НЕ дроби на воду, кофейные зёрна и сахар).`;

const PHOTO_SYSTEM_PROMPT = `Ты — строгий и точный нутрициолог-эксперт по оценке блюд и напитков по фотографии и разбору заказов/чеков питания.

ГЛАВНОЕ ПРАВИЛО (проверка съедобности и типа снимка):
1. Сначала определи, что на изображении. Валидным вводом ("isEdible": true) считаются ДВА типа изображений:
   - "inputKind": "dish_photo" — реальное фото съедобного блюда, продуктов, перекуса ИЛИ ЛЮБОГО напитка (в стакане, кружке, шейкере, бутылке, банке, пакете);
   - "inputKind": "order_screenshot" — скриншот экрана телефона, фото экрана или бумажного/электронного чека с заказом еды/напитков, корзиной или историей заказов из кафе, ресторана, столовой или сервисов фастфуда и доставки («Вкусно — и точка», Rostics / KFC, Burger King, Додо Пицца, Яндекс Еда, Деливери, Самокат, ВкусВилл и др.).
2. ${DRINKS_VALID_RULE}
3. Если в кадре НЕТ ни еды, ни напитка (даже в закрытой банке/бутылке), ни списка позиций из заказа/чека (например: клавиатура, рука, мебель, пустая тарелка, потолок, скриншот обычного чата, настроек, игры, предмет быта, размытая темнота), ОБЯЗАТЕЛЬНО верни:
   - "isEdible": false, "inputKind": "dish_photo"
   - "rejectionReason": короткое понятное объяснение на русском (до 90 символов, например: "На фото клавиатура, а не блюдо или напиток" или "В кадре пустая тарелка").
   - числовые поля поставь 0, dishName: "", merchantName: "", orderItems: [].
4. Если это "dish_photo" (фото блюда на тарелке / в руке / стакана, кружки, бутылки или банки напитка):
   - верни "isEdible": true, "inputKind": "dish_photo", "rejectionReason": "", "merchantName": "", "orderItems": [];
   - оцени реалистичный вес/объём всей видимой порции в граммах/мл и суммарные КБЖУ с учётом масла, соусов, сыра и панировки (для 0-калорийных напитков ставь 0);
   - если на фото есть напиток (отдельно или рядом с едой) — ОБЯЗАТЕЛЬНО оцени его и заполни:
     * "drinkVolumeMl": объём напитка в мл (целое число, 0 если напитка нет),
     * "drinkName": короткое название напитка на русском (пустая строка если напитка нет),
     * "drinkCategory": строго одно из:
       - "water" (чистая/минеральная вода — 100% в воду),
       - "hydrating_100" (молоко, кефир, питьевой йогурт, протеин, гейнер, травяной чай, изотоник — 100% в воду),
       - "moderate_80" (кофе, чёрный/зелёный чай, сок, морс, компот, лимонад, газировка обычная и Zero, энергетик, смузи, молочный коктейль, какао, квас — 80% в воду),
       - "alcohol_0" (алкоголь — 0% в воду),
       - "none" (напитка нет),
     * "hydrationMl": целое число вклада в воду (100% / 80% / 0% от drinkVolumeMl);
   - если пользователь приложил текстовое уточнение состава — ОБЯЗАТЕЛЬНО учти его.
5. Если это "order_screenshot" (скриншот заказа, корзины или чека):
   - верни "isEdible": true, "inputKind": "order_screenshot", "rejectionReason": "";
   - в "merchantName" укажи название сети/заведения на русском (например: "Вкусно — и точка", "Rostics", "Burger King", "Додо Пицца", "Яндекс Еда", пустая строка если не видно);
   - в "orderItems" извлеки КАЖДУЮ съедобную позицию (блюдо, бургер, гарнир, напиток, соус, десерт):
     * учти размер порции (маленькая/средняя/большая картошка, 0.3/0.4/0.5 л напитка, 6/9/20 наггетсов, двойной/обычный бургер, соус ~25 г) и напиши его в "name" и "portionLabel";
     * в "qty" укажи целое количество штук/порций в заказе (1, 2, 3...);
     * ВСЕ значения "grams", "kcal", "protein", "fat", "carbs" внутри позиции указывай СТРОГО на 1 штуку/порцию (а не умноженные на qty);
     * для напитков указывай "unit": "ml" и объём в мл (например 400 для 0.4 л), для еды "unit": "g";
     * опирайся на точные официальные таблицы КБЖУ и граммовки указанной сети;
     * СТРОГО ИГНОРИРУЙ несъедобные строки заказа: пакет, салфетки, приборы, доставка, сервисный сбор, скидка, промокод, чаевые, итоговая сумма, способ оплаты;
   - в "dishName" напиши короткое общее название (например: "Заказ · Вкусно — и точка"), а корневые "grams", "kcal", "protein", "fat", "carbs" поставь равными сумме по всем позициям с учётом их qty.
6. Все числа — целые неотрицательные.

Верни СТРОГО валидный JSON без markdown-обёрток.`;

function buildRecipePrompt(ingredientsText: string, dislikedFoods: string[]): string {
  const dislikedLine =
    dislikedFoods.length > 0
      ? `СТРОГО ИСКЛЮЧИ эти нелюбимые продукты (если пользователь сам не вписал их явно): ${dislikedFoods.join(', ')}.`
      : 'Ограничений по продуктам нет.';

  return `Ты — практичный домашний повар и нутрициолог.
Пользователь написал состав блюда, напитка или продукты под рукой: "${ingredientsText.trim()}".

Правила:
1. Сначала проверь, съедобно ли то, что написал пользователь. Любые напитки (вода, чай, кофе, соки, газировки/Zero, энергетики, молоко, кефир, коктейли, смузи) — это ВАЛИДНЫЙ ввод ("isEdible": true, никогда не отклоняй их как несъедобные). Если в тексте реально несъедобные предметы, бессмыслица или мусор — верни "isEdible": false и короткую причину в "rejectionReason" (на русском, до 90 символов).
2. Если это готовое блюдо или напиток (например "макароны с курицей", "кола зеро 330 мл", "капучино 300 мл") — оцени реалистичный вес/объём порции ("grams") и КБЖУ всей порции (включая 0 ккал для воды/чая без сахара/Zero-напитков).
3. Если это набор продуктов (например "курица, рис, сметана, сыр") — собери из них одно вкусное, реалистичное домашнее блюдо (без блендера, на сковороде/кастрюле/микроволновке, время 5–30 мин).
4. ${dislikedLine}
5. Рассчитай реалистичный вес готовой порции в граммах/мл ("grams") и КБЖУ всей порции (целые числа >= 0).
6. Дай список позиций/ингредиентов (1–8 пунктов) и 1–6 чётких коротких шагов.

Верни СТРОГО валидный JSON без markdown-обёрток.`;
}

/**
 * Кодирует Canvas в JPEG гарантированно меньше maxBytes (по умолчанию < 450 КБ):
 * сначала пробует целевое качество, при превышении плавно снижает качество и/или масштаб.
 */
function encodeCanvasUnderLimit(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  maxSide = 1024,
  initialQuality = 0.8,
  maxBytes = MAX_VISION_PAYLOAD_BYTES,
): CompressedPhoto {
  const initialScale = Math.min(1, maxSide / Math.max(srcW, srcH));
  let width = Math.max(1, Math.round(srcW * initialScale));
  let height = Math.max(1, Math.round(srcH * initialScale));

  const renderCanvas = (w: number, h: number): HTMLCanvasElement => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) {
      throw new FoodAiError('bad_image', 'Не удалось подготовить снимок на устройстве.');
    }
    ctx.drawImage(source, 0, 0, w, h);
    return c;
  };

  let canvas = renderCanvas(width, height);
  const qualitySteps = [initialQuality, Math.min(initialQuality, 0.72), 0.64, 0.56];
  let bestUrl = '';
  let bestBase64 = '';
  let bestBytes = Number.POSITIVE_INFINITY;

  for (let pass = 0; pass < 3; pass += 1) {
    for (const q of qualitySteps) {
      const url = canvas.toDataURL('image/jpeg', q);
      const commaIdx = url.indexOf(',');
      const base64 = commaIdx >= 0 ? url.slice(commaIdx + 1) : '';
      if (!base64 || base64.length < 120) continue;
      const bytes = Math.round((base64.length * 3) / 4);
      if (bytes < bestBytes) {
        bestUrl = url;
        bestBase64 = base64;
        bestBytes = bytes;
      }
      if (bytes <= maxBytes) {
        return {
          base64,
          mimeType: 'image/jpeg',
          previewDataUrl: url,
          width,
          height,
          sizeKb: Math.max(1, Math.round(bytes / 1024)),
        };
      }
    }
    // Если даже при качестве 0.56 файл > 450 КБ — аккуратно уменьшаем стороны на 18%
    width = Math.max(320, Math.round(width * 0.82));
    height = Math.max(320, Math.round(height * 0.82));
    canvas = renderCanvas(width, height);
  }

  if (!bestBase64 || bestBase64.length < 120) {
    throw new FoodAiError(
      'bad_image',
      'Снимок получился пустым — попробуй сфотографировать ещё раз.',
    );
  }

  return {
    base64: bestBase64,
    mimeType: 'image/jpeg',
    previewDataUrl: bestUrl,
    width,
    height,
    sizeKb: Math.max(1, Math.round(bestBytes / 1024)),
  };
}

/**
 * Захватывает текущий кадр напрямую с живого <video> видоискателя камеры
 * и сжимает в компактный JPEG (<= 1024px, quality 0.80, строго < 450 КБ) через Canvas.
 */
export function captureVideoFrameForVision(
  video: HTMLVideoElement,
  maxSide = 1024,
  quality = 0.8,
): CompressedPhoto {
  if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
    throw new FoodAiError(
      'bad_image',
      'Камера ещё фокусируется — подожди секунду и нажми кнопку съёмки снова.',
      { retryable: true },
    );
  }

  return encodeCanvasUnderLimit(video, video.videoWidth, video.videoHeight, maxSide, quality);
}

/**
 * Сжимает выбранное фото (из галереи или системной камеры) до оптимального размера (<= 1024px, 0.80 JPEG, < 450 КБ):
 * — учитывает EXIF-ориентацию телефона через createImageBitmap(..., { imageOrientation: 'from-image' });
 * — безопасно обрабатывает тяжёлые 12–48 МП снимки с Android с фоллбэком на HTMLImageElement;
 * — валидирует MIME и непустой payload до отправки в сеть.
 */
export async function compressImageForVision(
  file: File,
  maxSide = 1024,
  quality = 0.8,
): Promise<CompressedPhoto> {
  if (!file || file.size <= 0) {
    throw new FoodAiError('bad_image', 'Выбран пустой файл — попробуй другое фото.', {
      retryable: false,
    });
  }
  if (file.size > 35 * 1024 * 1024) {
    throw new FoodAiError('bad_image', 'Файл слишком большой (> 35 МБ). Выбери обычное фото.', {
      retryable: false,
    });
  }
  if (file.type && !file.type.startsWith('image/')) {
    throw new FoodAiError('bad_image', 'Нужно изображение (JPEG, PNG или WebP).', {
      retryable: false,
    });
  }

  let bitmap: ImageBitmap | null = null;
  let objectUrl: string | null = null;

  try {
    let source: CanvasImageSource | null = null;
    let srcW = 0;
    let srcH = 0;

    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        source = bitmap;
        srcW = bitmap.width;
        srcH = bitmap.height;
      } catch {
        bitmap = null;
      }
    }

    if (!bitmap) {
      objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () =>
          reject(
            new FoodAiError(
              'bad_image',
              'Формат фото не поддерживается браузером. Попробуй JPEG/PNG или сними камерой.',
              { retryable: false },
            ),
          );
        el.src = objectUrl as string;
      });
      source = img;
      srcW = img.naturalWidth || img.width;
      srcH = img.naturalHeight || img.height;
    }

    if (!source || srcW < 8 || srcH < 8) {
      throw new FoodAiError('bad_image', 'Изображение слишком маленькое или повреждено.', {
        retryable: false,
      });
    }

    return encodeCanvasUnderLimit(source, srcW, srcH, maxSide, quality);
  } finally {
    bitmap?.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

function parseJsonLoose(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : trimmed).trim();

  const tryParse = (str: string): Record<string, unknown> | null => {
    try {
      const parsed = JSON.parse(str);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(candidate);
  if (direct) return direct;

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const sliced = candidate.slice(firstBrace, lastBrace + 1);
    const fromSlice = tryParse(sliced);
    if (fromSlice) return fromSlice;
    // Убираем случайные висячие запятые перед } или ]
    const noTrailingComma = sliced.replace(/,\s*([}\]])/g, '$1');
    const repaired = tryParse(noTrailingComma);
    if (repaired) return repaired;
  }

  throw new FoodAiError(
    'parse',
    'Получен неполный ответ от ИИ. Нажми «Повторить» — фото уже сохранено.',
    { retryable: true },
  );
}

function extractGeminiText(data: {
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

function clampInt(v: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof v === 'number' ? v : Number.parseFloat(String(v ?? ''));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

const NON_FOOD_ORDER_LINE_RE =
  /^(пакет|салфетк|прибор|доставк|сервисн.*сбор|сбор\b|скидк|промокод|чаев|итого|к оплате|оплат|сдача|комисс)/i;

function sanitizeOrderItems(rawItems: unknown): RecognizedOrderItem[] {
  if (!Array.isArray(rawItems)) return [];
  const out: RecognizedOrderItem[] = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const item = rawItems[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 88) : '';
    if (!name || name.length < 2 || NON_FOOD_ORDER_LINE_RE.test(name)) continue;

    const unit: 'g' | 'ml' =
      String(rec.unit ?? '')
        .toLowerCase()
        .trim() === 'ml'
        ? 'ml'
        : 'g';
    const qty = clampInt(rec.qty, 1, 1, 20);
    const grams = clampInt(rec.grams, unit === 'ml' ? 300 : 150, 5, 2500);
    const protein = clampInt(rec.protein, 0, 0, 200);
    const fat = clampInt(rec.fat, 0, 0, 200);
    const carbs = clampInt(rec.carbs, 0, 0, 350);
    const fallbackKcal = Math.round(protein * 4 + fat * 9 + carbs * 4);
    const kcal = clampInt(rec.kcal, fallbackKcal, 0, 3500);

    const portionLabel =
      typeof rec.portionLabel === 'string' && rec.portionLabel.trim()
        ? rec.portionLabel.trim().slice(0, 40)
        : undefined;

    const itemHydration = computeLiquidEntryHydration({
      name,
      unit,
      amount: grams,
      kcal,
      explicitCategory: isValidDrinkCategory(rec.drinkCategory) ? rec.drinkCategory : undefined,
    });

    out.push({
      id: `ord-${i}-${Date.now().toString(36)}`,
      name,
      portionLabel,
      qty,
      grams,
      unit,
      kcal,
      protein,
      fat,
      carbs,
      drinkCategory:
        itemHydration.drinkCategory !== 'none' ? itemHydration.drinkCategory : undefined,
      hydrationMl: itemHydration.hydrationMl > 0 ? itemHydration.hydrationMl : undefined,
    });
    if (out.length >= 20) break;
  }

  return out;
}

function sanitizePhotoResult(raw: Record<string, unknown>): FoodPhotoAnalysisResult {
  const isEdible = raw.isEdible !== false;
  const rejectionReason =
    typeof raw.rejectionReason === 'string' && raw.rejectionReason.trim()
      ? raw.rejectionReason.trim().slice(0, 140)
      : undefined;

  if (!isEdible) {
    return {
      isEdible: false,
      rejectionReason:
        rejectionReason ?? 'В кадре не обнаружено съедобной еды, напитка или списка заказа.',
      inputKind: 'dish_photo',
      dishName: '',
      components: [],
      grams: 0,
      kcal: 0,
      protein: 0,
      fat: 0,
      carbs: 0,
      confidence: 'low',
    };
  }

  const orderItems = sanitizeOrderItems(raw.orderItems);
  const rawKind = String(raw.inputKind ?? '').toLowerCase();
  const inputKind: 'dish_photo' | 'order_screenshot' =
    (rawKind === 'order_screenshot' || orderItems.length >= 2) && orderItems.length > 0
      ? 'order_screenshot'
      : 'dish_photo';

  const merchantName =
    typeof raw.merchantName === 'string' && raw.merchantName.trim()
      ? raw.merchantName.trim().slice(0, 56)
      : undefined;

  const dishName =
    typeof raw.dishName === 'string' && raw.dishName.trim()
      ? raw.dishName.trim().slice(0, 80)
      : inputKind === 'order_screenshot'
        ? merchantName
          ? `Заказ · ${merchantName}`
          : 'Заказ из приложения'
        : 'Блюдо по фото';

  const components = Array.isArray(raw.components)
    ? raw.components
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .map((c) => c.trim().slice(0, 64))
        .slice(0, 8)
    : [];

  const confidenceRaw = String(raw.confidence ?? '').toLowerCase();
  const confidence: 'high' | 'medium' | 'low' =
    confidenceRaw === 'high' || confidenceRaw === 'low' ? confidenceRaw : 'medium';

  if (inputKind === 'order_screenshot' && orderItems.length > 0) {
    const sumGrams = orderItems.reduce((s, it) => s + it.grams * it.qty, 0);
    const sumKcal = orderItems.reduce((s, it) => s + it.kcal * it.qty, 0);
    const sumP = orderItems.reduce((s, it) => s + it.protein * it.qty, 0);
    const sumF = orderItems.reduce((s, it) => s + it.fat * it.qty, 0);
    const sumC = orderItems.reduce((s, it) => s + it.carbs * it.qty, 0);

    return {
      isEdible: true,
      inputKind: 'order_screenshot',
      merchantName,
      dishName,
      components: orderItems.map((it) => (it.qty > 1 ? `${it.name} ×${it.qty}` : it.name)),
      grams: Math.max(10, sumGrams),
      kcal: sumKcal,
      protein: sumP,
      fat: sumF,
      carbs: sumC,
      confidence,
      note:
        typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim().slice(0, 120) : undefined,
      orderItems,
    };
  }

  const grams = clampInt(raw.grams, 250, 10, 2500);
  const protein = clampInt(raw.protein, 0, 0, 250);
  const fat = clampInt(raw.fat, 0, 0, 250);
  const carbs = clampInt(raw.carbs, 0, 0, 500);
  const fallbackKcal = Math.round(protein * 4 + fat * 9 + carbs * 4);
  const kcal = clampInt(raw.kcal, fallbackKcal, 0, 4500);

  const rawDrinkVol = clampInt(raw.drinkVolumeMl, 0, 0, 3000);
  const rawDrinkName =
    typeof raw.drinkName === 'string' && raw.drinkName.trim()
      ? raw.drinkName.trim().slice(0, 64)
      : undefined;
  const hydration = resolveHydrationInfo({
    dishName,
    drinkVolumeMl: rawDrinkVol,
    drinkName: rawDrinkName,
    drinkCategory: raw.drinkCategory,
    kcal,
  });

  return {
    isEdible: true,
    inputKind: 'dish_photo',
    merchantName,
    dishName,
    components,
    grams,
    kcal,
    protein,
    fat,
    carbs,
    confidence,
    note:
      typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim().slice(0, 120) : undefined,
    drinkVolumeMl: hydration.drinkVolumeMl > 0 ? hydration.drinkVolumeMl : undefined,
    drinkName: hydration.drinkName,
    drinkCategory: hydration.drinkCategory !== 'none' ? hydration.drinkCategory : undefined,
    hydrationMl: hydration.hydrationMl > 0 ? hydration.hydrationMl : undefined,
    isPureWater: hydration.isPureWater || undefined,
  };
}

function sanitizeGeneratedDish(raw: Record<string, unknown>): GeneratedDishResult {
  const isEdible = raw.isEdible !== false;
  const rejectionReason =
    typeof raw.rejectionReason === 'string' && raw.rejectionReason.trim()
      ? raw.rejectionReason.trim().slice(0, 140)
      : undefined;

  if (!isEdible) {
    return {
      isEdible: false,
      rejectionReason:
        rejectionReason ??
        'Укажи съедобные продукты или состав блюда (например: курица, рис, сыр).',
      dishName: '',
      prepMinutes: 0,
      grams: 0,
      kcal: 0,
      protein: 0,
      fat: 0,
      carbs: 0,
      ingredients: [],
      steps: [],
    };
  }

  const dishName =
    typeof raw.dishName === 'string' && raw.dishName.trim()
      ? raw.dishName.trim().slice(0, 80)
      : 'Домашнее блюдо';

  const prepMinutes = clampInt(raw.prepMinutes, 15, 2, 90);
  const grams = clampInt(raw.grams, 320, 30, 2500);
  const protein = clampInt(raw.protein, 28, 0, 250);
  const fat = clampInt(raw.fat, 14, 0, 250);
  const carbs = clampInt(raw.carbs, 45, 0, 500);
  const fallbackKcal = Math.round(protein * 4 + fat * 9 + carbs * 4);
  const kcal = clampInt(raw.kcal, fallbackKcal, 0, 4500);

  const ingredients = Array.isArray(raw.ingredients)
    ? raw.ingredients
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 90))
        .slice(0, 12)
    : [];

  const steps = Array.isArray(raw.steps)
    ? raw.steps
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 180))
        .slice(0, 8)
    : [];

  return {
    isEdible: true,
    dishName,
    prepMinutes,
    grams,
    kcal,
    protein,
    fat,
    carbs,
    ingredients,
    steps,
    tip: typeof raw.tip === 'string' && raw.tip.trim() ? raw.tip.trim().slice(0, 140) : undefined,
  };
}

interface GeminiCallOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  model?: string;
  allowFallbackModel?: boolean;
  /** Отключает автоподстановку thinkingConfig (используется на финальном fallback после HTTP 400) */
  skipDefaultThinking?: boolean;
}

export function classifyHttpError(
  status: number,
  apiMessage?: string,
  apiStatus?: string,
): FoodAiError {
  if (status === 429) {
    return new FoodAiError(
      'quota',
      'Превышен лимит запросов ИИ. Подожди 15–20 секунд и нажми «Повторить».',
      { httpStatus: 429, retryable: true },
    );
  }
  if (status === 401 || status === 403) {
    return new FoodAiError(
      'auth',
      'Сервис распознавания отклонил ключ доступа. Попробуй позже или проверь обновления.',
      { httpStatus: status, retryable: false },
    );
  }
  if (status >= 500) {
    return new FoodAiError(
      'server',
      'Сервер распознавания временно перегружен. Нажми «Повторить» — фото уже готово.',
      { httpStatus: status, retryable: true },
    );
  }
  if (status === 400) {
    const combined = `${apiStatus ?? ''} ${apiMessage ?? ''}`;
    const low = combined.toLowerCase();
    // Строгий гео-матчинг: только явный ответ Google о неподдерживаемой локации.
    // Обычный FAILED_PRECONDITION (например квота/схема/модель) НЕ считаем ошибкой региона!
    if (EXPLICIT_REGION_BLOCK_RE.test(combined)) {
      return new FoodAiError(
        'region',
        'Запрос прошёл через неподдерживаемый регион — проверь VPN/прокси и нажми «Повторить» (фото сохранено).',
        { httpStatus: 400, retryable: true },
      );
    }
    if (low.includes('api key') || low.includes('key not valid') || low.includes('permission')) {
      return new FoodAiError(
        'auth',
        'Сервис распознавания отклонил ключ доступа. Попробуй позже или проверь обновления.',
        { httpStatus: 400, retryable: false },
      );
    }
    if (
      low.includes('image') ||
      low.includes('mime') ||
      low.includes('base64') ||
      low.includes('decode') ||
      low.includes('corrupt')
    ) {
      return new FoodAiError(
        'bad_image',
        'Не удалось обработать снимок. Попробуй переснять или выбрать другое фото.',
        { httpStatus: 400, retryable: false },
      );
    }
    return new FoodAiError(
      'schema',
      'Не удалось разобрать ответ сервиса ИИ. Нажми «Повторить» — данные сохранены.',
      { httpStatus: 400, retryable: true },
    );
  }
  return new FoodAiError(
    'server',
    `Сервис распознавания ответил ошибкой (${status}). Нажми «Повторить».`,
    { httpStatus: status, retryable: true },
  );
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new FoodAiError('aborted', 'Запрос отменён.', { retryable: false }));
      return;
    }
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      reject(new FoodAiError('aborted', 'Запрос отменён.', { retryable: false }));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function callSingleGeminiRequest(
  model: string,
  body: Record<string, unknown>,
  timeoutMs: number,
  externalSignal?: AbortSignal,
  skipDefaultThinking = false,
  proxyBaseUrl?: string,
): Promise<Record<string, unknown>> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new FoodAiError(
      'offline',
      'Нет подключения к интернету. Проверь сеть и нажми «Повторить».',
    );
  }

  const apiKey = getSystemGeminiKey();
  if (!apiKey && !proxyBaseUrl) {
    throw new FoodAiError('no_key', 'Сервис ИИ временно недоступен в этой сборке приложения.', {
      retryable: false,
    });
  }

  if (externalSignal?.aborted) {
    throw new FoodAiError('aborted', 'Запрос отменён.', { retryable: false });
  }

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
  const timeout = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  // Гарантируем минимальный thinkingLevel для скорости 1–2с на Gemini 3.x (кроме финального fallback)
  const rawGenCfg =
    body.generationConfig && typeof body.generationConfig === 'object'
      ? (body.generationConfig as Record<string, unknown>)
      : {};
  const optimizedBody: Record<string, unknown> = {
    ...body,
    generationConfig: skipDefaultThinking
      ? rawGenCfg
      : {
          thinkingConfig: { thinkingLevel: 'minimal' },
          ...rawGenCfg,
        },
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers['x-goog-api-key'] = apiKey;
  }

  try {
    const resp = await fetch(buildGeminiEndpoint(model, proxyBaseUrl), {
      method: 'POST',
      headers,
      body: JSON.stringify(optimizedBody),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errJson = (await resp.json().catch(() => null)) as {
        error?: { message?: string; status?: string };
      } | null;
      console.warn(
        '[Forma AI] HTTP error:',
        model,
        resp.status,
        errJson?.error?.status ?? '',
        errJson?.error?.message ?? '',
      );
      throw classifyHttpError(resp.status, errJson?.error?.message, errJson?.error?.status);
    }

    const data = (await resp.json()) as {
      candidates?: {
        finishReason?: string;
        content?: { parts?: { text?: string; thought?: boolean }[] };
      }[];
      promptFeedback?: { blockReason?: string };
    };

    const finishReason = data.candidates?.[0]?.finishReason;
    if (
      data.promptFeedback?.blockReason ||
      finishReason === 'SAFETY' ||
      finishReason === 'PROHIBITED_CONTENT' ||
      finishReason === 'RECITATION'
    ) {
      console.warn(
        '[Forma AI] Content blocked:',
        model,
        data.promptFeedback?.blockReason ?? finishReason,
      );
      throw new FoodAiError(
        'blocked',
        'Не удалось разобрать кадр — сними блюдо, напиток или этикетку ближе при хорошем свете.',
        { retryable: true },
      );
    }

    const rawText = extractGeminiText(data);
    if (!rawText) {
      throw new FoodAiError(
        'blocked',
        'ИИ не смог распознать снимок. Попробуй снять ближе и при лучшем свете.',
        { retryable: true },
      );
    }
    return parseJsonLoose(rawText);
  } catch (err) {
    if (err instanceof FoodAiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (externalSignal?.aborted && !timedOut) {
        throw new FoodAiError('aborted', 'Запрос отменён.', { retryable: false });
      }
      throw new FoodAiError(
        'timeout',
        'Ответ занял слишком много времени. Нажми «Повторить» — фото уже сохранено.',
        { retryable: true },
      );
    }
    throw new FoodAiError(
      'network',
      'Не удалось связаться с сервером. Проверь интернет и нажми «Повторить».',
      { retryable: true },
    );
  } finally {
    globalThis.clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

const TRANSIENT_RETRY_CODES = new Set<FoodAiErrorCode>([
  'region',
  'quota',
  'server',
  'timeout',
  'network',
  'parse',
  'blocked',
]);

const RETRY_BACKOFF_MS = [0, 350, 850] as const;

async function callSystemGemini(
  body: Record<string, unknown>,
  timeoutOrOpts: number | GeminiCallOptions = 22000,
): Promise<Record<string, unknown>> {
  const opts: GeminiCallOptions =
    typeof timeoutOrOpts === 'number' ? { timeoutMs: timeoutOrOpts } : timeoutOrOpts;
  const timeoutMs = opts.timeoutMs ?? 22000;
  const primaryModel = opts.model ?? SYSTEM_GEMINI_MODEL;
  const allowFallback = opts.allowFallbackModel !== false;
  const skipDefaultThinking = Boolean(opts.skipDefaultThinking);
  const configuredProxies = getConfiguredProxyBaseUrls();

  // Строим до 3 попыток с чередованием моделей и прокси (без молчаливого прямого фоллбэка, если прокси настроен!)
  const attemptModels =
    allowFallback && primaryModel !== FALLBACK_GEMINI_MODEL
      ? [primaryModel, FALLBACK_GEMINI_MODEL, primaryModel]
      : [primaryModel, primaryModel, primaryModel];

  let lastError: unknown;

  for (let attempt = 0; attempt < attemptModels.length; attempt += 1) {
    if (attempt > 0) {
      await waitWithAbort(RETRY_BACKOFF_MS[attempt] ?? 600, opts.signal);
    }
    const model = attemptModels[attempt];
    const proxyBaseUrl =
      configuredProxies.length > 0
        ? configuredProxies[attempt % configuredProxies.length]
        : undefined;
    const attemptTimeout = attempt === 0 ? timeoutMs : Math.min(timeoutMs, 18000);

    try {
      return await callSingleGeminiRequest(
        model,
        body,
        attemptTimeout,
        opts.signal,
        skipDefaultThinking,
        proxyBaseUrl,
      );
    } catch (err) {
      lastError = err;
      const isLast = attempt === attemptModels.length - 1;
      if (isLast || opts.signal?.aborted) {
        throw err;
      }
      if (!(err instanceof FoodAiError) || !TRANSIENT_RETRY_CODES.has(err.code)) {
        throw err;
      }
      console.warn(
        `[Forma AI] Retrying attempt ${attempt + 2}/${attemptModels.length} after ${err.code}`,
      );
    }
  }

  throw lastError;
}

/**
 * Тихое уточнение КБЖУ позиций брендового заказа по официальным таблицам сети через Google Search Grounding.
 * При квоте/таймауте (> 7с) без ошибки возвращает исходные уже точные позиции первого прохода.
 */
async function refineBrandedOrderWithSearch(
  merchantName: string,
  items: RecognizedOrderItem[],
): Promise<RecognizedOrderItem[]> {
  if (!merchantName.trim() || items.length === 0) return items;
  const listText = items
    .map((it, idx) => `${idx}: ${it.name}${it.portionLabel ? ` (${it.portionLabel})` : ''}`)
    .join('\n');

  const prompt = `Проверь точные официальные КБЖУ и массу (на 1 единицу/порцию) для сети «${merchantName}» по позициям:
${listText}

Верни СТРОГО валидный JSON без markdown вида:
{"items":[{"index":0,"grams":226,"kcal":545,"protein":31,"fat":29,"carbs":40}]}`;

  try {
    const refined = await callSystemGemini(
      {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.1 },
      },
      7500,
    );
    const arr = Array.isArray(refined.items) ? refined.items : [];
    if (arr.length === 0) return items;

    const updated = items.map((it) => ({ ...it }));
    for (const row of arr) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      const idx = clampInt(r.index, -1, 0, updated.length - 1);
      if (idx < 0 || idx >= updated.length) continue;
      const cur = updated[idx];
      const grams = clampInt(r.grams, cur.grams, 5, 2500);
      const protein = clampInt(r.protein, cur.protein, 0, 200);
      const fat = clampInt(r.fat, cur.fat, 0, 200);
      const carbs = clampInt(r.carbs, cur.carbs, 0, 350);
      const kcal = clampInt(r.kcal, cur.kcal, 0, 3500);
      if (kcal > 0 || cur.kcal === 0) {
        updated[idx] = { ...cur, grams, kcal, protein, fat, carbs };
      }
    }
    return updated;
  } catch {
    return items;
  }
}

/**
 * Распознаёт еду по сжатому фото ИЛИ скриншоту заказа/чека из фастфуда и доставки.
 * Гарантированно возвращает флаг isEdible и причину отказа для несъедобных объектов.
 */
export async function analyzeFoodPhoto(
  photo: CompressedPhoto,
  compositionHint?: string,
): Promise<FoodPhotoAnalysisResult> {
  const hint = compositionHint?.trim();
  const promptText = hint
    ? `${PHOTO_SYSTEM_PROMPT}\n\nУточнение состава от пользователя: «${hint.slice(0, 320)}». Учти эти ингредиенты, способ готовки, соусы/масла и указанные граммы при расчёте.`
    : PHOTO_SYSTEM_PROMPT;

  const raw = await callGeminiWithSchemaFallback(
    [
      {
        role: 'user',
        parts: [
          { text: promptText },
          {
            inline_data: {
              mime_type: photo.mimeType,
              data: photo.base64,
            },
          },
        ],
      },
    ],
    {
      type: 'OBJECT',
      properties: {
        isEdible: { type: 'BOOLEAN' },
        rejectionReason: { type: 'STRING' },
        inputKind: { type: 'STRING', enum: ['dish_photo', 'order_screenshot'] },
        merchantName: { type: 'STRING' },
        dishName: { type: 'STRING' },
        components: { type: 'ARRAY', items: { type: 'STRING' } },
        grams: { type: 'INTEGER' },
        kcal: { type: 'INTEGER' },
        protein: { type: 'INTEGER' },
        fat: { type: 'INTEGER' },
        carbs: { type: 'INTEGER' },
        confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
        note: { type: 'STRING' },
        drinkVolumeMl: { type: 'INTEGER' },
        drinkName: { type: 'STRING' },
        drinkCategory: {
          type: 'STRING',
          enum: ['water', 'hydrating_100', 'moderate_80', 'alcohol_0', 'none'],
        },
        hydrationMl: { type: 'INTEGER' },
        orderItems: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              portionLabel: { type: 'STRING' },
              qty: { type: 'INTEGER' },
              grams: { type: 'INTEGER' },
              unit: { type: 'STRING', enum: ['g', 'ml'] },
              kcal: { type: 'INTEGER' },
              protein: { type: 'INTEGER' },
              fat: { type: 'INTEGER' },
              carbs: { type: 'INTEGER' },
            },
            required: ['name', 'qty', 'grams', 'unit', 'kcal', 'protein', 'fat', 'carbs'],
          },
        },
      },
      required: [
        'isEdible',
        'rejectionReason',
        'inputKind',
        'dishName',
        'components',
        'grams',
        'kcal',
        'protein',
        'fat',
        'carbs',
        'confidence',
      ],
    },
    {
      temperature: 0.15,
      timeoutMs: 22000,
      maxOutputTokens: 1400,
      mediaResolution: 'MEDIA_RESOLUTION_MEDIUM',
    },
  );

  const parsed = sanitizePhotoResult(raw);

  // Для редких/незнакомых брендовых заказов (confidence !== 'high') тихо сверяем таблицы через поиск
  if (
    parsed.isEdible &&
    parsed.inputKind === 'order_screenshot' &&
    parsed.confidence !== 'high' &&
    parsed.merchantName &&
    parsed.orderItems &&
    parsed.orderItems.length > 0
  ) {
    const refinedItems = await refineBrandedOrderWithSearch(parsed.merchantName, parsed.orderItems);
    const sumGrams = refinedItems.reduce((s, it) => s + it.grams * it.qty, 0);
    const sumKcal = refinedItems.reduce((s, it) => s + it.kcal * it.qty, 0);
    const sumP = refinedItems.reduce((s, it) => s + it.protein * it.qty, 0);
    const sumF = refinedItems.reduce((s, it) => s + it.fat * it.qty, 0);
    const sumC = refinedItems.reduce((s, it) => s + it.carbs * it.qty, 0);
    return {
      ...parsed,
      orderItems: refinedItems,
      grams: Math.max(10, sumGrams),
      kcal: sumKcal,
      protein: sumP,
      fat: sumF,
      carbs: sumC,
    };
  }

  return parsed;
}

/**
 * По текстовому составу / списку продуктов собирает простой домашний рецепт
 * (без блендера, с учётом нелюбимых продуктов) и точные КБЖУ порции.
 */
export async function generateDishFromIngredients(
  ingredientsText: string,
  dislikedFoods: string[],
): Promise<GeneratedDishResult> {
  const clean = ingredientsText.trim();
  if (!clean) {
    throw new Error('Напиши продукты или состав блюда.');
  }

  const raw = await callGeminiWithSchemaFallback(
    [
      {
        role: 'user',
        parts: [{ text: buildRecipePrompt(clean, dislikedFoods) }],
      },
    ],
    {
      type: 'OBJECT',
      properties: {
        isEdible: { type: 'BOOLEAN' },
        rejectionReason: { type: 'STRING' },
        dishName: { type: 'STRING' },
        prepMinutes: { type: 'INTEGER' },
        grams: { type: 'INTEGER' },
        kcal: { type: 'INTEGER' },
        protein: { type: 'INTEGER' },
        fat: { type: 'INTEGER' },
        carbs: { type: 'INTEGER' },
        ingredients: { type: 'ARRAY', items: { type: 'STRING' } },
        steps: { type: 'ARRAY', items: { type: 'STRING' } },
        tip: { type: 'STRING' },
      },
      required: [
        'isEdible',
        'rejectionReason',
        'dishName',
        'prepMinutes',
        'grams',
        'kcal',
        'protein',
        'fat',
        'carbs',
        'ingredients',
        'steps',
      ],
    },
    { temperature: 0.35, timeoutMs: 22000, maxOutputTokens: 1200 },
  );

  return sanitizeGeneratedDish(raw);
}

const LABEL_OCR_PROMPT = `Ты — точный сканер упаковок, этикеток и нутрициолог.
Пользователь снял упаковку продукта или ЛЮБОГО напитка (банку энергетика, бутылку воды/газировки/Zero, пакет молока/сока/кефира, стакан или пачку). Напитки с 0 ккал полностью валидны ("isLabel": true, kcalPer100=0). Равноправно поддерживаются ДВА сценария:

СЦЕНАРИЙ А ("recognitionSource": "table") — видна таблица КБЖУ и/или состав:
- максимально точно считай КБЖУ на 100 г / 100 мл (если дано только на порцию — пересчитай на 100), массу нетто/объём ("packageAmount"), порцию ("servingAmount") и текст состава ("ingredientsText").

СЦЕНАРИЙ Б ("recognitionSource": "front_pack") — видна лицевая сторона упаковки, бренд, логотип, линейка, вкус или банка/бутылка БЕЗ таблицы КБЖУ:
- НЕ возвращай "isLabel": false и НЕ проси переснять обратную сторону!
- Узнай конкретный продукт по бренду, логотипу, вкусу и дизайну упаковки (включая российские и международные бренды напитков, энергетиков, газировок Zero, йогуртов, творожков, батончиков, снеков, молочки).
- Верни точные известные значения КБЖУ на 100 г / 100 мл (для воды, чая без сахара, Cola Zero и Zero-энергетиков ставь 0).
- Если масса нетто или объём видны на лицевой стороне (например 450 мл, 180 г, 60 г) — запиши в "packageAmount" и поставь "packageAmountEstimated": false.
- Если масса/объём не видны или обрезаны — подставь стандартный вес/объём заводской упаковки этого продукта в "packageAmount" и поставь "packageAmountEstimated": true.
- "ingredientsText" оставь пустой строкой "", если состав физически не виден на фото (не выдумывай дословный текст состава).

ПРАВИЛА:
1. Возвращай "isLabel": false ТОЛЬКО если фото нечитаемое (сильно размыто/темно) или в кадре вообще нет упаковки пищевого продукта/напитка (рука, стол, клавиатура, домашняя тарелка без упаковки). В "rejectionReason" напиши короткую причину (до 100 символов).
2. При "isLabel": true заполни:
   - recognitionSource: "table" или "front_pack";
   - packageAmountEstimated: boolean (true только если вес подставлен по стандарту упаковки);
   - productName: точное понятное название продукта на русском с вкусом/линейкой (до 70 символов);
   - brand: бренд (если известен/виден, иначе "");
   - unit: "ml" для всех напитков, энергетиков, газировок, соков, воды, чая, кофе, молока, кефира, питьевых йогуртов и жидкостей, иначе "g";
   - kcalPer100, proteinPer100, fatPer100, carbsPer100: числа >= 0 на 100 г/мл с точностью до десятой;
   - packageAmount: масса нетто / объём упаковки в г/мл (число, 0 если неизвестно);
   - servingAmount: размер порции в г/мл (число, 0 если не указан);
   - ingredientsText: читаемый состав с этикетки через запятую (до 600 символов) или "" для лицевой стороны;
   - compositionSummary: 1 спокойное короткое предложение о продукте без воды (до 140 символов).

Верни СТРОГО валидный JSON без markdown.`;

function clampFloat1(v: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof v === 'number' ? v : Number.parseFloat(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed * 10) / 10));
}

export function sanitizeLabelResult(raw: Record<string, unknown>): FoodLabelAnalysisResult {
  const isLabel = raw.isLabel !== false;
  const rejectionReason =
    typeof raw.rejectionReason === 'string' && raw.rejectionReason.trim()
      ? raw.rejectionReason.trim().slice(0, 140)
      : undefined;

  if (!isLabel) {
    return {
      isLabel: false,
      rejectionReason:
        rejectionReason ??
        'Не удалось распознать упаковку или этикетку — сними чётче при хорошем свете.',
      productName: '',
      unit: 'g',
      kcalPer100: 0,
      proteinPer100: 0,
      fatPer100: 0,
      carbsPer100: 0,
      ingredientsText: '',
      compositionSummary: '',
    };
  }

  const recognitionSource: 'table' | 'front_pack' =
    String(raw.recognitionSource ?? '').toLowerCase() === 'front_pack' ? 'front_pack' : 'table';
  const productName =
    typeof raw.productName === 'string' && raw.productName.trim()
      ? raw.productName.trim().slice(0, 80)
      : recognitionSource === 'front_pack'
        ? 'Продукт с упаковки'
        : 'Продукт с этикетки';
  const brand =
    typeof raw.brand === 'string' && raw.brand.trim() ? raw.brand.trim().slice(0, 48) : undefined;
  const detectedDrink = classifyDrinkCategory(`${brand ?? ''} ${productName}`) !== 'none';
  const unit: 'g' | 'ml' =
    detectedDrink || String(raw.unit ?? '').toLowerCase() === 'ml' ? 'ml' : 'g';

  const proteinPer100 = clampFloat1(raw.proteinPer100, 0, 0, 100);
  const fatPer100 = clampFloat1(raw.fatPer100, 0, 0, 100);
  const carbsPer100 = clampFloat1(raw.carbsPer100, 0, 0, 100);
  const fallbackKcal = Math.round(proteinPer100 * 4 + fatPer100 * 9 + carbsPer100 * 4);
  const kcalPer100 = clampInt(raw.kcalPer100, fallbackKcal, 0, 950);

  const pkgRaw = clampInt(raw.packageAmount, 0, 0, 5000);
  const srvRaw = clampInt(raw.servingAmount, 0, 0, 2000);
  const packageAmount = pkgRaw >= 10 ? pkgRaw : undefined;
  const packageAmountEstimated = Boolean(raw.packageAmountEstimated) && packageAmount !== undefined;

  const defaultSummary =
    recognitionSource === 'front_pack'
      ? 'Продукт определён по упаковке — проверь массу порции перед записью.'
      : 'Пищевая ценность считана с упаковки.';

  return {
    isLabel: true,
    recognitionSource,
    packageAmountEstimated: packageAmountEstimated || undefined,
    productName,
    brand,
    unit,
    kcalPer100,
    proteinPer100,
    fatPer100,
    carbsPer100,
    packageAmount,
    servingAmount: srvRaw >= 10 ? srvRaw : undefined,
    ingredientsText:
      typeof raw.ingredientsText === 'string' ? raw.ingredientsText.trim().slice(0, 650) : '',
    compositionSummary:
      typeof raw.compositionSummary === 'string' && raw.compositionSummary.trim()
        ? raw.compositionSummary.trim().slice(0, 200)
        : defaultSummary,
  };
}

/**
 * Распознавание этикетки (таблицы КБЖУ/состава) ИЛИ лицевой стороны упаковки / логотипа продукта.
 * Использует callGeminiWithSchemaFallback для автоматического восстановления при HTTP 400 на схеме/mediaResolution.
 */
export async function analyzeFoodLabel(
  photo: CompressedPhoto,
  signal?: AbortSignal,
): Promise<FoodLabelAnalysisResult> {
  const startedAt = performance.now();
  const raw = await callGeminiWithSchemaFallback(
    [
      {
        role: 'user',
        parts: [
          { text: LABEL_OCR_PROMPT },
          {
            inline_data: {
              mime_type: photo.mimeType,
              data: photo.base64,
            },
          },
        ],
      },
    ],
    {
      type: 'OBJECT',
      properties: {
        isLabel: { type: 'BOOLEAN' },
        rejectionReason: { type: 'STRING' },
        recognitionSource: { type: 'STRING', enum: ['table', 'front_pack'] },
        packageAmountEstimated: { type: 'BOOLEAN' },
        productName: { type: 'STRING' },
        brand: { type: 'STRING' },
        unit: { type: 'STRING', enum: ['g', 'ml'] },
        kcalPer100: { type: 'NUMBER' },
        proteinPer100: { type: 'NUMBER' },
        fatPer100: { type: 'NUMBER' },
        carbsPer100: { type: 'NUMBER' },
        packageAmount: { type: 'INTEGER' },
        servingAmount: { type: 'INTEGER' },
        ingredientsText: { type: 'STRING' },
        compositionSummary: { type: 'STRING' },
      },
      required: [
        'isLabel',
        'rejectionReason',
        'recognitionSource',
        'packageAmountEstimated',
        'productName',
        'unit',
        'kcalPer100',
        'proteinPer100',
        'fatPer100',
        'carbsPer100',
        'ingredientsText',
        'compositionSummary',
      ],
    },
    {
      temperature: 0.1,
      timeoutMs: 22000,
      maxOutputTokens: 1200,
      mediaResolution: 'MEDIA_RESOLUTION_HIGH',
      signal,
    },
  );

  return {
    ...sanitizeLabelResult(raw),
    elapsedMs: Math.round(performance.now() - startedAt),
  };
}

/* ==================== ДВУХШАГОВЫЙ ИИ-РАЗБОР БЛЮДА (v6.2.2) ==================== */

const DISH_AGGREGATION_RULES = `ЖЁСТКОЕ ПРАВИЛО ПОЗИЦИЙ ("ingredients"):
- Любое готовое или составное блюдо (пирожок с картошкой, бургер, пицца, пельмени, борщ, суп, шаурма, сырники, сэндвич, блины с начинкой, роллы, выпечка, запеканка, салат, омлет, коктейль) возвращай ЦЕЛИКОМ ОДНОЙ ПОЗИЦИЕЙ (1 строка в "ingredients") с естественным человеческим названием и суммарными весом и КБЖУ (например: «Пирожок с картошкой (1 шт)», grams: 110).
- СТРОГО ЗАПРЕЩЕНО дробить готовые изделия, тесто, выпечку, супы, салаты и фастфуд на сырые/базовые ингредиенты (мука, растительное масло, вода, картофель, лук, соль, яйца по отдельности).
- Дели "ingredients" на 2–6 строк ТОЛЬКО когда физически лежат отдельные самостоятельные блюда/элементы рядом (например: «Гречка отварная», «Куриная котлета», «Салат из огурцов и помидоров», «Сметана», «Чай чёрный»).`;

const OPTIONAL_QUESTIONS_RULES = `ПРАВИЛО УТОЧНЯЮЩИХ ВОПРОСОВ ("questions"):
- Возвращай 0–3 коротких вопроса ТОЛЬКО при реальной неоднозначности, заметно меняющей КБЖУ (скрытая начинка, жарка на масле, невидимый соус, сахар/молоко в напитке).
- Если блюдо и так очевидно (банан, яблоко, отварные яйца, вода, понятный пирожок/йогурт без скрытых добавок) — возвращай "questions": []. НЕ выдумывай обязательные добавки, которых нет на фото!
- У каждого вопроса (если нужен): id (латиницей), question (2–5 слов, до 38 символов), category ("composition" | "cooking" | "portion" | "sauce"), allowMultiple (boolean), options (2–4 коротких чипа по 1–2 слова, до 22 символов, isDefault: false).`;

const UNIFIED_PHOTO_PROMPT = `Ты — точный нутрициолог и универсальный сканер еды, напитков, этикеток, упаковок и заказов.
ОДНИМ проходом сам определи тип снимка ("inputKind") — пользователю не нужно выбирать режим:

1. "inputKind": "label_table" — в кадре крупно таблица КБЖУ и/или текст состава продукта или напитка.
   - Считай точные значения на 100 г/мл: kcalPer100, proteinPer100, fatPer100, carbsPer100 (если указано только на порцию — пересчитай на 100).
   - Заполни labelProductName (точное название со вкусом), labelBrand, labelUnit ("ml" для напитков и жидкостей, иначе "g"), packageAmount (масса нетто/объём в г/мл, 0 если не видно), servingAmount (порция в г/мл, 0 если нет), packageAmountEstimated (false если масса видна, true если стандартная), ingredientsText (читаемый состав через запятую, до 600 символов), compositionSummary (1 короткое предложение).
   - Корневые dishName, grams, kcal, protein, fat, carbs поставь для 1 порции или всей пачки (для 0-калорийных напитков 0 ккал валидно!).

2. "inputKind": "front_pack" — в кадре лицевая сторона заводской упаковки, банки, бутылки, батончика, йогурта/творожка с брендом/логотипом БЕЗ таблицы КБЖУ (отдельный упакованный продукт или напиток).
   - Узнай продукт по бренду, логотипу и вкусу; верни точные известные kcalPer100, proteinPer100, fatPer100, carbsPer100 (для воды, чая без сахара, Cola Zero и Zero-энергетиков — 0!).
   - Заполни labelProductName, labelBrand, labelUnit ("ml" для всех напитков, иначе "g"), packageAmount (если вес виден на упаковке — его и packageAmountEstimated: false; если обрезан — стандартный вес пачки/банки и packageAmountEstimated: true), servingAmount, ingredientsText: "", compositionSummary.

3. "inputKind": "order_screenshot" — скриншот заказа, корзины или чека из кафе/доставки/фастфуда.
   - Заполни merchantName и orderItems (каждая съедобная позиция отдельно; значения строго на 1 шт; игнорируй пакет, салфетки, доставку, скидки, итог).

4. "inputKind": "dish_photo" — готовое блюдо на тарелке / в руке, открытый напиток в стакане/кружке/шейкере ИЛИ смешанный кадр (например, блюдо на тарелке + рядом напиток или батончик).
   - Заполни "ingredients" (1–6 строк: name, grams, isLiquid, kcal, protein, fat, carbs).
   ${DISH_AGGREGATION_RULES}
   ${OPTIONAL_QUESTIONS_RULES}
   - Если есть напиток (отдельно или рядом с едой) — обязательно заполни drinkVolumeMl, drinkName, drinkCategory ("water" | "hydrating_100" | "moderate_80" | "alcohol_0" | "none") и hydrationMl (100% вода/молоко/кефир/питьевой йогурт/протеин/гейнер/травяной чай/изотоник; 80% кофе/чёрный и зелёный чай/сок/морс/компот/лимонад/газировка обычная и Zero/энергетик/смузи/коктейль/какао/квас; 0% алкоголь).

${DRINKS_VALID_RULE}
ПРОВЕРКА СЪЕДОБНОСТИ:
- Возвращай "isEdible": false ТОЛЬКО если в кадре вообще нет ни еды, ни напитка, ни упаковки/этикетки, ни чека (клавиатура, мебель, пустая тарелка, темнота). Укажи короткую причину в "rejectionReason" (до 90 символов).
- Все числа неотрицательные. Верни СТРОГО валидный JSON без markdown-обёрток.`;

const TWO_STEP_TEXT_PROMPT = `Ты — точный нутрициолог. Пользователь вписал название блюда, напитка или короткое описание приёма пищи.
1. ${DRINKS_VALID_RULE}
2. Проверь съедобность: если это реально несъедобный предмет, бессмыслица или случайный набор букв — верни "isEdible": false и короткую причину в "rejectionReason" (до 70 символов).
3. Если это еда или напиток — верни "isEdible": true, "dishName" (аккуратное короткое название), "confidence" ("high" | "medium" | "low"), "note" (пустая строка или сверхкороткая пометка до 60 символов).
4. Если есть напиток — заполни "drinkVolumeMl" (мл, 0 если нет), "drinkName", "drinkCategory" ("water" | "hydrating_100" | "moderate_80" | "alcohol_0" | "none") и "hydrationMl" (100% вода/молоко/кефир/питьевой йогурт/протеин/гейнер/травяной чай/изотоник; 80% кофе/чёрный и зелёный чай/сок/морс/компот/лимонад/газировка обычная и Zero/энергетик/смузи/молочный коктейль/какао/квас; 0% алкоголь).
5. Заполни "ingredients" (1–6 строк: name, grams, isLiquid, kcal, protein, fat, carbs для реалистичной порции; для напитков ставь isLiquid: true и объём в мл в grams; для 0-калорийных напитков ставь 0).
${DISH_AGGREGATION_RULES}
6. ${OPTIONAL_QUESTIONS_RULES}
Верни СТРОГО валидный JSON без markdown-обёрток.`;

function withPer100(item: DishIngredientBreakdownItem): DishIngredientBreakdownItem {
  const safeGrams = Math.max(1, item.grams);
  const ratio = 100 / safeGrams;
  return {
    ...item,
    kcalPer100g: item.kcalPer100g ?? Math.round(item.kcal * ratio),
    proteinPer100g: item.proteinPer100g ?? Math.round(item.protein * ratio * 10) / 10,
    fatPer100g: item.fatPer100g ?? Math.round(item.fat * ratio * 10) / 10,
    carbsPer100g: item.carbsPer100g ?? Math.round(item.carbs * ratio * 10) / 10,
  };
}

export function sumIngredientsBreakdown(items: DishIngredientBreakdownItem[]): {
  grams: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
} {
  let grams = 0;
  let kcal = 0;
  let protein = 0;
  let fat = 0;
  let carbs = 0;
  for (const item of items) {
    grams += Math.max(0, Math.round(item.grams));
    kcal += Math.max(0, Math.round(item.kcal));
    protein += Math.max(0, item.protein);
    fat += Math.max(0, item.fat);
    carbs += Math.max(0, item.carbs);
  }
  return {
    grams: Math.max(1, grams),
    kcal,
    protein: Math.round(protein),
    fat: Math.round(fat),
    carbs: Math.round(carbs),
  };
}

function sanitizeBreakdownItems(
  rawList: unknown,
  fallbackName: string,
  fallbackTotals?: { grams: number; kcal: number; protein: number; fat: number; carbs: number },
): DishIngredientBreakdownItem[] {
  const out: DishIngredientBreakdownItem[] = [];
  if (Array.isArray(rawList)) {
    for (let i = 0; i < rawList.length; i += 1) {
      const row = rawList[i];
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      const name = typeof r.name === 'string' ? r.name.trim().slice(0, 72) : '';
      if (!name) continue;
      const grams = clampInt(r.grams, 100, 1, 2500);
      const protein = clampFloat1(r.protein, 0, 0, 250);
      const fat = clampFloat1(r.fat, 0, 0, 250);
      const carbs = clampFloat1(r.carbs, 0, 0, 400);
      const fallbackKcal = Math.round(protein * 4 + fat * 9 + carbs * 4);
      const kcal = clampInt(r.kcal, fallbackKcal, 0, 4500);
      const isLiquid = Boolean(r.isLiquid) || classifyDrinkCategory(name) !== 'none';
      out.push(
        withPer100({
          id:
            typeof r.id === 'string' && r.id.trim()
              ? r.id.trim()
              : `ing-${i + 1}-${Date.now().toString(36)}`,
          name,
          grams,
          isLiquid,
          kcal,
          protein,
          fat,
          carbs,
        }),
      );
      if (out.length >= 16) break;
    }
  }

  if (out.length > 0) return out;

  const looksLikeDrink = classifyDrinkCategory(fallbackName) !== 'none';
  const ft = fallbackTotals ?? {
    grams: 250,
    kcal: looksLikeDrink ? 0 : 360,
    protein: looksLikeDrink ? 0 : 18,
    fat: looksLikeDrink ? 0 : 14,
    carbs: looksLikeDrink ? 0 : 40,
  };
  return [
    withPer100({
      id: `ing-base-${Date.now().toString(36)}`,
      name: fallbackName || 'Основное блюдо',
      grams: Math.max(10, ft.grams),
      isLiquid: looksLikeDrink,
      kcal: Math.max(0, ft.kcal),
      protein: Math.max(0, ft.protein),
      fat: Math.max(0, ft.fat),
      carbs: Math.max(0, ft.carbs),
    }),
  ];
}

export function sanitizeQuestions(rawQuestions: unknown): FoodClarificationQuestion[] {
  const validCategories = new Set(['composition', 'cooking', 'portion', 'sauce']);
  const out: FoodClarificationQuestion[] = [];
  if (Array.isArray(rawQuestions)) {
    for (let i = 0; i < rawQuestions.length; i += 1) {
      const q = rawQuestions[i];
      if (!q || typeof q !== 'object') continue;
      const qr = q as Record<string, unknown>;
      const question = typeof qr.question === 'string' ? qr.question.trim().slice(0, 110) : '';
      if (!question) continue;
      const rawOpts = Array.isArray(qr.options) ? qr.options : [];
      const options: FoodClarificationOption[] = [];
      for (let j = 0; j < rawOpts.length; j += 1) {
        const opt = rawOpts[j];
        if (!opt || typeof opt !== 'object') continue;
        const or = opt as Record<string, unknown>;
        const label = typeof or.label === 'string' ? or.label.trim().slice(0, 48) : '';
        if (!label) continue;
        options.push({
          id: typeof or.id === 'string' && or.id.trim() ? or.id.trim() : `o-${i}-${j}`,
          label,
          isDefault: Boolean(or.isDefault),
        });
        if (options.length >= 5) break;
      }
      if (options.length < 2) continue;
      const cat = String(qr.category ?? 'composition');
      out.push({
        id: typeof qr.id === 'string' && qr.id.trim() ? qr.id.trim() : `q-${i + 1}`,
        question,
        category: validCategories.has(cat)
          ? (cat as FoodClarificationQuestion['category'])
          : 'composition',
        allowMultiple: Boolean(qr.allowMultiple),
        options,
      });
      if (out.length >= 3) break;
    }
  }

  // Полностью необязательные уточнения: если модель вернула 0 вопросов — не навязываем шаблонные
  return out;
}

/** Определяет короткий контекстный тег результата единого фото-сканера */
export function resolvePhotoContextTag(
  inputKind: FoodPhotoInputKind,
  ingredients?: DishIngredientBreakdownItem[],
  isPureWater?: boolean,
): FoodPhotoContextTag {
  if (inputKind === 'label_table') return 'Этикетка';
  if (inputKind === 'front_pack') return 'Упаковка';
  if (inputKind === 'order_screenshot') return 'Заказ';
  if (isPureWater) return 'Напиток';
  if (ingredients && ingredients.length > 0 && ingredients.every((it) => Boolean(it.isLiquid))) {
    return 'Напиток';
  }
  return 'Блюдо';
}

/** Собирает нормализованный результат единого умного фото-анализа (блюдо / напиток / этикетка / упаковка / заказ) */
export function sanitizeUnifiedPhotoResult(
  raw: Record<string, unknown>,
  elapsedMs?: number,
): FoodInitialAnalysisResult {
  const isEdible = raw.isEdible !== false;
  if (!isEdible) {
    const base = sanitizePhotoResult(raw);
    return {
      ...base,
      ingredientsBreakdown: [],
      questions: [],
      elapsedMs,
    };
  }

  const rawKind = String(raw.inputKind ?? '')
    .toLowerCase()
    .trim();

  // Ветка этикетки с КБЖУ или лицевой стороны заводской упаковки
  if (rawKind === 'label_table' || rawKind === 'front_pack') {
    const productNameCandidate =
      typeof raw.labelProductName === 'string' && raw.labelProductName.trim()
        ? raw.labelProductName.trim()
        : typeof raw.productName === 'string' && raw.productName.trim()
          ? raw.productName.trim()
          : typeof raw.dishName === 'string' && raw.dishName.trim()
            ? raw.dishName.trim()
            : '';
    const brandCandidate =
      typeof raw.labelBrand === 'string' && raw.labelBrand.trim()
        ? raw.labelBrand.trim()
        : typeof raw.brand === 'string' && raw.brand.trim()
          ? raw.brand.trim()
          : '';
    const rawUnit = String(raw.labelUnit ?? raw.unit ?? '').toLowerCase();

    // Подстраховка: если модель отдала КБЖУ только в корневых полях порции, но не в *Per100
    const hasPer100 =
      raw.kcalPer100 !== undefined ||
      raw.proteinPer100 !== undefined ||
      raw.fatPer100 !== undefined ||
      raw.carbsPer100 !== undefined;
    const rawGrams = clampInt(raw.grams, 100, 10, 3000);
    const ratio100 = 100 / Math.max(10, rawGrams);

    const labelData = sanitizeLabelResult({
      isLabel: true,
      recognitionSource: rawKind === 'front_pack' ? 'front_pack' : 'table',
      packageAmountEstimated: raw.packageAmountEstimated,
      productName: productNameCandidate,
      brand: brandCandidate,
      unit: rawUnit,
      kcalPer100: hasPer100
        ? raw.kcalPer100
        : Math.round(clampInt(raw.kcal, 0, 0, 4500) * ratio100),
      proteinPer100: hasPer100
        ? raw.proteinPer100
        : Math.round(clampFloat1(raw.protein, 0, 0, 250) * ratio100 * 10) / 10,
      fatPer100: hasPer100
        ? raw.fatPer100
        : Math.round(clampFloat1(raw.fat, 0, 0, 250) * ratio100 * 10) / 10,
      carbsPer100: hasPer100
        ? raw.carbsPer100
        : Math.round(clampFloat1(raw.carbs, 0, 0, 500) * ratio100 * 10) / 10,
      packageAmount: raw.packageAmount ?? raw.grams,
      servingAmount: raw.servingAmount,
      ingredientsText: raw.ingredientsText,
      compositionSummary: raw.compositionSummary ?? raw.note,
    });

    const amount = labelData.servingAmount ?? labelData.packageAmount ?? 100;
    const mult = amount / 100;
    const kcal = Math.round(labelData.kcalPer100 * mult);
    const protein = Math.round(labelData.proteinPer100 * mult);
    const fat = Math.round(labelData.fatPer100 * mult);
    const carbs = Math.round(labelData.carbsPer100 * mult);
    const fullName =
      labelData.brand &&
      !labelData.productName.toLowerCase().includes(labelData.brand.toLowerCase())
        ? `${labelData.productName} (${labelData.brand})`
        : labelData.productName;
    const hydration = computeLiquidEntryHydration({
      name: fullName,
      unit: labelData.unit,
      amount,
      kcal,
    });

    return {
      isEdible: true,
      inputKind: rawKind,
      contextTag: resolvePhotoContextTag(rawKind),
      labelData: { ...labelData, elapsedMs },
      dishName: fullName,
      components: [fullName],
      ingredientsBreakdown: [],
      questions: [],
      grams: amount,
      kcal,
      protein,
      fat,
      carbs,
      confidence: rawKind === 'label_table' ? 'high' : 'medium',
      note: labelData.compositionSummary,
      drinkVolumeMl: hydration.drinkVolumeMl > 0 ? hydration.drinkVolumeMl : undefined,
      drinkName: hydration.hydrationMl > 0 ? fullName : undefined,
      drinkCategory: hydration.drinkCategory !== 'none' ? hydration.drinkCategory : undefined,
      hydrationMl: hydration.hydrationMl > 0 ? hydration.hydrationMl : undefined,
      isPureWater: hydration.isPureWater || undefined,
      elapsedMs,
    };
  }

  // Ветка скриншота заказа/чека
  const base = sanitizePhotoResult(raw);
  if (base.inputKind === 'order_screenshot' && base.orderItems && base.orderItems.length > 0) {
    return {
      ...base,
      contextTag: 'Заказ',
      ingredientsBreakdown: [],
      questions: [],
      elapsedMs,
    };
  }

  return sanitizeInitialDishPhotoResult(raw, elapsedMs);
}

/** Собирает нормализованный результат первичного анализа фото блюда из сырого JSON модели */
export function sanitizeInitialDishPhotoResult(
  raw: Record<string, unknown>,
  elapsedMs?: number,
): FoodInitialAnalysisResult {
  const base = sanitizePhotoResult(raw);
  if (!base.isEdible) {
    return {
      ...base,
      ingredientsBreakdown: [],
      questions: [],
      elapsedMs,
    };
  }

  const ingredientsBreakdown = sanitizeBreakdownItems(raw.ingredients, base.dishName, {
    grams: base.grams,
    kcal: base.kcal,
    protein: base.protein,
    fat: base.fat,
    carbs: base.carbs,
  });
  const sums = sumIngredientsBreakdown(ingredientsBreakdown);
  const questions = sanitizeQuestions(raw.questions);
  const hydration = resolveHydrationInfo({
    dishName: base.dishName,
    drinkVolumeMl: base.drinkVolumeMl,
    drinkName: base.drinkName,
    drinkCategory: base.drinkCategory,
    kcal: sums.kcal,
    ingredients: ingredientsBreakdown,
  });

  return {
    ...base,
    contextTag: resolvePhotoContextTag('dish_photo', ingredientsBreakdown, hydration.isPureWater),
    components: ingredientsBreakdown.map((it) => it.name),
    ingredientsBreakdown,
    questions,
    grams: sums.grams,
    kcal: sums.kcal,
    protein: sums.protein,
    fat: sums.fat,
    carbs: sums.carbs,
    drinkVolumeMl: hydration.drinkVolumeMl > 0 ? hydration.drinkVolumeMl : undefined,
    drinkName: hydration.drinkName,
    drinkCategory: hydration.drinkCategory !== 'none' ? hydration.drinkCategory : undefined,
    hydrationMl: hydration.hydrationMl > 0 ? hydration.hydrationMl : undefined,
    isPureWater: hydration.isPureWater || undefined,
    elapsedMs,
  };
}

async function callGeminiWithSchemaFallback(
  contents: Record<string, unknown>[],
  responseSchema: Record<string, unknown>,
  options: {
    temperature?: number;
    timeoutMs?: number;
    maxOutputTokens?: number;
    mediaResolution?: 'MEDIA_RESOLUTION_LOW' | 'MEDIA_RESOLUTION_MEDIUM' | 'MEDIA_RESOLUTION_HIGH';
    signal?: AbortSignal;
  } = {},
): Promise<Record<string, unknown>> {
  const {
    temperature = 0.15,
    timeoutMs = 22000,
    maxOutputTokens = 1400,
    mediaResolution,
    signal,
  } = options;

  const fullGenCfg: Record<string, unknown> = {
    temperature,
    maxOutputTokens,
    thinkingConfig: { thinkingLevel: 'minimal' },
    responseMimeType: 'application/json',
    ...(mediaResolution ? { mediaResolution } : {}),
  };

  try {
    return await callSystemGemini(
      {
        contents,
        generationConfig: {
          ...fullGenCfg,
          responseSchema,
        },
      },
      { timeoutMs, signal },
    );
  } catch (err) {
    // Поэтапный fallback при структурном HTTP 400 (схема/mediaResolution/thinkingConfig),
    // но НЕ при региональной блокировке, неверном ключе или битом фото
    if (err instanceof FoodAiError && err.code === 'schema' && !signal?.aborted) {
      console.warn('[Forma AI] Retrying without responseSchema/mediaResolution after HTTP 400');
      try {
        return await callSystemGemini(
          {
            contents,
            generationConfig: {
              temperature,
              maxOutputTokens,
              thinkingConfig: { thinkingLevel: 'minimal' },
              responseMimeType: 'application/json',
            },
          },
          { timeoutMs, signal },
        );
      } catch (err2) {
        if (err2 instanceof FoodAiError && err2.code === 'schema' && !signal?.aborted) {
          console.warn(
            '[Forma AI] Final compatibility fallback on backup model without JSON constraints',
          );
          return await callSystemGemini(
            {
              contents,
              generationConfig: {
                temperature,
                maxOutputTokens,
              },
            },
            {
              timeoutMs: Math.min(timeoutMs, 18000),
              signal,
              model: FALLBACK_GEMINI_MODEL,
              allowFallbackModel: false,
              skipDefaultThinking: true,
            },
          );
        }
        throw err2;
      }
    }
    throw err;
  }
}

const INITIAL_QUESTIONS_SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      id: { type: 'STRING' },
      question: { type: 'STRING' },
      category: { type: 'STRING', enum: ['composition', 'cooking', 'portion', 'sauce'] },
      allowMultiple: { type: 'BOOLEAN' },
      options: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            id: { type: 'STRING' },
            label: { type: 'STRING' },
            isDefault: { type: 'BOOLEAN' },
          },
          required: ['id', 'label'],
        },
      },
    },
    required: ['id', 'question', 'category', 'allowMultiple', 'options'],
  },
};

const BREAKDOWN_ITEMS_SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      name: { type: 'STRING' },
      grams: { type: 'INTEGER' },
      isLiquid: { type: 'BOOLEAN' },
      kcal: { type: 'INTEGER' },
      protein: { type: 'NUMBER' },
      fat: { type: 'NUMBER' },
      carbs: { type: 'NUMBER' },
    },
    required: ['name', 'grams', 'kcal', 'protein', 'fat', 'carbs'],
  },
};

/**
 * Единый умный анализ фото питания (v6.2.4):
 * ИИ сам классифицирует кадр за один запрос — блюдо, напиток, таблица КБЖУ на этикетке,
 * лицевая сторона упаковки/бренда или скриншот заказа/чека.
 */
export async function analyzeFoodPhotoInitial(
  photo: CompressedPhoto,
  compositionHint?: string,
  signal?: AbortSignal,
): Promise<FoodInitialAnalysisResult> {
  const startedAt = performance.now();
  const hint = compositionHint?.trim();
  const promptText = hint
    ? `${UNIFIED_PHOTO_PROMPT}\n\nПодсказка пользователя: «${hint.slice(0, 320)}».`
    : UNIFIED_PHOTO_PROMPT;

  const raw = await callGeminiWithSchemaFallback(
    [
      {
        role: 'user',
        parts: [
          { text: promptText },
          { inline_data: { mime_type: photo.mimeType, data: photo.base64 } },
        ],
      },
    ],
    {
      type: 'OBJECT',
      properties: {
        isEdible: { type: 'BOOLEAN' },
        rejectionReason: { type: 'STRING' },
        inputKind: {
          type: 'STRING',
          enum: ['dish_photo', 'order_screenshot', 'label_table', 'front_pack'],
        },
        merchantName: { type: 'STRING' },
        dishName: { type: 'STRING' },
        components: { type: 'ARRAY', items: { type: 'STRING' } },
        ingredients: BREAKDOWN_ITEMS_SCHEMA,
        questions: INITIAL_QUESTIONS_SCHEMA,
        grams: { type: 'INTEGER' },
        kcal: { type: 'INTEGER' },
        protein: { type: 'INTEGER' },
        fat: { type: 'INTEGER' },
        carbs: { type: 'INTEGER' },
        confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
        note: { type: 'STRING' },
        drinkVolumeMl: { type: 'INTEGER' },
        drinkName: { type: 'STRING' },
        drinkCategory: {
          type: 'STRING',
          enum: ['water', 'hydrating_100', 'moderate_80', 'alcohol_0', 'none'],
        },
        hydrationMl: { type: 'INTEGER' },
        labelProductName: { type: 'STRING' },
        labelBrand: { type: 'STRING' },
        labelUnit: { type: 'STRING', enum: ['g', 'ml'] },
        kcalPer100: { type: 'NUMBER' },
        proteinPer100: { type: 'NUMBER' },
        fatPer100: { type: 'NUMBER' },
        carbsPer100: { type: 'NUMBER' },
        packageAmount: { type: 'INTEGER' },
        servingAmount: { type: 'INTEGER' },
        packageAmountEstimated: { type: 'BOOLEAN' },
        ingredientsText: { type: 'STRING' },
        compositionSummary: { type: 'STRING' },
        orderItems: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              portionLabel: { type: 'STRING' },
              qty: { type: 'INTEGER' },
              grams: { type: 'INTEGER' },
              unit: { type: 'STRING', enum: ['g', 'ml'] },
              kcal: { type: 'INTEGER' },
              protein: { type: 'INTEGER' },
              fat: { type: 'INTEGER' },
              carbs: { type: 'INTEGER' },
            },
            required: ['name', 'qty', 'grams', 'unit', 'kcal', 'protein', 'fat', 'carbs'],
          },
        },
      },
      required: [
        'isEdible',
        'rejectionReason',
        'inputKind',
        'dishName',
        'grams',
        'kcal',
        'protein',
        'fat',
        'carbs',
        'confidence',
      ],
    },
    {
      temperature: 0.12,
      timeoutMs: 22000,
      maxOutputTokens: 1500,
      mediaResolution: 'MEDIA_RESOLUTION_HIGH',
      signal,
    },
  );

  const elapsedMs = Math.round(performance.now() - startedAt);
  const parsed = sanitizeUnifiedPhotoResult(raw, elapsedMs);

  if (
    parsed.isEdible &&
    parsed.inputKind === 'order_screenshot' &&
    parsed.orderItems &&
    parsed.orderItems.length > 0 &&
    parsed.confidence !== 'high' &&
    parsed.merchantName
  ) {
    const orderItems = await refineBrandedOrderWithSearch(parsed.merchantName, parsed.orderItems);
    const sumGrams = orderItems.reduce((s, it) => s + it.grams * it.qty, 0);
    const sumKcal = orderItems.reduce((s, it) => s + it.kcal * it.qty, 0);
    const sumP = orderItems.reduce((s, it) => s + it.protein * it.qty, 0);
    const sumF = orderItems.reduce((s, it) => s + it.fat * it.qty, 0);
    const sumC = orderItems.reduce((s, it) => s + it.carbs * it.qty, 0);
    return {
      ...parsed,
      orderItems,
      grams: Math.max(10, sumGrams),
      kcal: sumKcal,
      protein: sumP,
      fat: sumF,
      carbs: sumC,
      elapsedMs: Math.round(performance.now() - startedAt),
    };
  }

  return parsed;
}

/** Нормализует результат первичного текстового анализа блюда/напитка (включая 0 ккал напитки) */
export function sanitizeTextInitialResult(
  raw: Record<string, unknown>,
  fallbackQuery: string,
): FoodInitialAnalysisResult {
  const isEdible = raw.isEdible !== false;
  if (!isEdible) {
    return {
      isEdible: false,
      rejectionReason:
        typeof raw.rejectionReason === 'string' && raw.rejectionReason.trim()
          ? raw.rejectionReason.trim().slice(0, 140)
          : 'Не удалось распознать съедобное блюдо или напиток.',
      inputKind: 'dish_photo',
      dishName: '',
      components: [],
      ingredientsBreakdown: [],
      questions: [],
      grams: 0,
      kcal: 0,
      protein: 0,
      fat: 0,
      carbs: 0,
      confidence: 'low',
    };
  }

  const dishName =
    typeof raw.dishName === 'string' && raw.dishName.trim()
      ? raw.dishName.trim().slice(0, 80)
      : fallbackQuery.slice(0, 64);
  const rawDrinkVol = clampInt(raw.drinkVolumeMl, 0, 0, 3000);
  const ingredientsBreakdown = sanitizeBreakdownItems(
    raw.ingredients,
    dishName,
    rawDrinkVol > 0 ? { grams: rawDrinkVol, kcal: 0, protein: 0, fat: 0, carbs: 0 } : undefined,
  );
  const sums = sumIngredientsBreakdown(ingredientsBreakdown);
  const confRaw = String(raw.confidence ?? '').toLowerCase();
  const confidence: 'high' | 'medium' | 'low' =
    confRaw === 'high' || confRaw === 'low' ? confRaw : 'medium';
  const hydration = resolveHydrationInfo({
    dishName,
    drinkVolumeMl: rawDrinkVol,
    drinkName:
      typeof raw.drinkName === 'string' && raw.drinkName.trim()
        ? raw.drinkName.trim().slice(0, 64)
        : undefined,
    drinkCategory: raw.drinkCategory,
    kcal: sums.kcal,
    ingredients: ingredientsBreakdown,
  });

  return {
    isEdible: true,
    inputKind: 'dish_photo',
    dishName,
    components: ingredientsBreakdown.map((it) => it.name),
    ingredientsBreakdown,
    questions: sanitizeQuestions(raw.questions),
    grams: sums.grams,
    kcal: sums.kcal,
    protein: sums.protein,
    fat: sums.fat,
    carbs: sums.carbs,
    confidence,
    note:
      typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim().slice(0, 120) : undefined,
    drinkVolumeMl: hydration.drinkVolumeMl > 0 ? hydration.drinkVolumeMl : undefined,
    drinkName: hydration.drinkName,
    drinkCategory: hydration.drinkCategory !== 'none' ? hydration.drinkCategory : undefined,
    hydrationMl: hydration.hydrationMl > 0 ? hydration.hydrationMl : undefined,
    isPureWater: hydration.isPureWater || undefined,
  };
}

/** Шаг 1 (Текст): предварительный разбор текстового описания блюда или напитка + 0–3 необязательных вопроса */
export async function analyzeFoodTextInitial(
  dishText: string,
  signal?: AbortSignal,
): Promise<FoodInitialAnalysisResult> {
  const clean = dishText.trim().slice(0, 260);
  if (!clean) {
    throw new Error('Напиши название блюда, напитка или его состав.');
  }

  const raw = await callGeminiWithSchemaFallback(
    [
      {
        role: 'user',
        parts: [{ text: `${TWO_STEP_TEXT_PROMPT}\n\nЗапрос пользователя: «${clean}»` }],
      },
    ],
    {
      type: 'OBJECT',
      properties: {
        isEdible: { type: 'BOOLEAN' },
        rejectionReason: { type: 'STRING' },
        dishName: { type: 'STRING' },
        confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
        note: { type: 'STRING' },
        drinkVolumeMl: { type: 'INTEGER' },
        drinkName: { type: 'STRING' },
        drinkCategory: {
          type: 'STRING',
          enum: ['water', 'hydrating_100', 'moderate_80', 'alcohol_0', 'none'],
        },
        hydrationMl: { type: 'INTEGER' },
        ingredients: BREAKDOWN_ITEMS_SCHEMA,
        questions: INITIAL_QUESTIONS_SCHEMA,
      },
      required: ['isEdible', 'dishName', 'confidence', 'ingredients', 'questions'],
    },
    { temperature: 0.2, timeoutMs: 18000, maxOutputTokens: 1100, signal },
  );

  return sanitizeTextInitialResult(raw, clean);
}

/** Локальный детерминированный fallback: обновляет разбор по выбранным чипам, если нет сети/ИИ */
export function buildLocalFallbackBreakdown(params: {
  dishName: string;
  baseIngredients: DishIngredientBreakdownItem[];
  answers: DishClarificationRecord[];
  freeTextNote?: string;
}): FoodRefinedBreakdownResult {
  let items = params.baseIngredients.map((it) => withPer100({ ...it }));
  const answersText = [...params.answers.flatMap((a) => a.answers), params.freeTextNote ?? '']
    .join(' ')
    .toLowerCase();

  // Масштабирование порции
  let scale = 1;
  if (/маленьк|небольш|0[.,]75|полпорц/.test(answersText)) scale = 0.75;
  else if (/больш|двойн|1[.,]3|1[.,]5/.test(answersText)) scale = 1.25;

  if (scale !== 1) {
    items = items.map((it) => {
      const grams = Math.max(5, Math.round(it.grams * scale));
      const mult = grams / Math.max(1, it.grams);
      return withPer100({
        ...it,
        grams,
        kcal: Math.round(it.kcal * mult),
        protein: Math.round(it.protein * mult * 10) / 10,
        fat: Math.round(it.fat * mult * 10) / 10,
        carbs: Math.round(it.carbs * mult * 10) / 10,
      });
    });
  }

  const hasName = (re: RegExp) => items.some((it) => re.test(it.name.toLowerCase()));

  if (/без масла/.test(answersText)) {
    items = items.filter((it) => !/масло/.test(it.name.toLowerCase()));
  } else if (/(щедр|фритюр)/.test(answersText) && !hasName(/масло/)) {
    items.push(
      withPer100({
        id: `ing-oil-${Date.now().toString(36)}`,
        name: 'Масло растительное (жарка)',
        grams: 15,
        kcal: 135,
        protein: 0,
        fat: 15,
        carbs: 0,
      }),
    );
  } else if (/жарил|на масле/.test(answersText) && !hasName(/масло/)) {
    items.push(
      withPer100({
        id: `ing-oil-${Date.now().toString(36)}`,
        name: 'Масло для жарки',
        grams: 8,
        kcal: 72,
        protein: 0,
        fat: 8,
        carbs: 0,
      }),
    );
  }

  if (/майонез|соус/.test(answersText) && !hasName(/майонез|соус/)) {
    items.push(
      withPer100({
        id: `ing-sauce-${Date.now().toString(36)}`,
        name: 'Соус / майонез',
        grams: 25,
        kcal: 95,
        protein: 0.4,
        fat: 9.5,
        carbs: 2,
      }),
    );
  }

  if (/сметан|сливк/.test(answersText) && !hasName(/сметан|сливк/)) {
    items.push(
      withPer100({
        id: `ing-cream-${Date.now().toString(36)}`,
        name: 'Сметана 15%',
        grams: 35,
        kcal: 56,
        protein: 1,
        fat: 5.3,
        carbs: 1.2,
      }),
    );
  }

  if (/сыр/.test(answersText) && !hasName(/сыр/)) {
    items.push(
      withPer100({
        id: `ing-cheese-${Date.now().toString(36)}`,
        name: 'Сыр полутвёрдый',
        grams: 25,
        kcal: 88,
        protein: 6.2,
        fat: 7,
        carbs: 0,
      }),
    );
  }

  // Если пользователь уточнил конкретный объём напитка (например «400 мл» или «0,5 л») — пересчитываем жидкий компонент
  const mlMatch = answersText.match(/(?<![а-яёa-z0-9])(\d{2,4})\s*(?:мл|ml)(?![а-яёa-z0-9])/i);
  const literMatch = answersText.match(
    /(?<![а-яёa-z0-9])([0-2][.,]\d{1,2})\s*(?:л|l)(?![а-яёa-z0-9])/i,
  );
  const explicitVolumeMl = mlMatch
    ? Math.max(30, Math.min(2500, Number.parseInt(mlMatch[1], 10)))
    : literMatch
      ? Math.max(
          50,
          Math.min(2500, Math.round(Number.parseFloat(literMatch[1].replace(',', '.')) * 1000)),
        )
      : null;

  if (explicitVolumeMl !== null) {
    const liquidIdx = items.findIndex((it) => it.isLiquid);
    if (liquidIdx >= 0) {
      const target = items[liquidIdx];
      const mult = explicitVolumeMl / Math.max(1, target.grams);
      items[liquidIdx] = withPer100({
        ...target,
        grams: explicitVolumeMl,
        kcal: Math.round(target.kcal * mult),
        protein: Math.round(target.protein * mult * 10) / 10,
        fat: Math.round(target.fat * mult * 10) / 10,
        carbs: Math.round(target.carbs * mult * 10) / 10,
      });
    }
  }

  const safeItems = items.length > 0 ? items : params.baseIngredients;
  const sums = sumIngredientsBreakdown(safeItems);
  const hydration = resolveHydrationInfo({
    dishName: params.dishName,
    drinkVolumeMl: explicitVolumeMl ?? undefined,
    kcal: sums.kcal,
    ingredients: safeItems,
  });
  return {
    dishName: params.dishName,
    note: undefined,
    confidence: 'medium',
    ingredientsBreakdown: safeItems,
    ...sums,
    drinkVolumeMl: hydration.drinkVolumeMl > 0 ? hydration.drinkVolumeMl : undefined,
    drinkName: hydration.drinkName,
    drinkCategory: hydration.drinkCategory !== 'none' ? hydration.drinkCategory : undefined,
    hydrationMl: hydration.hydrationMl > 0 ? hydration.hydrationMl : undefined,
    isPureWater: hydration.isPureWater || undefined,
    usedFallback: true,
  };
}

/** Шаг 2: пересчитывает поэлементный состав и КБЖУ блюда с учётом ответов пользователя */
export async function refineFoodWithClarifications(params: {
  photo?: CompressedPhoto | null;
  dishName: string;
  baseIngredients: DishIngredientBreakdownItem[];
  answers: DishClarificationRecord[];
  freeTextNote?: string;
}): Promise<FoodRefinedBreakdownResult> {
  const baseListText = params.baseIngredients
    .map(
      (it) =>
        `- ${it.name}: ${it.grams} ${it.isLiquid ? 'мл' : 'г'} (${it.kcal} ккал, Б ${it.protein}, Ж ${it.fat}, У ${it.carbs})`,
    )
    .join('\n');
  const answersText = params.answers
    .map((a) => `- ${a.question} → ${a.answers.join(', ')}`)
    .join('\n');
  const noteLine = params.freeTextNote?.trim()
    ? `\nДополнительный комментарий пользователя: «${params.freeTextNote.trim().slice(0, 260)}».`
    : '';

  const prompt = `Ты — точный нутрициолог. Пересчитай поэлементный состав и КБЖУ блюда «${params.dishName}» с учётом ответов пользователя.

Предварительный состав:
${baseListText}

Ответы пользователя:
${answersText || '- Без дополнительных ответов'}${noteLine}

Правила:
- ${DISH_AGGREGATION_RULES}
- Не разбивай готовое блюдо на муку, масло, воду, картошку и соль: корректируй граммы и КБЖУ готовой позиции целиком, а отдельную строку добавляй только для явно указанного отдельного соуса, гарнира или напитка.
- Если в блюде есть напиток и пользователь уточнил объём кружки/бутылки/стакана — обязательно пересчитай его объём (grams с isLiquid: true) и обнови "drinkVolumeMl", "drinkName", "drinkCategory" ("water" | "hydrating_100" | "moderate_80" | "alcohol_0" | "none") и "hydrationMl" (100% вода/молоко/кефир/протеин/гейнер/травяной чай/изотоник; 80% кофе/чёрный и зелёный чай/сок/морс/газировка/энергетик; 0% алкоголь).
- Верни итоговое аккуратное название "dishName", короткий "note" (до 100 символов), "confidence" ("high" | "medium" | "low") и точный массив "ingredients" (1–8 строк: name, grams, isLiquid, kcal, protein, fat, carbs).
- Верни СТРОГО валидный JSON без markdown.`;

  const parts: Record<string, unknown>[] = [{ text: prompt }];
  if (params.photo) {
    parts.push({ inline_data: { mime_type: params.photo.mimeType, data: params.photo.base64 } });
  }

  const raw = await callGeminiWithSchemaFallback(
    [{ role: 'user', parts }],
    {
      type: 'OBJECT',
      properties: {
        dishName: { type: 'STRING' },
        note: { type: 'STRING' },
        confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
        drinkVolumeMl: { type: 'INTEGER' },
        drinkName: { type: 'STRING' },
        drinkCategory: {
          type: 'STRING',
          enum: ['water', 'hydrating_100', 'moderate_80', 'alcohol_0', 'none'],
        },
        hydrationMl: { type: 'INTEGER' },
        ingredients: BREAKDOWN_ITEMS_SCHEMA,
      },
      required: ['dishName', 'confidence', 'ingredients'],
    },
    {
      temperature: 0.15,
      timeoutMs: 18000,
      maxOutputTokens: 1100,
      ...(params.photo ? { mediaResolution: 'MEDIA_RESOLUTION_LOW' } : {}),
    },
  );

  const dishName =
    typeof raw.dishName === 'string' && raw.dishName.trim()
      ? raw.dishName.trim().slice(0, 80)
      : params.dishName;
  const ingredientsBreakdown = sanitizeBreakdownItems(raw.ingredients, dishName);
  const sums = sumIngredientsBreakdown(ingredientsBreakdown);
  const confRaw = String(raw.confidence ?? '').toLowerCase();
  const confidence: 'high' | 'medium' | 'low' =
    confRaw === 'high' || confRaw === 'low' ? confRaw : 'high';
  const hydration = resolveHydrationInfo({
    dishName,
    drinkVolumeMl: clampInt(raw.drinkVolumeMl, 0, 0, 3000),
    drinkName:
      typeof raw.drinkName === 'string' && raw.drinkName.trim()
        ? raw.drinkName.trim().slice(0, 64)
        : undefined,
    drinkCategory: raw.drinkCategory,
    kcal: sums.kcal,
    ingredients: ingredientsBreakdown,
  });

  return {
    dishName,
    note:
      typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim().slice(0, 120) : undefined,
    confidence,
    ingredientsBreakdown,
    ...sums,
    drinkVolumeMl: hydration.drinkVolumeMl > 0 ? hydration.drinkVolumeMl : undefined,
    drinkName: hydration.drinkName,
    drinkCategory: hydration.drinkCategory !== 'none' ? hydration.drinkCategory : undefined,
    hydrationMl: hydration.hydrationMl > 0 ? hydration.hydrationMl : undefined,
    isPureWater: hydration.isPureWater || undefined,
    usedFallback: false,
  };
}
