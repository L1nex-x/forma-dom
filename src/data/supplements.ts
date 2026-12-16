import type { SupplementColor, SupplementItem, SupplementTiming } from '../types/app';

export const SUPPLEMENT_TIMING_ORDER: SupplementTiming[] = [
  'morning',
  'day',
  'post_workout',
  'evening',
  'any',
];

export const SUPPLEMENT_TIMING_RANK: Record<SupplementTiming, number> = {
  morning: 0,
  day: 1,
  post_workout: 2,
  evening: 3,
  any: 4,
};

export const SUPPLEMENT_TIMING_LABELS: Record<SupplementTiming, string> = {
  morning: 'Утром',
  day: 'Днём',
  post_workout: 'После тренировки',
  evening: 'Вечером',
  any: 'В любое время',
};

export const SUPPLEMENT_TIMING_SHORT_LABELS: Record<SupplementTiming, string> = {
  morning: 'Утро',
  day: 'День',
  post_workout: 'После трен.',
  evening: 'Вечер',
  any: 'Любое',
};

const BUILTIN_TIMING_DETAIL: Record<string, string> = {
  creatine: 'После трен. / с едой',
  'vitamin-d3': 'Утром · с завтраком',
  'omega-3': 'Днём · с обедом',
  magnesium: 'Вечером · перед сном',
  protein: 'После тренировки / перекус',
  multivitamin: 'Утром · с завтраком',
  zinc: 'Днём · после обеда',
  'vitamin-c': 'Утром · после еды',
  electrolytes: 'Во время / после тренировки',
};

const DEFAULT_TIMING_DETAIL: Record<SupplementTiming, string> = {
  morning: 'Утром · с завтраком',
  day: 'Днём · с обедом',
  post_workout: 'После тренировки / с едой',
  evening: 'Вечером · перед сном',
  any: 'В любое время дня',
};

/** Короткая читаемая подпись времени приёма прямо в списке добавок */
export function getSupplementTimingDetail(item: Pick<SupplementItem, 'id' | 'timing'>): string {
  if (BUILTIN_TIMING_DETAIL[item.id]) {
    return BUILTIN_TIMING_DETAIL[item.id];
  }
  return DEFAULT_TIMING_DETAIL[item.timing] ?? 'В любое время дня';
}

/** Сортирует добавки в естественном хронологическом порядке дня: Утро → День → После тренировки → Вечер → Любое */
export function sortSupplementsChronologically<T extends Pick<SupplementItem, 'timing'>>(
  list: T[],
): T[] {
  return [...list].sort(
    (a, b) => (SUPPLEMENT_TIMING_RANK[a.timing] ?? 4) - (SUPPLEMENT_TIMING_RANK[b.timing] ?? 4),
  );
}

export const SUPPLEMENT_COLOR_OPTIONS: {
  id: SupplementColor;
  label: string;
  swatchClass: string;
  activeClass: string;
  softClass: string;
}[] = [
  {
    id: 'creatine',
    label: 'Розовый',
    swatchClass: 'bg-creatine',
    activeClass: 'bg-creatine text-creatine-on',
    softClass: 'bg-creatine-soft text-creatine-bright',
  },
  {
    id: 'accent',
    label: 'Акцент',
    swatchClass: 'bg-accent',
    activeClass: 'bg-accent text-accent-on',
    softClass: 'bg-accent-soft text-accent-bright',
  },
  {
    id: 'water',
    label: 'Голубой',
    swatchClass: 'bg-water',
    activeClass: 'bg-water text-water-on',
    softClass: 'bg-water-soft text-water-bright',
  },
  {
    id: 'sage',
    label: 'Шалфей',
    swatchClass: 'bg-sage',
    activeClass: 'bg-sage text-sage-on',
    softClass: 'bg-sage-soft text-sage',
  },
  {
    id: 'sleep',
    label: 'Индиго',
    swatchClass: 'bg-sleep',
    activeClass: 'bg-sleep text-sleep-on',
    softClass: 'bg-sleep-soft text-sleep-bright',
  },
  {
    id: 'terracotta',
    label: 'Коралл',
    swatchClass: 'bg-terracotta',
    activeClass: 'bg-terracotta text-accent-on',
    softClass: 'bg-terracotta-soft text-terracotta',
  },
];

export function getSupplementColorMeta(color: SupplementColor) {
  return SUPPLEMENT_COLOR_OPTIONS.find((c) => c.id === color) ?? SUPPLEMENT_COLOR_OPTIONS[0];
}

/**
 * Базовый каталог добавок (v5.2):
 * — у каждой позиции закреплён точный слот времени суток и читаемая подсказка приёма;
 * — Креатин включён по умолчанию (сохраняет ультракомпактный режим для 1 добавки).
 */
export function createDefaultSupplements(creatineGrams = 5): SupplementItem[] {
  return [
    {
      id: 'vitamin-d3',
      name: 'Витамин D3',
      dose: '2000 МЕ',
      timing: 'morning',
      color: 'accent',
      enabled: false,
    },
    {
      id: 'multivitamin',
      name: 'Мультивитамины',
      dose: '1 шт',
      timing: 'morning',
      color: 'accent',
      enabled: false,
    },
    {
      id: 'vitamin-c',
      name: 'Витамин C',
      dose: '500 мг',
      timing: 'morning',
      color: 'accent',
      enabled: false,
    },
    {
      id: 'omega-3',
      name: 'Омега-3',
      dose: '1000 мг',
      timing: 'day',
      color: 'water',
      enabled: false,
    },
    {
      id: 'zinc',
      name: 'Цинк',
      dose: '15 мг',
      timing: 'day',
      color: 'terracotta',
      enabled: false,
    },
    {
      id: 'creatine',
      name: 'Креатин',
      dose: `${creatineGrams} г`,
      timing: 'post_workout',
      color: 'creatine',
      enabled: true,
    },
    {
      id: 'protein',
      name: 'Протеин / Гейнер',
      dose: '1 порция',
      timing: 'post_workout',
      color: 'sage',
      enabled: false,
    },
    {
      id: 'electrolytes',
      name: 'Электролиты / Изотоник',
      dose: '1 порция',
      timing: 'post_workout',
      color: 'water',
      enabled: false,
    },
    {
      id: 'magnesium',
      name: 'Магний',
      dose: '400 мг',
      timing: 'evening',
      color: 'sleep',
      enabled: false,
    },
  ];
}
