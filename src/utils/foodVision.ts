/**
 * Системный модуль ИИ «Формы» (Google Gemini 3.5 Flash-Lite):
 * — работает полностью «из коробки» через сборочный секрет VITE_GEMINI_API_KEY;
 * — мультимодальный анализ еды по фото + опциональному уточнению состава;
 * — жёсткая проверка съедобности (isEdible / rejectionReason);
 * — текстовый подбор/генерация домашнего блюда без блендера по списку продуктов.
 */

export const SYSTEM_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${SYSTEM_GEMINI_MODEL}:generateContent`;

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

const PHOTO_SYSTEM_PROMPT = `Ты — строгий и точный нутрициолог-эксперт по оценке блюд по фотографии и разбору заказов/чеков питания.

ГЛАВНОЕ ПРАВИЛО (проверка съедобности и типа снимка):
1. Сначала определи, что на изображении. Валидной едой ("isEdible": true) считаются ДВА типа изображений:
   - "inputKind": "dish_photo" — реальное фото съедобного блюда, продуктов, перекуса или напитка;
   - "inputKind": "order_screenshot" — скриншот экрана телефона, фото экрана или бумажного/электронного чека с заказом еды, корзиной или историей заказов из кафе, ресторана, столовой или сервисов фастфуда и доставки («Вкусно — и точка», Rostics / KFC, Burger King, Додо Пицца, Яндекс Еда, Деливери, Самокат, ВкусВилл и др.).
2. Если в кадре НЕТ ни еды/напитка, ни списка блюд из заказа/чека (например: клавиатура, рука, мебель, пустая тарелка, потолок, скриншот обычного чата, настроек, игры, предмет быта, размытая темнота), ОБЯЗАТЕЛЬНО верни:
   - "isEdible": false, "inputKind": "dish_photo"
   - "rejectionReason": короткое понятное объяснение на русском (до 90 символов, например: "На фото клавиатура, а не блюдо или заказ" или "В кадре пустая тарелка").
   - числовые поля поставь 0, dishName: "", merchantName: "", orderItems: [].
3. Если это "dish_photo" (фото блюда на тарелке / в руке):
   - верни "isEdible": true, "inputKind": "dish_photo", "rejectionReason": "", "merchantName": "", "orderItems": [];
   - оцени реалистичный вес всей видимой порции в граммах и суммарные КБЖУ с учётом масла, соусов, сыра и панировки;
   - если пользователь приложил текстовое уточнение состава — ОБЯЗАТЕЛЬНО учти его.
4. Если это "order_screenshot" (скриншот заказа, корзины или чека):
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
5. Все числа — целые неотрицательные.

Верни СТРОГО валидный JSON без markdown-обёрток.`;

function buildRecipePrompt(ingredientsText: string, dislikedFoods: string[]): string {
  const dislikedLine =
    dislikedFoods.length > 0
      ? `СТРОГО ИСКЛЮЧИ эти нелюбимые продукты (если пользователь сам не вписал их явно): ${dislikedFoods.join(', ')}.`
      : 'Ограничений по продуктам нет.';

  return `Ты — практичный домашний повар и нутрициолог.
Пользователь написал состав блюда или продукты под рукой: "${ingredientsText.trim()}".

Правила:
1. Сначала проверь, съедобно ли то, что написал пользователь. Если в тексте несъедобные предметы, бессмыслица или мусор — верни "isEdible": false и короткую причину в "rejectionReason" (на русском, до 90 символов).
2. Если это готовое блюдо с составом (например "макароны с курицей в соусе и сыром") — разбери его, оцени вес готовой порции и КБЖУ и дай простой рецепт воспроизведения.
3. Если это набор продуктов (например "курица, рис, сметана, сыр") — собери из них одно вкусное, реалистичное домашнее блюдо (без блендера, на сковороде/кастрюле/микроволновке, время 5–30 мин).
4. ${dislikedLine}
5. Рассчитай реалистичный вес готовой порции в граммах ("grams") и КБЖУ всей порции (целые числа).
6. Дай список ингредиентов с граммовками (3–8 пунктов) и 3–6 чётких коротких шагов приготовления.

Верни СТРОГО валидный JSON без markdown-обёрток.`;
}

/**
 * Захватывает текущий кадр напрямую с живого <video> видоискателя камеры
 * и сжимает в JPEG (<= 1024px) через Canvas.
 */
export function captureVideoFrameForVision(
  video: HTMLVideoElement,
  maxSide = 1024,
  quality = 0.84,
): CompressedPhoto {
  const srcW = video.videoWidth || 1280;
  const srcH = video.videoHeight || 720;
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D недоступен для снимка.');
  }
  ctx.drawImage(video, 0, 0, width, height);

  const previewDataUrl = canvas.toDataURL('image/jpeg', quality);
  const commaIdx = previewDataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? previewDataUrl.slice(commaIdx + 1) : previewDataUrl;
  const sizeKb = Math.max(1, Math.round((base64.length * 3) / 4 / 1024));

  return {
    base64,
    mimeType: 'image/jpeg',
    previewDataUrl,
    width,
    height,
    sizeKb,
  };
}

/**
 * Сжимает выбранное фото (из галереи или файлового fallback) через Canvas до maxSide ~1024px JPEG.
 */
export async function compressImageForVision(
  file: File,
  maxSide = 1280,
  quality = 0.85,
): Promise<CompressedPhoto> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось прочитать изображение.'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width || 800;
    const srcH = img.naturalHeight || img.height || 600;
    const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D недоступен для сжатия фото.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const previewDataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIdx = previewDataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? previewDataUrl.slice(commaIdx + 1) : previewDataUrl;
    const sizeKb = Math.max(1, Math.round((base64.length * 3) / 4 / 1024));

    return {
      base64,
      mimeType: 'image/jpeg',
      previewDataUrl,
      width,
      height,
      sizeKb,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function parseJsonLoose(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
    }
    throw new Error('Ответ пришёл в неожиданном формате. Попробуй ещё раз.');
  }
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
  const protein = clampInt(raw.protein, 15, 0, 250);
  const fat = clampInt(raw.fat, 12, 0, 250);
  const carbs = clampInt(raw.carbs, 35, 0, 500);
  const fallbackKcal = Math.round(protein * 4 + fat * 9 + carbs * 4);
  const kcal = clampInt(raw.kcal, fallbackKcal, 0, 4500);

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

async function callSystemGemini(
  body: Record<string, unknown>,
  timeoutMs = 30000,
): Promise<Record<string, unknown>> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Для распознавания нужен интернет.');
  }

  const apiKey = getSystemGeminiKey();
  if (!apiKey) {
    throw new Error('Сервис распознавания временно недоступен в этой сборке.');
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(GEMINI_ENDPOINT, {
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
        error?: { message?: string };
      } | null;
      const msg = errJson?.error?.message || `HTTP ${resp.status}`;
      throw new Error(`Ошибка сервиса распознавания: ${msg}`);
    }

    const data = (await resp.json()) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    const rawText = extractGeminiText(data);
    if (!rawText) {
      throw new Error('Не удалось распознать — попробуй снять ближе и при лучшем свете.');
    }
    return parseJsonLoose(rawText);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Превышено время ожидания (30 сек). Проверь интернет и попробуй снова.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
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

  const raw = await callSystemGemini({
    contents: [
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
    generationConfig: {
      temperature: 0.15,
      responseMimeType: 'application/json',
      responseSchema: {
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
    },
  });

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

  const raw = await callSystemGemini({
    contents: [
      {
        role: 'user',
        parts: [{ text: buildRecipePrompt(clean, dislikedFoods) }],
      },
    ],
    generationConfig: {
      temperature: 0.35,
      responseMimeType: 'application/json',
      responseSchema: {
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
    },
  });

  return sanitizeGeneratedDish(raw);
}

const LABEL_OCR_PROMPT = `Ты — точный OCR-сканер этикеток продуктов питания и нутрициолог.
На фотографии пользователь снял обратную сторону упаковки продукта: таблицу пищевой ценности (КБЖУ на 100 г / 100 мл) и/или состав.

ПРАВИЛА:
1. Если на фото НЕТ этикетки продукта, текста состава или таблицы пищевой ценности (например: просто рука, стол, тарелка без текста, размытый нечитаемый фон) — верни "isLabel": false и короткую причину в "rejectionReason" (до 100 символов на русском, например: "На фото не видно этикетки с составом или КБЖУ").
2. Если этикетка читаема — верни "isLabel": true и максимально точно перепиши с упаковки:
   - productName: название продукта на русском (без лишнего мусора, до 70 символов);
   - brand: бренд (если виден, иначе пустая строка);
   - unit: "ml" для напитков/соков/молока/йогуртов в мл, иначе "g";
   - kcalPer100, proteinPer100, fatPer100, carbsPer100: точные значения на 100 г или 100 мл (числа с точностью до десятой, 0 если не указано; если указано только на порцию — пересчитай на 100 г/мл);
   - packageAmount: масса нетто / объём всей упаковки в г/мл (число, 0 если не видно);
   - servingAmount: размер порции в г/мл если указан на этикетке (число, 0 если не указан);
   - ingredientsText: полный читаемый состав текстом через запятую (до 600 символов);
   - compositionSummary: короткая спокойная оценка состава в 1–2 предложения на русском без запугивания (например: «Много белка, короткий чистый состав без добавленного сахара» или «Высокое содержание сахара, лучше как быстрый перекус»).

Верни СТРОГО валидный JSON без markdown.`;

function clampFloat1(v: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof v === 'number' ? v : Number.parseFloat(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed * 10) / 10));
}

function sanitizeLabelResult(raw: Record<string, unknown>): FoodLabelAnalysisResult {
  const isLabel = raw.isLabel !== false;
  const rejectionReason =
    typeof raw.rejectionReason === 'string' && raw.rejectionReason.trim()
      ? raw.rejectionReason.trim().slice(0, 140)
      : undefined;

  if (!isLabel) {
    return {
      isLabel: false,
      rejectionReason:
        rejectionReason ?? 'Не удалось прочитать этикетку — сними ближе таблицу КБЖУ и состав.',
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

  const productName =
    typeof raw.productName === 'string' && raw.productName.trim()
      ? raw.productName.trim().slice(0, 80)
      : 'Продукт с этикетки';
  const brand =
    typeof raw.brand === 'string' && raw.brand.trim() ? raw.brand.trim().slice(0, 48) : undefined;
  const unit: 'g' | 'ml' = String(raw.unit ?? '').toLowerCase() === 'ml' ? 'ml' : 'g';

  const proteinPer100 = clampFloat1(raw.proteinPer100, 0, 0, 100);
  const fatPer100 = clampFloat1(raw.fatPer100, 0, 0, 100);
  const carbsPer100 = clampFloat1(raw.carbsPer100, 0, 0, 100);
  const fallbackKcal = Math.round(proteinPer100 * 4 + fatPer100 * 9 + carbsPer100 * 4);
  const kcalPer100 = clampInt(raw.kcalPer100, fallbackKcal, 0, 950);

  const pkgRaw = clampInt(raw.packageAmount, 0, 0, 5000);
  const srvRaw = clampInt(raw.servingAmount, 0, 0, 2000);

  return {
    isLabel: true,
    productName,
    brand,
    unit,
    kcalPer100,
    proteinPer100,
    fatPer100,
    carbsPer100,
    packageAmount: pkgRaw >= 10 ? pkgRaw : undefined,
    servingAmount: srvRaw >= 10 ? srvRaw : undefined,
    ingredientsText:
      typeof raw.ingredientsText === 'string' ? raw.ingredientsText.trim().slice(0, 650) : '',
    compositionSummary:
      typeof raw.compositionSummary === 'string' && raw.compositionSummary.trim()
        ? raw.compositionSummary.trim().slice(0, 200)
        : 'Пищевая ценность считана с упаковки.',
  };
}

/**
 * OCR-распознавание состава и таблицы КБЖУ с фотографии этикетки упаковки.
 */
export async function analyzeFoodLabel(photo: CompressedPhoto): Promise<FoodLabelAnalysisResult> {
  const raw = await callSystemGemini({
    contents: [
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
    generationConfig: {
      temperature: 0.15,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          isLabel: { type: 'BOOLEAN' },
          rejectionReason: { type: 'STRING' },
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
    },
  });

  return sanitizeLabelResult(raw);
}
