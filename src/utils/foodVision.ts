/**
 * Системный модуль ИИ «Формы» (Google Gemini 3.5 Flash-Lite):
 * — работает полностью «из коробки» через сборочный секрет VITE_GEMINI_API_KEY;
 * — мультимодальный анализ еды по фото + опциональному уточнению состава;
 * — жёсткая проверка съедобности (isEdible / rejectionReason);
 * — текстовый подбор/генерация домашнего блюда без блендера по списку продуктов.
 */

export const SYSTEM_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${SYSTEM_GEMINI_MODEL}:generateContent`;

export interface FoodPhotoAnalysisResult {
  isEdible: boolean;
  rejectionReason?: string;
  dishName: string;
  components: string[];
  grams: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  confidence: 'high' | 'medium' | 'low';
  note?: string;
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

const PHOTO_SYSTEM_PROMPT = `Ты — строгий и точный нутрициолог-эксперт по оценке блюд по фотографии.

ГЛАВНОЕ ПРАВИЛО БЕЗОПАСНОСТИ (проверка съедобности):
1. Сначала проверь, есть ли на фотографии РЕАЛЬНАЯ СЪЕДОБНАЯ ЕДА или НАПИТОК (готовое блюдо, продукты, перекус, фрукт, напиток).
2. Если в кадре НЕТ еды или напитка (например: клавиатура, экран, рука, мебель, пустая тарелка, потолок, текст, животное, предмет быта, размытая темнота), ОБЯЗАТЕЛЬНО верни:
   - "isEdible": false
   - "rejectionReason": короткое понятное объяснение на русском, что именно попало в кадр (до 90 символов, например: "На фото клавиатура, а не блюдо" или "В кадре пустая тарелка").
   - остальные числовые поля поставь 0, dishName: "".
3. Если на фото действительно съедобное блюдо или напиток:
   - верни "isEdible": true, "rejectionReason": "";
   - оцени реалистичный вес всей видимой порции в граммах и суммарные КБЖУ, учитывая масла, соусы, сыр и панировку;
   - если пользователь приложил текстовое уточнение состава — ОБЯЗАТЕЛЬНО учти его (скрытые соусы, масло при жарке, начинку, указанные граммы);
   - все числа — целые неотрицательные.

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
  maxSide = 1024,
  quality = 0.82,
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

function sanitizePhotoResult(raw: Record<string, unknown>): FoodPhotoAnalysisResult {
  const isEdible = raw.isEdible !== false;
  const rejectionReason =
    typeof raw.rejectionReason === 'string' && raw.rejectionReason.trim()
      ? raw.rejectionReason.trim().slice(0, 140)
      : undefined;

  if (!isEdible) {
    return {
      isEdible: false,
      rejectionReason: rejectionReason ?? 'В кадре не обнаружено съедобной еды или напитка.',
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

  const dishName =
    typeof raw.dishName === 'string' && raw.dishName.trim()
      ? raw.dishName.trim().slice(0, 80)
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

  const grams = clampInt(raw.grams, 250, 10, 2500);
  const protein = clampInt(raw.protein, 15, 0, 250);
  const fat = clampInt(raw.fat, 12, 0, 250);
  const carbs = clampInt(raw.carbs, 35, 0, 500);
  const fallbackKcal = Math.round(protein * 4 + fat * 9 + carbs * 4);
  const kcal = clampInt(raw.kcal, fallbackKcal, 0, 4500);

  return {
    isEdible: true,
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
 * Распознаёт еду по сжатому фото + опциональному описанию состава блюда.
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
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          isEdible: { type: 'BOOLEAN' },
          rejectionReason: { type: 'STRING' },
          dishName: { type: 'STRING' },
          components: { type: 'ARRAY', items: { type: 'STRING' } },
          grams: { type: 'INTEGER' },
          kcal: { type: 'INTEGER' },
          protein: { type: 'INTEGER' },
          fat: { type: 'INTEGER' },
          carbs: { type: 'INTEGER' },
          confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
          note: { type: 'STRING' },
        },
        required: [
          'isEdible',
          'rejectionReason',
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

  return sanitizePhotoResult(raw);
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
