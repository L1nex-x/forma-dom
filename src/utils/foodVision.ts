import type { VisionScannerSettings } from '../types/app';

export interface FoodPhotoAnalysisResult {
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

export interface CompressedPhoto {
  base64: string;
  mimeType: 'image/jpeg';
  previewDataUrl: string;
  width: number;
  height: number;
  sizeKb: number;
}

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const GEMINI_MODEL_PRESETS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-2.5-flash',
];

export const OPENAI_MODEL_PRESETS = [
  'google/gemini-2.5-flash',
  'openai/gpt-4o-mini',
  'qwen/qwen2.5-vl-72b-instruct:free',
];

/** Аккуратно нормализует имя модели: убирает случайный префикс models/ и пробелы */
export function normalizeVisionModelName(
  rawModel: string,
  fallback = DEFAULT_GEMINI_MODEL,
): string {
  const cleaned = rawModel
    .trim()
    .replace(/^models\//i, '')
    .trim();
  return cleaned || fallback;
}

const SYSTEM_PROMPT = `Ты — точный нутрициолог-эксперт по оценке блюд по фотографии.
Определи блюдо на фото, оцени примерный общий вес порции в граммах и КБЖУ всей порции на тарелке/в кадре.
Верни СТРОГО валидный JSON без пояснений и без markdown-обёрток:
{
  "dishName": "Короткое понятное название блюда на русском (2-5 слов)",
  "components": ["компонент 1 (~г)", "компонент 2 (~г)"],
  "grams": 320,
  "kcal": 540,
  "protein": 34,
  "fat": 18,
  "carbs": 58,
  "confidence": "high" | "medium" | "low",
  "note": "Краткая заметка о допущении (например: учтён соус или масло), до 80 символов"
}
Правила:
- Все числа — целые неотрицательные.
- Если на фото напиток или несколько продуктов — суммируй в общую порцию, перечислив состав в components.
- Оценивай реалистично, без занижения калорийности масел, соусов, сыра и панировки.`;

/**
 * Сжимает фото на устройстве через Canvas до maxSide ~1024px JPEG (~100–200 КБ),
 * чтобы снимок улетал быстро даже по мобильному интернету.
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
    throw new Error('Модель вернула ответ не в формате JSON.');
  }
}

function sanitizeResult(raw: Record<string, unknown>): FoodPhotoAnalysisResult {
  const num = (v: unknown, fallback: number, min: number, max: number) => {
    const parsed = typeof v === 'number' ? v : Number.parseFloat(String(v ?? ''));
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(min, Math.min(max, Math.round(parsed)));
  };

  const dishName =
    typeof raw.dishName === 'string' && raw.dishName.trim()
      ? raw.dishName.trim().slice(0, 80)
      : 'Блюдо по фото';

  const components = Array.isArray(raw.components)
    ? raw.components
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .map((c) => c.trim().slice(0, 60))
        .slice(0, 8)
    : [];

  const confidenceRaw = String(raw.confidence ?? '').toLowerCase();
  const confidence: 'high' | 'medium' | 'low' =
    confidenceRaw === 'high' || confidenceRaw === 'low' ? confidenceRaw : 'medium';

  const grams = num(raw.grams, 250, 15, 2500);
  const protein = num(raw.protein, 15, 0, 250);
  const fat = num(raw.fat, 12, 0, 250);
  const carbs = num(raw.carbs, 35, 0, 500);
  const fallbackKcal = Math.round(protein * 4 + fat * 9 + carbs * 4);
  const kcal = num(raw.kcal, fallbackKcal, 0, 4500);

  return {
    dishName,
    components,
    grams,
    kcal,
    protein,
    fat,
    carbs,
    confidence,
    note:
      typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim().slice(0, 110) : undefined,
  };
}

export function hasVisionCredentials(settings: VisionScannerSettings): boolean {
  return Boolean(settings.proxyUrl.trim() || settings.apiKey.trim());
}

/**
 * Отправляет сжатое фото в Google Gemini API, OpenRouter / OpenAI-совместимый Vision API
 * или на личный прокси-URL и возвращает структурированные КБЖУ.
 */
export async function analyzeFoodPhoto(
  photo: CompressedPhoto,
  settings: VisionScannerSettings,
): Promise<FoodPhotoAnalysisResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Для распознавания фото нужен интернет.');
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30000);

  try {
    // 1. Пользовательский прокси (например, личный Cloudflare Worker без хранения ключа на телефоне)
    const proxy = settings.proxyUrl.trim();
    if (proxy) {
      const resp = await fetch(proxy, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(settings.apiKey.trim() ? { Authorization: `Bearer ${settings.apiKey.trim()}` } : {}),
        },
        body: JSON.stringify({
          provider: settings.provider,
          model: settings.model,
          mimeType: photo.mimeType,
          imageBase64: photo.base64,
          prompt: SYSTEM_PROMPT,
        }),
        signal: controller.signal,
      });

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        throw new Error(
          `Прокси вернул HTTP ${resp.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`,
        );
      }
      const data = (await resp.json()) as Record<string, unknown>;
      return sanitizeResult(data);
    }

    const apiKey = settings.apiKey.trim();
    if (!apiKey) {
      throw new Error('Не указан API-ключ. Вставь ключ в настройках ИИ-сканера.');
    }

    // 2. Google Gemini API (официальный REST generateContent + JSON Schema)
    if (settings.provider === 'gemini') {
      const model = normalizeVisionModelName(settings.model, DEFAULT_GEMINI_MODEL);
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: SYSTEM_PROMPT },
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
        }),
        signal: controller.signal,
      });

      if (!resp.ok) {
        const errJson = (await resp.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        const msg = errJson?.error?.message || `HTTP ${resp.status}`;
        throw new Error(`Gemini API: ${msg}`);
      }

      const data = (await resp.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        throw new Error('Gemini не вернул распознанный текст — попробуй сфоткать ближе и светлее.');
      }
      return sanitizeResult(parseJsonLoose(rawText));
    }

    // 3. OpenRouter / любой OpenAI-совместимый Vision API
    const baseUrl = (settings.openaiBaseUrl.trim() || 'https://openrouter.ai/api/v1').replace(
      /\/+$/,
      '',
    );
    const model = settings.model.trim() || 'google/gemini-2.5-flash';

    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'X-Title': 'Forma App',
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: SYSTEM_PROMPT },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${photo.mimeType};base64,${photo.base64}`,
                },
              },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errJson = (await resp.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      const msg = errJson?.error?.message || `HTTP ${resp.status}`;
      throw new Error(`Vision API: ${msg}`);
    }

    const data = (await resp.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const rawText = data.choices?.[0]?.message?.content;
    if (!rawText) {
      throw new Error('Сервер вернул пустой ответ.');
    }
    return sanitizeResult(parseJsonLoose(rawText));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Превышено время ожидания (30 сек). Проверь интернет и попробуй снова.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
}
