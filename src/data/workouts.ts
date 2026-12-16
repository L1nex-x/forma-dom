import type {
  ActiveWorkoutSession,
  ProgressionStage,
  WarmupItem,
  WorkoutId,
  WorkoutPlan,
} from '../types/app';
import { getLocalWeekdayIndex, isActiveSessionFromToday, toDateKey } from '../utils/dates';

export const WARMUPS: Record<'upper' | 'lower' | 'full', { title: string; items: WarmupItem[] }> = {
  upper: {
    title: 'Разминка · 5 мин',
    items: [
      { id: 'u1', label: 'Плавные вращения шеей и плечами', reps: '10 вперёд / 10 назад' },
      { id: 'u2', label: 'Круги прямыми руками', reps: '10 вперёд / 10 назад' },
      { id: 'u3', label: 'Вращения в локтях и кистях', reps: 'по 10 раз' },
      { id: 'u4', label: 'Разведения рук в стороны (сводя лопатки)', reps: '15 раз' },
      { id: 'u5', label: 'Лёгкие отжимания от края дивана или пола', reps: '10 раз' },
    ],
  },
  lower: {
    title: 'Разминка ног и таза · 5 мин',
    items: [
      { id: 'l1', label: 'Вращения тазом, коленями и голеностопом', reps: 'по 10 раз' },
      { id: 'l2', label: 'Наклоны вперёд с ровной спиной', reps: '10 раз' },
      { id: 'l3', label: 'Приседания без веса в спокойном темпе', reps: '15 раз' },
      { id: 'l4', label: 'Лёгкие выпады назад на месте', reps: '8 на каждую ногу' },
    ],
  },
  full: {
    title: 'Быстрая разминка · 3 мин',
    items: [
      { id: 'f1', label: 'Вращения плечами, локтями и тазом', reps: 'по 10 раз' },
      { id: 'f2', label: 'Приседания без веса', reps: '12 раз' },
      { id: 'f3', label: 'Лёгкие отжимания от края дивана', reps: '8 раз' },
    ],
  },
};

export const WORKOUT_PLANS: Record<WorkoutId, WorkoutPlan> = {
  upper1: {
    id: 'upper1',
    shortTitle: 'Пн',
    dayBadge: 'Пн',
    title: 'Понедельник',
    subtitle: 'Грудь, спина, плечи, бицепс',
    durationLabel: '40–45 мин',
    warmupType: 'upper',
    weekdayIndex: 1,
    note: 'Если в жиме стоя или на бицепс тяжело держать ровную спину — сними 2 крайних блина с мини-штанги.',
    exerciseIds: ['pushups-mid', 'barbell-row', 'overhead-press', 'decline-pushups', 'bicep-curl'],
  },

  lower1: {
    id: 'lower1',
    shortTitle: 'Вт',
    dayBadge: 'Вт',
    title: 'Вторник',
    subtitle: 'Бёдра, ягодицы, икры, планка',
    durationLabel: '~40 мин',
    warmupType: 'lower',
    weekdayIndex: 2,
    note: 'После 5 лет футбола ноги сильные — не торопись, делай ставку на работу на одной ноге и медленное опускание на 3 счёта.',
    exerciseIds: ['bulgarian-split', 'front-squat', 'rdl-tue', 'calf-raise', 'plank-tue'],
  },

  upper2: {
    id: 'upper2',
    shortTitle: 'Чт',
    dayBadge: 'Чт',
    title: 'Четверг',
    subtitle: 'Жим на полу, спина, плечи, трицепс',
    durationLabel: '40–45 мин',
    warmupType: 'upper',
    weekdayIndex: 4,
    note: 'Сегодня акцент на паузу в нижней/верхней точке — именно так домашний вес ощущается заметно тяжелее.',
    exerciseIds: ['floor-press', 'one-arm-row', 'narrow-pushups', 'lateral-raise', 'french-press'],
  },

  lower2: {
    id: 'lower2',
    shortTitle: 'Пт',
    dayBadge: 'Пт',
    title: 'Пятница',
    subtitle: 'Задняя поверхность бедра, выпады, пресс',
    durationLabel: '~40 мин',
    warmupType: 'lower',
    weekdayIndex: 5,
    note: 'Главный акцент пятницы — подконтрольное опускание и плотная работа на заднюю цепь и кор.',
    exerciseIds: ['rdl-slow', 'reverse-lunge', 'glute-bridge', 'leg-raises', 'crunches'],
  },

  bonus: {
    id: 'bonus',
    shortTitle: 'Сб',
    dayBadge: 'Сб',
    title: 'Суббота',
    subtitle: 'Плечи, руки и пресс · по желанию',
    durationLabel: '20–25 мин',
    warmupType: 'upper',
    weekdayIndex: 6,
    isBonus: true,
    note: 'Делай только если хорошо выспался и чувствуешь прилив сил. Если устал — суббота полноценный отдых.',
    exerciseIds: ['lateral-raise', 'bonus-upright', 'bicep-curl', 'bonus-dips', 'plank-tue'],
  },

  planB: {
    id: 'planB',
    shortTitle: 'План Б',
    dayBadge: 'Б',
    title: 'План Б · 15 мин',
    subtitle: '3 круга на всё тело · сохраняешь ритм без перегрузки',
    durationLabel: '15–20 мин',
    warmupType: 'full',
    isPlanB: true,
    note: 'Делай 3 круга: между упражнениями отдыхай 20–30 сек, между кругами — 1,5 мин. Этого достаточно, чтобы не выпадать из режима.',
    exerciseIds: ['pushups-mid', 'barbell-row', 'front-squat', 'plank-tue'],
  },
};

export const WORKOUT_ORDER: WorkoutId[] = [
  'upper1',
  'lower1',
  'upper2',
  'lower2',
  'bonus',
  'planB',
];

export const PROGRESSION_STAGES: ProgressionStage[] = [
  {
    stage: 1,
    title: 'Ступень 1 · Повторения',
    period: 'Недели 1–4',
    summary: 'Добавляй +1–2 повторения каждую неделю, пока не дойдёшь до верхней границы.',
    howTo: [
      'Записывай каждый подход прямо здесь в приложении.',
      'Пример: было 10 / 10 / 9 — на следующей неделе сделай 11 / 11 / 10.',
      'Переходи к Ступени 2, когда уверенно выполняешь верхнюю границу во всех подходах с чистой техникой.',
    ],
  },
  {
    stage: 2,
    title: 'Ступень 2 · Темп 3 сек + пауза',
    period: 'Недели 4–8',
    summary: 'Замедляй опускание до 3 секунд и делай паузу 1 сек в самой сложной точке.',
    howTo: [
      'Отжимания, приседания и жим на полу: 3 секунды плавно вниз → пауза 1 сек → бодро вверх.',
      'Тяги и махи: пауза 1–2 секунды в точке максимального сокращения.',
      'При такой технике 14 кг ощущаются как 20+ кг без покупки нового железа.',
    ],
  },
  {
    stage: 3,
    title: 'Ступень 3 · Усложнение варианта',
    period: 'Недели 6–10',
    summary: 'Меняй рычаг и переноси нагрузку на более сложный вариант упражнения.',
    howTo: [
      'В отжиманиях ставь ноги выше (диван / стул).',
      'В болгарских выпадах переходи с гантели 6 кг на мини-штангу ~14 кг у груди.',
      'В базовых упражнениях добавь 5-й подход или сократи отдых на 15–20 секунд.',
    ],
  },
  {
    stage: 4,
    title: 'Ступень 4 · Рюкзак с блинами',
    period: 'Месяц 2–3',
    summary: 'Бесплатный утяжелитель на +3–6 кг из снятых блинов от нижней гантели.',
    howTo: [
      'Нижнюю гантель без гаек в руках не держим — зато её снятые блины заверни в полотенце и положи в прочный рюкзак.',
      'Надевай рюкзак в отжиманиях, болгарских выпадах, подъёмах на носки и планке.',
      'Плотно затяни лямки, чтобы вес не болтался на спине.',
    ],
  },
];

export interface WeekdayScheduleItem {
  weekdayIndex: number; // 0 = Вс, 1 = Пн ... 6 = Сб
  shortDay: string;
  fullDay: string;
  workoutId: WorkoutId | null;
  label: string;
  sublabel: string;
}

export const WEEKLY_SCHEDULE: WeekdayScheduleItem[] = [
  {
    weekdayIndex: 1,
    shortDay: 'Пн',
    fullDay: 'Понедельник',
    workoutId: 'upper1',
    label: 'Понедельник',
    sublabel: 'Грудь, спина, плечи, бицепс · 19:30',
  },
  {
    weekdayIndex: 2,
    shortDay: 'Вт',
    fullDay: 'Вторник',
    workoutId: 'lower1',
    label: 'Вторник',
    sublabel: 'Бёдра, ягодицы, икры, планка · 19:30',
  },
  {
    weekdayIndex: 3,
    shortDay: 'Ср',
    fullDay: 'Среда',
    workoutId: null,
    label: 'Среда',
    sublabel: 'День восстановления · вода, добавки и сон',
  },
  {
    weekdayIndex: 4,
    shortDay: 'Чт',
    fullDay: 'Четверг',
    workoutId: 'upper2',
    label: 'Четверг',
    sublabel: 'Жим на полу, спина, плечи, трицепс · 19:30',
  },
  {
    weekdayIndex: 5,
    shortDay: 'Пт',
    fullDay: 'Пятница',
    workoutId: 'lower2',
    label: 'Пятница',
    sublabel: 'Задняя цепь, выпады, пресс · 19:30',
  },
  {
    weekdayIndex: 6,
    shortDay: 'Сб',
    fullDay: 'Суббота',
    workoutId: 'bonus',
    label: 'Суббота',
    sublabel: 'Плечи, руки и пресс · по желанию',
  },
  {
    weekdayIndex: 0,
    shortDay: 'Вс',
    fullDay: 'Воскресенье',
    workoutId: null,
    label: 'Воскресенье',
    sublabel: 'Полный отдых · утреннее взвешивание натощак',
  },
];

export function getScheduleForWeekday(weekdayIndex: number): WeekdayScheduleItem {
  return WEEKLY_SCHEDULE.find((item) => item.weekdayIndex === weekdayIndex) ?? WEEKLY_SCHEDULE[0];
}

export interface ResolvedWorkoutTabTarget {
  weekdayIndex: number;
  workoutId: WorkoutId;
  restWeekday: number | null;
  customWorkoutId: string | null;
  preservedActiveSession: boolean;
}

/**
 * Определяет, какой день/тренировку открыть на вкладке «Тренировка».
 * Защита активной сессии срабатывает ТОЛЬКО если она реально начата сегодня (по локальной дате).
 * Любая устаревшая сессия со вчерашнего дня никогда не подменяет сегодняшний день недели.
 */
export function resolveWorkoutTabTarget(
  activeSession: ActiveWorkoutSession | null | undefined,
  now: Date = new Date(),
): ResolvedWorkoutTabTarget {
  const todayKey = toDateKey(now);
  const weekdayIndex = getLocalWeekdayIndex(now);

  if (activeSession && isActiveSessionFromToday(activeSession, todayKey)) {
    return {
      weekdayIndex,
      workoutId: activeSession.workoutId,
      restWeekday: null,
      customWorkoutId: activeSession.customWorkoutId ?? null,
      preservedActiveSession: true,
    };
  }

  const todaySched = getScheduleForWeekday(weekdayIndex);
  return {
    weekdayIndex: todaySched.weekdayIndex,
    workoutId: todaySched.workoutId ?? 'upper1',
    restWeekday: todaySched.workoutId === null ? todaySched.weekdayIndex : null,
    customWorkoutId: null,
    preservedActiveSession: false,
  };
}
