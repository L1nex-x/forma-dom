import type { MuscleGroup } from '../types/app';

export interface ExerciseProgressionChain {
  id: string;
  group: MuscleGroup;
  label: string;
  /** От базового к самому сложному варианту */
  steps: string[];
}

export interface ExerciseTierInfo {
  chain: ExerciseProgressionChain;
  index: number;
  total: number;
  /** 1-based уровень в цепочке */
  tierLevel: number;
  prevExerciseId: string | null;
  nextExerciseId: string | null;
}

/**
 * Граф ступеней сложности по всем 7 мышечным группам домашней базы (85 упражнений).
 * Когда упражнение освоено на потолке повторений и отягощения, движок предлагает
 * 1-тап переход на следующую ступень с сохранением всей истории.
 */
export const EXERCISE_PROGRESSION_CHAINS: ExerciseProgressionChain[] = [
  // ==================== ГРУДЬ ====================
  {
    id: 'chest-pushups',
    group: 'chest',
    label: 'Отжимания',
    steps: [
      'incline-pushups',
      'pushups-mid',
      'paused-pushups',
      'decline-pushups',
      'backpack-pushups',
      'archer-pushups',
    ],
  },
  {
    id: 'chest-press',
    group: 'chest',
    label: 'Жим на полу',
    steps: ['floor-press', 'one-arm-floor-press'],
  },
  {
    id: 'chest-isolation',
    group: 'chest',
    label: 'Растяжка и акцент груди',
    steps: ['wide-pushups', 'dumbbell-floor-fly', 'svend-press', 'dumbbell-pullover'],
  },

  // ==================== СПИНА ====================
  {
    id: 'back-barbell-row',
    group: 'back',
    label: 'Тяга в наклоне',
    steps: [
      'underhand-barbell-row',
      'barbell-row',
      'paused-barbell-row',
      'pendlay-row',
      'backpack-row',
    ],
  },
  {
    id: 'back-one-arm',
    group: 'back',
    label: 'Тяга одной рукой',
    steps: ['one-arm-row', 'backpack-one-arm-row'],
  },
  {
    id: 'back-posture',
    group: 'back',
    label: 'Верх спины и осанка',
    steps: [
      'superman-hold',
      'reverse-snow-angels',
      'prone-ytw',
      'barbell-shrugs',
      'towel-isometric-row',
    ],
  },

  // ==================== ПЛЕЧИ ====================
  {
    id: 'shoulders-press',
    group: 'shoulders',
    label: 'Жим вверх',
    steps: ['one-arm-press', 'arnold-press-one-arm', 'overhead-press', 'z-press-barbell'],
  },
  {
    id: 'shoulders-pike',
    group: 'shoulders',
    label: 'Отжимания домиком',
    steps: ['pike-pushups', 'elevated-pike-pushups'],
  },
  {
    id: 'shoulders-delts',
    group: 'shoulders',
    label: 'Средняя и задняя дельта',
    steps: [
      'front-raise-plate',
      'lateral-raise',
      'leaning-lateral-raise',
      'one-arm-upright-row',
      'bonus-upright',
      'rear-delt-fly',
    ],
  },

  // ==================== БИЦЕПС ====================
  {
    id: 'biceps-curls',
    group: 'biceps',
    label: 'Сгибания на бицепс',
    steps: [
      'concentration-curl',
      'hammer-curl',
      'paused-one-arm-curl',
      'bicep-curl',
      'reverse-barbell-curl',
      'barbell-curl-21',
    ],
  },
  {
    id: 'biceps-forearms',
    group: 'biceps',
    label: 'Хват и предплечья',
    steps: ['wrist-curl-seated', 'reverse-wrist-curl', 'isometric-barbell-hold'],
  },

  // ==================== ТРИЦЕПС ====================
  {
    id: 'triceps-push',
    group: 'triceps',
    label: 'Жимы и отжимания на трицепс',
    steps: ['bonus-dips', 'weighted-bench-dips', 'narrow-pushups', 'diamond-pushups'],
  },
  {
    id: 'triceps-ext',
    group: 'triceps',
    label: 'Разгибания на трицепс',
    steps: [
      'tricep-kickback',
      'one-arm-overhead-ext',
      'french-press',
      'floor-skullcrusher',
      'close-grip-floor-press',
    ],
  },

  // ==================== НОГИ И ЯГОДИЦЫ ====================
  {
    id: 'legs-squat',
    group: 'legs',
    label: 'Приседания',
    steps: ['goblet-squat', 'sumo-squat', 'front-squat', 'paused-front-squat'],
  },
  {
    id: 'legs-unilateral',
    group: 'legs',
    label: 'Выпады и одна нога',
    steps: ['forward-lunge', 'reverse-lunge', 'split-squat', 'step-ups-chair', 'bulgarian-split'],
  },
  {
    id: 'legs-hinge',
    group: 'legs',
    label: 'Ягодицы и задняя поверхность',
    steps: ['glute-bridge', 'single-leg-bridge', 'rdl-tue', 'rdl-slow', 'single-leg-rdl'],
  },
  {
    id: 'legs-calves',
    group: 'legs',
    label: 'Икры и выносливость',
    steps: ['calf-raise', 'single-leg-calf-raise', 'wall-sit'],
  },

  // ==================== КОР И ПРЕСС ====================
  {
    id: 'core-plank',
    group: 'core',
    label: 'Стабилизация и планки',
    steps: ['plank-tue', 'plank-shoulder-taps', 'plank-up-downs', 'hollow-body-hold'],
  },
  {
    id: 'core-abs',
    group: 'core',
    label: 'Прямая мышца пресса',
    steps: ['dead-bug', 'crunches', 'slow-bicycle-crunch', 'leg-raises', 'v-ups'],
  },
  {
    id: 'core-obliques',
    group: 'core',
    label: 'Косые и динамика кора',
    steps: ['heel-touches', 'side-plank', 'russian-twist', 'mountain-climbers'],
  },
];

const CHAIN_BY_EXERCISE = new Map<string, ExerciseTierInfo>();
for (const chain of EXERCISE_PROGRESSION_CHAINS) {
  chain.steps.forEach((exerciseId, index) => {
    CHAIN_BY_EXERCISE.set(exerciseId, {
      chain,
      index,
      total: chain.steps.length,
      tierLevel: index + 1,
      prevExerciseId: index > 0 ? chain.steps[index - 1] : null,
      nextExerciseId: index < chain.steps.length - 1 ? chain.steps[index + 1] : null,
    });
  });
}

export function getExerciseTierInfo(exerciseId: string): ExerciseTierInfo | null {
  return CHAIN_BY_EXERCISE.get(exerciseId) ?? null;
}

export function getNextLevelExerciseId(exerciseId: string): string | null {
  return CHAIN_BY_EXERCISE.get(exerciseId)?.nextExerciseId ?? null;
}

export function getPrevLevelExerciseId(exerciseId: string): string | null {
  return CHAIN_BY_EXERCISE.get(exerciseId)?.prevExerciseId ?? null;
}
