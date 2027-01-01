import type { Exercise, UnilateralLimb } from '../types/app';

export type UnilateralSide = 'right' | 'left';
export type UnilateralPhase = 1 | 2;

export interface UnilateralSetState {
  startSide: UnilateralSide;
  phase: UnilateralPhase;
}

export interface UnilateralSideLabels {
  /** Например: «Правая рука» */
  full: string;
  /** Например: «Правая» */
  short: string;
  /** Например: «правой» */
  instrumental: string;
  /** Например: «на каждую руку» */
  perLimbPhrase: string;
  /** Например: «на руку» */
  perLimbShort: string;
}

const ARM_HINT_RE = /одной рук|1 рук|на рук|\/\s*руку|кикбэк|концентрирован|молот|кистей/i;
const LEG_HINT_RE = /одной ног|на ног|\/\s*ногу|выпад|болгарск|сплит-присед|зашагиван|на носок/i;
const SIDE_HINT_RE = /\/\s*сторон|на сторону|\/\s*бок|боков.*планк|мёртвый жук/i;

/**
 * Определяет тип одностороннего упражнения (рука / нога / сторона).
 * Приоритет: явное поле `exercise.unilateral`, затем автоматическое определение для пользовательских упражнений.
 */
export function resolveExerciseUnilateral(
  exercise: Pick<Exercise, 'unilateral' | 'perSide' | 'name' | 'repsLabel' | 'muscleGroup'>,
): UnilateralLimb | null {
  if (exercise.unilateral) return exercise.unilateral;

  const haystack = `${exercise.name} ${exercise.repsLabel}`;
  if (ARM_HINT_RE.test(haystack)) return 'arm';
  if (LEG_HINT_RE.test(haystack)) return 'leg';
  if (SIDE_HINT_RE.test(haystack)) {
    return exercise.muscleGroup === 'legs' ? 'leg' : 'side';
  }

  if (exercise.perSide) {
    if (exercise.muscleGroup === 'legs') return 'leg';
    if (exercise.muscleGroup === 'core') return 'side';
    return 'arm';
  }

  return null;
}

export function getOppositeSide(side: UnilateralSide): UnilateralSide {
  return side === 'right' ? 'left' : 'right';
}

export function getUnilateralLabels(
  limb: UnilateralLimb,
  side: UnilateralSide,
): UnilateralSideLabels {
  if (limb === 'arm') {
    return side === 'right'
      ? {
          full: 'Правая рука',
          short: 'Правая',
          instrumental: 'правой',
          perLimbPhrase: 'на каждую руку',
          perLimbShort: 'на руку',
        }
      : {
          full: 'Левая рука',
          short: 'Левая',
          instrumental: 'левой',
          perLimbPhrase: 'на каждую руку',
          perLimbShort: 'на руку',
        };
  }
  if (limb === 'leg') {
    return side === 'right'
      ? {
          full: 'Правая нога',
          short: 'Правая',
          instrumental: 'правой',
          perLimbPhrase: 'на каждую ногу',
          perLimbShort: 'на ногу',
        }
      : {
          full: 'Левая нога',
          short: 'Левая',
          instrumental: 'левой',
          perLimbPhrase: 'на каждую ногу',
          perLimbShort: 'на ногу',
        };
  }
  return side === 'right'
    ? {
        full: 'Правая сторона',
        short: 'Правая',
        instrumental: 'на правую',
        perLimbPhrase: 'на каждую сторону',
        perLimbShort: 'на сторону',
      }
    : {
        full: 'Левая сторона',
        short: 'Левая',
        instrumental: 'на левую',
        perLimbPhrase: 'на каждую сторону',
        perLimbShort: 'на сторону',
      };
}

export function createInitialUnilateralState(
  startSide: UnilateralSide = 'right',
): UnilateralSetState {
  return { startSide, phase: 1 };
}

export function getActiveUnilateralSide(state: UnilateralSetState): UnilateralSide {
  return state.phase === 1 ? state.startSide : getOppositeSide(state.startSide);
}

export function getNextUnilateralSide(state: UnilateralSetState): UnilateralSide {
  return getOppositeSide(state.startSide);
}

/** Переключает стартовую сторону (на 1-й фазе меняет рабочую сторону с правой на левую и обратно) */
export function toggleUnilateralStartSide(state: UnilateralSetState): UnilateralSetState {
  return {
    ...state,
    startSide: getOppositeSide(state.startSide),
  };
}

/**
 * Переводит 2-фазный односторонний подход на следующий шаг:
 * — Фаза 1 → Фаза 2 (completed: false, таймер отдыха НЕ запускается);
 * — Фаза 2 → Завершение подхода (completed: true, фаза сбрасывается на 1 для следующего подхода).
 */
export function advanceUnilateralSetPhase(state: UnilateralSetState): {
  completed: boolean;
  nextState: UnilateralSetState;
} {
  if (state.phase === 1) {
    return {
      completed: false,
      nextState: { startSide: state.startSide, phase: 2 },
    };
  }
  return {
    completed: true,
    nextState: createInitialUnilateralState(state.startSide),
  };
}

/** Проверяет, содержит ли уже подпись повторений указание на руку/ногу/сторону */
export function hasPerSideLabelHint(repsText: string): boolean {
  return /рук|ног|сторон|бок/i.test(repsText);
}
