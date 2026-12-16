import type { AppState, EquipmentCategory, FitnessGoal } from '../types/app';
import { getLatestWeightKg } from './autoNorms';

export interface GearRecommendation {
  id: string;
  priority: 'top' | 'next';
  priorityLabel: string;
  title: string;
  recommendedSpec: string;
  why: string;
  unlocks: string[];
}

function hasCategory(state: AppState, cat: EquipmentCategory): boolean {
  return state.equipmentInventory.some((i) => i.category === cat);
}

function maxCategoryWeight(state: AppState, cat: EquipmentCategory): number {
  return state.equipmentInventory
    .filter((i) => i.category === cat)
    .reduce((m, i) => Math.max(m, i.maxWeightKg ?? i.weightKg ?? 0), 0);
}

function hasPairDumbbells(state: AppState): boolean {
  const list = state.equipmentInventory.filter((i) => i.category === 'dumbbell');
  return list.some((i) => i.quantity === 2) || list.length >= 2;
}

/**
 * Советник инвентаря (v5.0):
 * анализирует цель, текущий инвентарь и слабые места в покрытии мышечных групп
 * и выдаёт 2–3 самых выгодных покупки по приоритету.
 */
export function computeGearRecommendations(state: AppState): GearRecommendation[] {
  const goal: FitnessGoal = state.profile.goal ?? 'tone';
  const weightKg = getLatestWeightKg(state.weightEntries, state.profile.startWeightKg);
  const hasPullup = hasCategory(state, 'pullup_bar');
  const hasPairDb = hasPairDumbbells(state);
  const maxDbKg = maxCategoryWeight(state, 'dumbbell');
  const maxBbKg = maxCategoryWeight(state, 'barbell');
  const hasBands = hasCategory(state, 'bands');
  const hasBench = hasCategory(state, 'bench');
  const hasDipBars = hasCategory(state, 'dip_bars');

  const recs: GearRecommendation[] = [];

  // 1. Пара разборных гантелей — главный мультипликатор прогресса дома
  const idealDbTarget =
    goal === 'strength' || goal === 'bulk'
      ? Math.max(12, Math.round((weightKg * 0.22) / 2) * 2)
      : Math.max(10, Math.round((weightKg * 0.16) / 2) * 2);

  if (!hasPairDb || maxDbKg < idealDbTarget - 2) {
    recs.push({
      id: 'adjustable-dumbbells',
      priority: 'top',
      priorityLabel: 'Лучшая покупка сейчас',
      title: hasPairDb ? 'Дополнительные блины к гантелям' : 'Пара разборных гантелей',
      recommendedSpec: hasPairDb
        ? `Довести вес до 2×${idealDbTarget} кг (шаг 1–2 кг)`
        : `2×${idealDbTarget} кг с шагом 1–2 кг`,
      why:
        maxDbKg > 0
          ? `Сейчас максимум на гантели ${maxDbKg} кг — разборная пара даст плавный рост веса в жимах, выпадах и плечах.`
          : 'Закрывает 80% всех домашних упражнений на верх и низ тела с точным шагом прогрессии.',
      unlocks: ['Жим гантелей лёжа', 'Болгарские выпады с парой', 'Тяга и махи с плавным шагом'],
    });
  }

  // 2. Турник — единственный честный вертикальный тяговый паттерн для широчайших
  if (!hasPullup) {
    recs.push({
      id: 'pullup-bar',
      priority: recs.length === 0 ? 'top' : 'next',
      priorityLabel: recs.length === 0 ? 'Лучшая покупка сейчас' : 'Сильный апгрейд спины',
      title: 'Турник (в проём или настенный)',
      recommendedSpec: 'Хват широкий + нейтральный, нагрузка от 120 кг',
      why: 'Закрывает вертикальную тягу — лучшую нагрузку для ширины спины, бицепса и осанки.',
      unlocks: ['Подтягивания прямым/обратным хватом', 'Подъёмы ног в висе', 'Австралийские тяги'],
    });
  }

  // 3. Резинки/ленты — доступный способ проработать заднюю дельту, подтягивания и разминку
  if (!hasBands) {
    recs.push({
      id: 'resistance-bands',
      priority: recs.length === 0 ? 'top' : 'next',
      priorityLabel: recs.length === 0 ? 'Лучшая покупка сейчас' : 'Бюджетный апгрейд',
      title: 'Набор фитнес-резинок (петли)',
      recommendedSpec: '2–3 ленты сопротивлением 10–35 кг',
      why: 'Добавляет тягу к лицу для здоровья плеч, усложняет отжимания и помогает в подтягиваниях.',
      unlocks: ['Тяга к лицу (задние дельты)', 'Отжимания с резиной', 'Разведение рук и разминка'],
    });
  }

  // 4. Блины к мини-штанге для целей силы/массы
  if (hasCategory(state, 'barbell') && maxBbKg > 0 && maxBbKg < Math.round(weightKg * 0.45)) {
    recs.push({
      id: 'barbell-plates',
      priority: recs.length === 0 ? 'top' : 'next',
      priorityLabel: recs.length === 0 ? 'Лучшая покупка сейчас' : 'На следующий этап',
      title: 'Дополнительные блины к штанге',
      recommendedSpec: `Ещё +6…10 кг (блины по 1,25 и 2,5 кг)`,
      why: `Для цели «${goal === 'strength' ? 'Сила' : 'Прогрессия'}» при весе тела ${weightKg} кг текущие ${maxBbKg} кг скоро станут лёгкими в тягах и приседах.`,
      unlocks: ['Румынская тяга с запасом', 'Фронтальный присед', 'Тяга штанги в наклоне'],
    });
  }

  // 5. Складная скамья или брусья (если уже есть база)
  if (!hasBench && recs.length < 3) {
    recs.push({
      id: 'folding-bench',
      priority: 'next',
      priorityLabel: 'На следующий этап',
      title: 'Складная скамья с наклоном',
      recommendedSpec: 'Регулировка спинки 0° / 30° / 45° / 80°',
      why: 'Убирает ограничение амплитуды пола в жимах и даёт полноценный верх груди и упор для тяг.',
      unlocks: ['Жим под углом 30°', 'Тяга с упором грудью', 'Французский жим в полной амплитуде'],
    });
  } else if (!hasDipBars && recs.length < 3) {
    recs.push({
      id: 'dip-bars',
      priority: 'next',
      priorityLabel: 'На следующий этап',
      title: 'Напольные брусья / упоры',
      recommendedSpec: 'Устойчивые параллельные брусья или высокие упоры',
      why: 'Дают глубокую амплитуду отжиманий без боли в запястьях и лучшую базу на грудь и трицепс.',
      unlocks: ['Отжимания на брусьях', 'Глубокие отжимания на упорах', 'Уголок L-sit на пресс'],
    });
  }

  return recs.slice(0, 3);
}
