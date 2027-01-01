import { getAllExercises } from '../data/exercises';
import type {
  EquipmentCategory,
  EquipmentItem,
  Exercise,
  GeneratedProgram,
  UserProfile,
} from '../types/app';
import { analyzeAthleticBackground, checkExerciseJointSafety } from './athleticBackgroundEngine';
import { FITNESS_GOAL_META } from './autoNorms';
import {
  buildGeminiEndpoint,
  type CompressedPhoto,
  getConfiguredProxyBaseUrls,
  SYSTEM_GEMINI_MODEL,
} from './foodVision';
import {
  buildOfflineProgram,
  isExerciseCompatibleWithInventory,
  suggestLoadLabelFromInventory,
} from './programBuilder';

const GEMINI_ENDPOINT = buildGeminiEndpoint(SYSTEM_GEMINI_MODEL, getConfiguredProxyBaseUrls()[0]);

export interface EquipmentPhotoResult {
  isEquipment: boolean;
  rejectionReason?: string;
  name: string;
  category: EquipmentCategory;
  estimatedWeightKg?: number;
  isAdjustable: boolean;
  maxWeightKg?: number;
  quantity: 1 | 2;
  notes?: string;
}

const VALID_CATEGORIES: EquipmentCategory[] = [
  'dumbbell',
  'barbell',
  'kettlebell',
  'pullup_bar',
  'dip_bars',
  'bands',
  'bench',
  'backpack',
  'bodyweight',
  'other',
];

function getKey(): string {
  const key = import.meta.env.VITE_GEMINI_API_KEY;
  return typeof key === 'string' ? key.trim() : '';
}

function parseJsonBlock(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('ИИ вернул некорректный формат ответа.');
  }
}

function extractText(data: {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
}): string {
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const answer = parts.filter((p) => typeof p.text === 'string' && !p.thought);
  const used = answer.length > 0 ? answer : parts;
  return used
    .map((p) => p.text ?? '')
    .join('')
    .trim();
}

const EQUIPMENT_VISION_PROMPT = `Ты — эксперт по спортивному инвентарю.
Посмотри на фотографию и определи, изображён ли на ней спортивный снаряд/инвентарь (гантель, блин, штанга, гиря, турник, брусья, фитнес-резинка/эспандер, скамья/стул/диван для тренировок, утяжелитель, рюкзак с весом, ролик для пресса, скакалка и т. п.).

Правила:
1. Если в кадре НЕТ спортивного инвентаря (например: еда, клавиатура, лицо, кот, случайная бытовая мелочь, пустая стена, темнота), верни:
   "isEquipment": false,
   "rejectionReason": короткое понятное объяснение на русском (до 90 символов, например "В кадре не спортивный снаряд"),
   "name": "", "category": "other", "estimatedWeightKg": 0, "isAdjustable": false, "maxWeightKg": 0, "quantity": 1, "notes": "".
2. Если снаряд есть:
   - верни "isEquipment": true, "rejectionReason": "";
   - прочитай маркировку веса прямо со снаряда (если видна), иначе оцени реалистично по размеру/форме;
   - укажи category строго из: dumbbell | barbell | kettlebell | pullup_bar | dip_bars | bands | bench | backpack | bodyweight | other;
   - укажи quantity: 2 если на фото пара гантелей/утяжелителей, иначе 1;
   - укажи isAdjustable: true если снаряд разборный (съёмные блины/гайки/зажимы).

Верни СТРОГО валидный JSON без markdown.`;

/** Распознаёт спортивный инвентарь и его вес по фотографии через системный Gemini 3.5 Flash-Lite */
export async function analyzeEquipmentPhoto(photo: CompressedPhoto): Promise<EquipmentPhotoResult> {
  const key = getKey();
  if (!key) {
    throw new Error('Системный ИИ недоступен в этой локальной сборке.');
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Нет интернета. Добавь снаряд вручную — это займёт 5 секунд.');
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 24000);
  try {
    const resp = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: EQUIPMENT_VISION_PROMPT },
              { inline_data: { mime_type: photo.mimeType, data: photo.base64 } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.15,
          maxOutputTokens: 512,
          mediaResolution: 'MEDIA_RESOLUTION_MEDIUM',
          thinkingConfig: { thinkingLevel: 'minimal' },
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              isEquipment: { type: 'BOOLEAN' },
              rejectionReason: { type: 'STRING' },
              name: { type: 'STRING' },
              category: { type: 'STRING' },
              estimatedWeightKg: { type: 'NUMBER' },
              isAdjustable: { type: 'BOOLEAN' },
              maxWeightKg: { type: 'NUMBER' },
              quantity: { type: 'INTEGER' },
              notes: { type: 'STRING' },
            },
            required: ['isEquipment', 'name', 'category', 'quantity'],
          },
        },
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      throw new Error(`Ошибка ИИ (${resp.status}). Попробуй снова или введи снаряд вручную.`);
    }
    const json = (await resp.json()) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    const parsed = parseJsonBlock(extractText(json));
    const isEquipment = parsed.isEquipment !== false;
    if (!isEquipment) {
      return {
        isEquipment: false,
        rejectionReason:
          typeof parsed.rejectionReason === 'string' && parsed.rejectionReason.trim()
            ? parsed.rejectionReason.trim().slice(0, 120)
            : 'В кадре не обнаружен спортивный инвентарь.',
        name: '',
        category: 'other',
        isAdjustable: false,
        quantity: 1,
      };
    }

    const rawCat = String(parsed.category ?? 'other') as EquipmentCategory;
    const category: EquipmentCategory = VALID_CATEGORIES.includes(rawCat) ? rawCat : 'other';
    const rawW = Number(parsed.estimatedWeightKg);
    const estimatedWeightKg =
      Number.isFinite(rawW) && rawW >= 0.5 && rawW <= 250 ? Math.round(rawW * 2) / 2 : undefined;
    const rawMax = Number(parsed.maxWeightKg);
    const maxWeightKg =
      Number.isFinite(rawMax) && rawMax >= 0.5 && rawMax <= 250
        ? Math.round(rawMax * 2) / 2
        : estimatedWeightKg;

    return {
      isEquipment: true,
      name:
        typeof parsed.name === 'string' && parsed.name.trim()
          ? parsed.name.trim().slice(0, 64)
          : 'Домашний снаряд',
      category,
      estimatedWeightKg,
      isAdjustable: Boolean(parsed.isAdjustable),
      maxWeightKg,
      quantity: Number(parsed.quantity) === 2 ? 2 : 1,
      notes:
        typeof parsed.notes === 'string' && parsed.notes.trim()
          ? parsed.notes.trim().slice(0, 110)
          : undefined,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Превышено время ожидания. Проверь связь и повтори.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Гибридный ИИ-генератор персональной программы тренировок:
 * 1) обращается к gemini-3.5-flash-lite с Google Search Grounding (и автоматическим фолбэком без Grounding при квоте);
 * 2) жёстко валидирует все ID упражнений по доступной базе под реальный инвентарь;
 * 3) при отсутствии сети или ошибке безопасно возвращает детерминированную офлайн-программу.
 */
export async function generateAiWorkoutProgram(
  profile: UserProfile,
  inventory: EquipmentItem[],
  currentWeightKg: number,
  customExercises: Exercise[] = [],
): Promise<{ program: GeneratedProgram; usedFallback: boolean; note?: string }> {
  const baseline = buildOfflineProgram(profile, inventory, customExercises);
  const key = getKey();
  if (!key || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return {
      program: baseline,
      usedFallback: true,
      note: 'Собрано мгновенно офлайн под твой профиль и инвентарь.',
    };
  }

  const bg = analyzeAthleticBackground(profile);
  const all = getAllExercises(customExercises);
  const compatibleRaw = all.filter((ex) => isExerciseCompatibleWithInventory(ex, inventory));
  const safeCompatible = compatibleRaw.filter(
    (ex) => !checkExerciseJointSafety(ex, bg.sensitiveJoints).avoid,
  );
  const compatible = safeCompatible.length >= 15 ? safeCompatible : compatibleRaw;
  const compatibleIds = new Set(compatible.map((e) => e.id));
  const byId = new Map(compatible.map((e) => [e.id, e]));

  const catalogLines = compatible
    .slice(0, 65)
    .map((e) => `${e.id} | ${e.name} | ${e.muscleGroup} | ${e.equipment}`)
    .join('\n');

  const inventoryLines = inventory
    .map(
      (i) =>
        `- ${i.name} (${i.category}${i.weightKg ? `, ${i.weightKg} кг` : ''}${
          i.isAdjustable && i.maxWeightKg ? `, до ${i.maxWeightKg} кг` : ''
        }, ${i.quantity} шт)`,
    )
    .join('\n');

  const goalMeta = FITNESS_GOAL_META[profile.goal];
  const ageSafety =
    profile.age < 18
      ? 'ВАЖНО: пользователю меньше 18 лет — строго безопасная нагрузка с акцентом на технику, умеренный диапазон 8–15 повторений, БЕЗ предельных 1ПМ-проходок и осевой перегрузки.'
      : 'Используй научно обоснованный недельный объём 10–16 подходов на крупные группы.';

  const backgroundBlock = bg.hasBackground
    ? `\n- Прошлый/текущий спортивный опыт и особенности тела (ОБЯЗАТЕЛЬНО УЧТИ В ПРОГРАММЕ): ${bg.promptSummary}${
        bg.programInsights.length > 0
          ? `\n  Требуемые акценты: ${bg.programInsights.join(' ')}`
          : ''
      }`
    : '';

  const prompt = `Ты — опытный спортивный физиолог и персональный тренер.
Составь персональный недельный план тренировок на ${baseline.days.length} дн/нед под пользователя:
- Цель: ${goalMeta.label} (${profile.goal})
- Возраст: ${profile.age} лет, Рост: ${profile.heightCm} см, Вес: ${currentWeightKg} кг, Уровень: ${profile.experienceLevel}
- ${ageSafety}${backgroundBlock}
- Реальный инвентарь:
${inventoryLines}

ДОСТУПНЫЕ УПРАЖНЕНИЯ (выбирай exerciseIds СТРОГО из этих ID):
${catalogLines}

Дни программы, для которых нужно подобрать по 5 упражнений (workoutId строго из: ${baseline.days
    .map((d) => d.workoutId)
    .join(', ')}):
Верни СТРОГО валидный JSON (без пояснений вне JSON) вида:
{
  "summary": "Короткое резюме программы (до 140 символов на русском)",
  "days": [
    {
      "workoutId": "upper1",
      "title": "Короткое название дня",
      "subtitle": "Целевые мышцы",
      "exerciseIds": ["id1", "id2", "id3", "id4", "id5"]
    }
  ]
}`;

  const callGemini = async (withSearch: boolean) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 22000);
    try {
      const body: Record<string, unknown> = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: withSearch
          ? { temperature: 0.25 }
          : { temperature: 0.25, responseMimeType: 'application/json' },
      };
      if (withSearch) {
        body.tools = [{ google_search: {} }];
      }
      const resp = await fetch(GEMINI_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = (await resp.json()) as {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
      };
      return parseJsonBlock(extractText(json));
    } finally {
      window.clearTimeout(timer);
    }
  };

  try {
    let parsed: Record<string, unknown>;
    try {
      parsed = await callGemini(true);
    } catch {
      parsed = await callGemini(false);
    }

    const rawDays = Array.isArray(parsed.days) ? parsed.days : [];
    const mergedDays = baseline.days.map((baseDay) => {
      const aiDay = rawDays.find((d): d is Record<string, unknown> =>
        Boolean(
          d &&
            typeof d === 'object' &&
            (d as Record<string, unknown>).workoutId === baseDay.workoutId,
        ),
      );
      if (!aiDay || !Array.isArray(aiDay.exerciseIds)) return baseDay;

      const validIds: string[] = [];
      for (const rawId of aiDay.exerciseIds) {
        if (typeof rawId === 'string' && compatibleIds.has(rawId) && !validIds.includes(rawId)) {
          validIds.push(rawId);
        }
      }
      // Дополняем до нужной длины из офлайн-плана, если ИИ прислал меньше
      for (const fallbackId of baseDay.exerciseIds) {
        if (validIds.length >= 5) break;
        if (!validIds.includes(fallbackId)) validIds.push(fallbackId);
      }

      const targetLoadMap: Record<string, string> = {};
      for (const id of validIds) {
        const ex = byId.get(id);
        if (ex) targetLoadMap[id] = suggestLoadLabelFromInventory(ex, inventory);
      }

      return {
        ...baseDay,
        title:
          typeof aiDay.title === 'string' && aiDay.title.trim()
            ? aiDay.title.trim().slice(0, 42)
            : baseDay.title,
        subtitle:
          typeof aiDay.subtitle === 'string' && aiDay.subtitle.trim()
            ? aiDay.subtitle.trim().slice(0, 64)
            : baseDay.subtitle,
        exerciseIds: validIds.slice(0, 5),
        targetLoadMap,
      };
    });

    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 180)
        : baseline.summary;

    return {
      program: {
        ...baseline,
        id: `prog-ai-${Date.now()}`,
        source: 'ai',
        summary,
        backgroundAdaptations: bg.programInsights,
        days: mergedDays,
      },
      usedFallback: false,
    };
  } catch {
    return {
      program: baseline,
      usedFallback: true,
      note: 'ИИ временно недоступен — собран точный офлайн-план под твой инвентарь.',
    };
  }
}
