import { getAllExercises } from '../data/exercises';
import { WORKOUT_PLANS } from '../data/workouts';
import type {
  EquipmentCategory,
  EquipmentItem,
  Exercise,
  GeneratedProgram,
  GeneratedProgramDay,
  MuscleGroup,
  UserProfile,
  WorkoutId,
} from '../types/app';
import {
  analyzeAthleticBackground,
  checkExerciseJointSafety,
  type SensitiveJointFlags,
} from './athleticBackgroundEngine';
import { FITNESS_GOAL_META } from './autoNorms';

export const EQUIPMENT_CATEGORY_LABELS: Record<EquipmentCategory, string> = {
  dumbbell: 'Гантели',
  barbell: 'Штанга / мини-штанга',
  kettlebell: 'Гиря',
  pullup_bar: 'Турник',
  dip_bars: 'Брусья',
  bands: 'Резинки / эспандер',
  bench: 'Скамья / диван / стул',
  backpack: 'Рюкзак с весом',
  bodyweight: 'Свой вес',
  other: 'Другое',
};

export const EQUIPMENT_CATEGORY_ORDER: EquipmentCategory[] = [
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

function getInventoryCapabilities(inventory: EquipmentItem[]) {
  const cats = new Set<EquipmentCategory>(inventory.map((i) => i.category));
  const dumbbells = inventory.filter((i) => i.category === 'dumbbell');
  const barbells = inventory.filter((i) => i.category === 'barbell');
  const kettlebells = inventory.filter((i) => i.category === 'kettlebell');
  const backpacks = inventory.filter((i) => i.category === 'backpack');

  const maxWeightOf = (list: EquipmentItem[]) =>
    list.reduce((m, it) => Math.max(m, it.maxWeightKg ?? it.weightKg ?? 0), 0);

  return {
    hasDumbbell: cats.has('dumbbell') || cats.has('kettlebell'),
    hasBarbell: cats.has('barbell'),
    hasKettlebell: cats.has('kettlebell'),
    hasPullupBar: cats.has('pullup_bar'),
    hasDipBars: cats.has('dip_bars'),
    hasBands: cats.has('bands'),
    hasBench: cats.has('bench'),
    hasBackpack: cats.has('backpack'),
    maxDumbbellKg: Math.max(maxWeightOf(dumbbells), maxWeightOf(kettlebells)),
    maxBarbellKg: maxWeightOf(barbells),
    maxBackpackKg: maxWeightOf(backpacks),
    hasPairDumbbells: dumbbells.some((d) => d.quantity === 2) || dumbbells.length >= 2,
  };
}

/**
 * Проверяет, можно ли честно выполнить упражнение с текущим инвентарём пользователя.
 * Упражнения с собственным весом доступны всегда.
 */
export function isExerciseCompatibleWithInventory(
  exercise: Exercise,
  inventory: EquipmentItem[],
): boolean {
  const caps = getInventoryCapabilities(inventory);
  const eq = exercise.equipment.toLowerCase();

  // Чистый свой вес / стена / полотенце доступны всегда
  if (
    (eq.includes('свой вес') || eq.includes('стена') || eq.includes('полотенце')) &&
    !eq.includes('диван') &&
    !eq.includes('стул') &&
    !eq.includes('рюкзак') &&
    !eq.includes('штанга') &&
    !eq.includes('гантел')
  ) {
    return true;
  }

  const needsBarbell = eq.includes('штанга') || eq.includes('гриф');
  const needsDumbbell = eq.includes('гантел') || eq.includes('блин');
  const needsBackpack = eq.includes('рюкзак');
  const needsBench = eq.includes('диван') || eq.includes('стул') || eq.includes('скамь');
  const needsPullup = eq.includes('турник');
  const needsDips = eq.includes('брусь');
  const needsBands = eq.includes('резин') || eq.includes('эспандер');

  // Если написано «Мини-штанга или гантель» — достаточно одного из них
  if (needsBarbell && needsDumbbell && eq.includes('или')) {
    if (!caps.hasBarbell && !caps.hasDumbbell) return false;
  } else {
    if (needsBarbell && !caps.hasBarbell) return false;
    if (needsDumbbell && !caps.hasDumbbell && !caps.hasBarbell) return false;
  }

  if (needsBackpack && !caps.hasBackpack) return false;
  if (needsBench && !caps.hasBench) return false;
  if (needsPullup && !caps.hasPullupBar) return false;
  if (needsDips && !caps.hasDipBars) return false;
  if (needsBands && !caps.hasBands) return false;

  return true;
}

/** Подбирает человеческую подпись рабочего веса для упражнения на основе реального инвентаря */
export function suggestLoadLabelFromInventory(
  exercise: Exercise,
  inventory: EquipmentItem[],
): string {
  const caps = getInventoryCapabilities(inventory);
  const eq = exercise.equipment.toLowerCase();

  if (eq.includes('штанга') && caps.maxBarbellKg > 0) {
    return `Штанга ${caps.maxBarbellKg} кг`;
  }
  if ((eq.includes('гантел') || eq.includes('блин')) && caps.maxDumbbellKg > 0) {
    return caps.hasPairDumbbells && !/одной рукой|one-arm/i.test(exercise.name)
      ? `2×${caps.maxDumbbellKg} кг`
      : `Гантель ${caps.maxDumbbellKg} кг`;
  }
  if (eq.includes('рюкзак') && caps.maxBackpackKg > 0) {
    return `Рюкзак +${caps.maxBackpackKg} кг`;
  }
  return exercise.defaultLoad;
}

/** Возвращает доступные шаги весов вверх/вниз из реального инвентаря пользователя */
export function getInventoryWeightStepsKg(
  exercise: Exercise,
  inventory: EquipmentItem[],
): number[] {
  const eq = exercise.equipment.toLowerCase();
  const weights = new Set<number>();

  for (const item of inventory) {
    const matchesBarbell = item.category === 'barbell' && eq.includes('штанга');
    const matchesDumbbell =
      (item.category === 'dumbbell' || item.category === 'kettlebell') &&
      (eq.includes('гантел') || eq.includes('блин') || eq.includes('свой вес'));
    const matchesBackpack =
      item.category === 'backpack' && (eq.includes('рюкзак') || eq.includes('свой вес'));

    if (!matchesBarbell && !matchesDumbbell && !matchesBackpack) continue;

    if (
      item.isAdjustable &&
      item.minWeightKg &&
      item.maxWeightKg &&
      item.maxWeightKg > item.minWeightKg
    ) {
      const step = item.maxWeightKg - item.minWeightKg <= 6 ? 1 : 2;
      for (let w = item.minWeightKg; w <= item.maxWeightKg + 0.01; w += step) {
        weights.add(Math.round(w * 2) / 2);
      }
      weights.add(item.maxWeightKg);
    } else if (item.weightKg) {
      weights.add(item.weightKg);
    }
  }

  return [...weights].sort((a, b) => a - b);
}

/**
 * Подбирает 3 лучших биомеханических аналога на ту же целевую мышцу
 * строго из текущего инвентаря (для 1-тап замены на сегодня и умной регрессии).
 */
export function getBestInventorySwapAlternatives(
  exercise: Exercise,
  inventory: EquipmentItem[],
  customExercises: Exercise[],
  excludeIds: string[] = [],
  limit = 3,
  sensitiveJoints?: SensitiveJointFlags,
): Exercise[] {
  const excludeSet = new Set([exercise.id, ...excludeIds]);
  const all = getAllExercises(customExercises);

  const rawCandidates = all.filter(
    (ex) =>
      !excludeSet.has(ex.id) &&
      ex.muscleGroup === exercise.muscleGroup &&
      Boolean(ex.isTimed) === Boolean(exercise.isTimed) &&
      isExerciseCompatibleWithInventory(ex, inventory),
  );

  // Если указаны чувствительные суставы — отсеиваем травмоопасные варианты, когда есть безопасные аналоги
  const safeOnly = sensitiveJoints
    ? rawCandidates.filter((ex) => !checkExerciseJointSafety(ex, sensitiveJoints).avoid)
    : rawCandidates;
  const candidates = safeOnly.length > 0 ? safeOnly : rawCandidates;

  // Сортируем: приоритет безопасным, с тем же типом движения и с реальным инвентарём
  candidates.sort((a, b) => {
    const aPenalty = sensitiveJoints ? checkExerciseJointSafety(a, sensitiveJoints).penalty : 0;
    const bPenalty = sensitiveJoints ? checkExerciseJointSafety(b, sensitiveJoints).penalty : 0;
    const aSameDiagram = a.diagram === exercise.diagram ? -2 : 0;
    const bSameDiagram = b.diagram === exercise.diagram ? -2 : 0;
    const aLoaded = a.equipment.toLowerCase().includes('свой вес') ? 1 : 0;
    const bLoaded = b.equipment.toLowerCase().includes('свой вес') ? 1 : 0;
    return aPenalty + aSameDiagram + aLoaded - (bPenalty + bSameDiagram + bLoaded);
  });

  return candidates.slice(0, limit);
}

const DAY_TEMPLATES: Record<
  number,
  {
    workoutId: WorkoutId;
    weekdayIndex: number;
    title: string;
    subtitle: string;
    groups: MuscleGroup[];
  }[]
> = {
  2: [
    {
      workoutId: 'upper1',
      weekdayIndex: 1,
      title: 'Всё тело А',
      subtitle: 'Грудь, спина, ноги, плечи, кор',
      groups: ['chest', 'back', 'legs', 'shoulders', 'core'],
    },
    {
      workoutId: 'lower1',
      weekdayIndex: 4,
      title: 'Всё тело Б',
      subtitle: 'Ноги, спина, грудь, руки, кор',
      groups: ['legs', 'back', 'chest', 'biceps', 'core'],
    },
  ],
  3: [
    {
      workoutId: 'upper1',
      weekdayIndex: 1,
      title: 'Верх тела',
      subtitle: 'Грудь, спина, плечи, бицепс, трицепс',
      groups: ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
    },
    {
      workoutId: 'lower1',
      weekdayIndex: 3,
      title: 'Низ тела и кор',
      subtitle: 'Квадрицепсы, заднее бедро, икры, пресс',
      groups: ['legs', 'legs', 'legs', 'core', 'core'],
    },
    {
      workoutId: 'upper2',
      weekdayIndex: 5,
      title: 'Всё тело + баланс',
      subtitle: 'Грудь, спина, ноги, плечи, пресс',
      groups: ['chest', 'back', 'legs', 'shoulders', 'core'],
    },
  ],
  4: [
    {
      workoutId: 'upper1',
      weekdayIndex: 1,
      title: 'Верх 1',
      subtitle: 'Грудь, спина, плечи, бицепс',
      groups: ['chest', 'back', 'shoulders', 'chest', 'biceps'],
    },
    {
      workoutId: 'lower1',
      weekdayIndex: 2,
      title: 'Низ 1 и кор',
      subtitle: 'Ноги, ягодицы, икры, планка',
      groups: ['legs', 'legs', 'legs', 'legs', 'core'],
    },
    {
      workoutId: 'upper2',
      weekdayIndex: 4,
      title: 'Верх 2',
      subtitle: 'Жимы, спина, плечи, трицепс',
      groups: ['chest', 'back', 'triceps', 'shoulders', 'triceps'],
    },
    {
      workoutId: 'lower2',
      weekdayIndex: 5,
      title: 'Низ 2 и пресс',
      subtitle: 'Заднее бедро, выпады, кор',
      groups: ['legs', 'legs', 'legs', 'core', 'core'],
    },
  ],
  5: [
    {
      workoutId: 'upper1',
      weekdayIndex: 1,
      title: 'Верх (жимы + спина)',
      subtitle: 'Грудь, спина, плечи, бицепс',
      groups: ['chest', 'back', 'shoulders', 'chest', 'biceps'],
    },
    {
      workoutId: 'lower1',
      weekdayIndex: 2,
      title: 'Низ (квадры + кор)',
      subtitle: 'Приседания, выпады, икры, планка',
      groups: ['legs', 'legs', 'legs', 'legs', 'core'],
    },
    {
      workoutId: 'upper2',
      weekdayIndex: 4,
      title: 'Верх (акцент на плечи и руки)',
      subtitle: 'Спина, грудь, плечи, трицепс',
      groups: ['chest', 'back', 'triceps', 'shoulders', 'triceps'],
    },
    {
      workoutId: 'lower2',
      weekdayIndex: 5,
      title: 'Низ (задняя цепь + пресс)',
      subtitle: 'Ягодицы, бицепс бедра, кор',
      groups: ['legs', 'legs', 'legs', 'core', 'core'],
    },
    {
      workoutId: 'bonus',
      weekdayIndex: 6,
      title: 'Тонус и отстающие зоны',
      subtitle: 'Плечи, руки, осанка, пресс',
      groups: ['shoulders', 'biceps', 'triceps', 'back', 'core'],
    },
  ],
  6: [
    {
      workoutId: 'upper1',
      weekdayIndex: 1,
      title: 'Верх 1',
      subtitle: 'Грудь, спина, плечи, бицепс',
      groups: ['chest', 'back', 'shoulders', 'chest', 'biceps'],
    },
    {
      workoutId: 'lower1',
      weekdayIndex: 2,
      title: 'Низ 1',
      subtitle: 'Ноги, икры, кор',
      groups: ['legs', 'legs', 'legs', 'legs', 'core'],
    },
    {
      workoutId: 'upper2',
      weekdayIndex: 4,
      title: 'Верх 2',
      subtitle: 'Спина, грудь, трицепс, плечи',
      groups: ['chest', 'back', 'triceps', 'shoulders', 'triceps'],
    },
    {
      workoutId: 'lower2',
      weekdayIndex: 5,
      title: 'Низ 2',
      subtitle: 'Задняя цепь, выпады, пресс',
      groups: ['legs', 'legs', 'legs', 'core', 'core'],
    },
    {
      workoutId: 'bonus',
      weekdayIndex: 6,
      title: 'Субботний фокус',
      subtitle: 'Плечи, руки, верх спины',
      groups: ['shoulders', 'biceps', 'triceps', 'back', 'core'],
    },
  ],
};

/**
 * Мгновенный 100% офлайн-конструктор персональной программы:
 * — строго использует только упражнения, совместимые с реальным equipmentInventory;
 * — подбирает объём и повторения под цель (bulk/recomp/strength/cut/tone), уровень и возраст (age < 18 — безопасный режим без 1ПМ).
 */
export function buildOfflineProgram(
  profile: UserProfile,
  inventory: EquipmentItem[],
  customExercises: Exercise[] = [],
): GeneratedProgram {
  const daysCount = Math.max(2, Math.min(6, Math.round(profile.workoutsPerWeek)));
  const templates = DAY_TEMPLATES[daysCount] ?? DAY_TEMPLATES[4];
  const all = getAllExercises(customExercises);
  const compatible = all.filter((ex) => isExerciseCompatibleWithInventory(ex, inventory));
  const goalMeta = FITNESS_GOAL_META[profile.goal];
  const isTeen = profile.age < 18;
  const bg = analyzeAthleticBackground(profile);

  const rawBaseSets =
    profile.experienceLevel === 'beginner' ? 3 : profile.experienceLevel === 'intermediate' ? 3 : 4;
  // При возврате после долгого перерыва или активной мышечной памяти не завышаем стартовый объём > 3 подходов
  const baseSetsForLevel = bg.muscleMemoryActive || bg.gentleReturnSuggested ? 3 : rawBaseSets;
  // Для подростков (< 18) даже при цели «Сила» держим безопасный коридор 8–12 без экстремальных проходок
  const targetRepRange = isTeen && profile.goal === 'strength' ? '8–12' : goalMeta.repRangeLabel;

  const scoreCandidate = (ex: Exercise, group: MuscleGroup, slotIdx: number): number => {
    const safety = checkExerciseJointSafety(ex, bg.sensitiveJoints);
    let score = safety.penalty;
    // Приоритет реальному инвентарю, если он есть
    if (ex.equipment.toLowerCase().includes('свой вес')) score += 6;
    // При беговом/игровом спорте или чувствительных коленях — приоритет задней цепи и ягодицам в ногах
    if (group === 'legs' && bg.posteriorChainPriority) {
      if (ex.diagram === 'rdl' || ex.diagram === 'glute-bridge') {
        score -= slotIdx <= 1 ? 18 : 10;
      }
      if (/присед.*своим весом|воздушн/i.test(ex.name)) {
        score += 14;
      }
    }
    // Приоритет профилактике спины/задних дельт при плавании/единоборствах
    if (bg.rotatorCuffPriority && (group === 'shoulders' || group === 'back')) {
      if (/задн|тяга|развед|лопат|лицу/i.test(ex.name)) {
        score -= 8;
      }
    }
    return score;
  };

  const days: GeneratedProgramDay[] = templates.map((tpl) => {
    const basePlan = WORKOUT_PLANS[tpl.workoutId];
    // Адаптируем раскладку групп под спортивный фон (например, у футболиста — акцент на верх + заднюю цепь)
    const adaptedGroups: MuscleGroup[] = [...tpl.groups];
    let adaptedSubtitle = tpl.subtitle;

    if (bg.upperBodyEmphasis) {
      if (tpl.workoutId === 'lower1' && adaptedGroups.filter((g) => g === 'legs').length >= 4) {
        adaptedGroups[3] = 'back';
        adaptedSubtitle = 'Силовые ноги, задняя цепь + верх спины и кор';
      } else if (tpl.workoutId === 'lower2') {
        adaptedGroups[2] = 'shoulders';
        adaptedSubtitle = 'Задняя цепь, ягодицы, плечи и кор';
      } else if (tpl.workoutId === 'bonus') {
        adaptedSubtitle = 'Подтягиваем верх: плечи, спина, грудь и руки';
      }
    } else if (bg.lowerBodyEmphasis) {
      if (tpl.workoutId === 'upper2' && adaptedGroups[4] === 'triceps') {
        adaptedGroups[4] = 'legs';
        adaptedSubtitle = 'Сбалансированный верх + доп. база на ноги';
      }
    }

    const pickedIds: string[] = [];
    const targetSetsMap: Record<string, number> = {};
    const targetRepsMap: Record<string, string> = {};
    const targetLoadMap: Record<string, string> = {};

    adaptedGroups.forEach((group, slotIdx) => {
      // 1. Штатное упражнение из WORKOUT_PLANS берём только если оно безопасно для суставов и не противоречит акценту
      const defaultId = basePlan?.exerciseIds[slotIdx];
      const defaultEx = defaultId
        ? compatible.find(
            (e) =>
              e.id === defaultId &&
              e.muscleGroup === group &&
              !pickedIds.includes(e.id) &&
              !checkExerciseJointSafety(e, bg.sensitiveJoints).avoid,
          )
        : undefined;

      // Если для футбола/коленей в 1-й слот ног просится задняя цепь — перевыбираем из пула с учётом приоритета
      const preferRearChainOverride =
        group === 'legs' &&
        bg.posteriorChainPriority &&
        slotIdx === 0 &&
        defaultEx &&
        defaultEx.diagram !== 'rdl' &&
        defaultEx.diagram !== 'glute-bridge' &&
        bg.sensitiveJoints.knees;

      let chosen = preferRearChainOverride ? undefined : defaultEx;
      if (!chosen) {
        const pool = compatible.filter((e) => e.muscleGroup === group && !pickedIds.includes(e.id));
        const safePool = pool.filter((e) => !checkExerciseJointSafety(e, bg.sensitiveJoints).avoid);
        const workingPool = safePool.length > 0 ? safePool : pool;
        workingPool.sort(
          (a, b) => scoreCandidate(a, group, slotIdx) - scoreCandidate(b, group, slotIdx),
        );
        chosen = workingPool[0];
      }
      if (!chosen) {
        chosen = compatible.find((e) => !pickedIds.includes(e.id));
      }

      if (chosen) {
        pickedIds.push(chosen.id);
        const setsForSlot =
          bg.muscleMemoryActive || bg.gentleReturnSuggested
            ? 3
            : slotIdx === 0
              ? Math.min(4, baseSetsForLevel + (profile.goal === 'bulk' ? 1 : 0))
              : baseSetsForLevel;
        targetSetsMap[chosen.id] = setsForSlot;
        targetRepsMap[chosen.id] = chosen.isTimed ? chosen.repsLabel : targetRepRange;
        targetLoadMap[chosen.id] = suggestLoadLabelFromInventory(chosen, inventory);
      }
    });

    return {
      weekdayIndex: tpl.weekdayIndex,
      workoutId: tpl.workoutId,
      title: tpl.title,
      subtitle: adaptedSubtitle,
      exerciseIds: pickedIds,
      targetSetsMap,
      targetRepsMap,
      targetLoadMap,
    };
  });

  const gearSummary =
    inventory.length > 0
      ? inventory
          .filter((i) => i.category !== 'bodyweight')
          .slice(0, 3)
          .map((i) => (i.weightKg ? `${i.name} (${i.weightKg} кг)` : i.name))
          .join(', ') || 'только свой вес'
      : 'только свой вес';

  return {
    id: `prog-offline-${Date.now()}`,
    createdAt: new Date().toISOString(),
    source: 'offline',
    goal: profile.goal,
    workoutsPerWeek: daysCount,
    summary: `${goalMeta.label} · ${daysCount} дн/нед · инвентарь: ${gearSummary}${
      bg.summaryBadge ? ` · ${bg.summaryBadge}` : ''
    }${isTeen ? ' · безопасный объём и техника' : ''}`,
    backgroundAdaptations: bg.programInsights,
    days,
  };
}
