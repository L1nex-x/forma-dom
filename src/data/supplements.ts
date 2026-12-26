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

export interface SupplementColorOption {
  id: SupplementColor;
  label: string;
  swatchClass: string;
  activeClass: string;
  softClass: string;
}

/**
 * 16 благородных оттенков для добавок (v6.2):
 * все цвета проходят через единую систему OKLCH-гармонизации в colorMath.ts
 * и автоматически подстраиваются под все 8 тем (контраст >= WCAG AA).
 */
export const SUPPLEMENT_COLOR_OPTIONS: SupplementColorOption[] = [
  {
    id: 'creatine',
    label: 'Роза',
    swatchClass: 'bg-supp-creatine',
    activeClass: 'bg-supp-creatine text-supp-creatine-on',
    softClass: 'bg-supp-creatine-soft text-supp-creatine-bright',
  },
  {
    id: 'accent',
    label: 'Акцент',
    swatchClass: 'bg-supp-accent',
    activeClass: 'bg-supp-accent text-supp-accent-on',
    softClass: 'bg-supp-accent-soft text-supp-accent-bright',
  },
  {
    id: 'water',
    label: 'Океан',
    swatchClass: 'bg-supp-water',
    activeClass: 'bg-supp-water text-supp-water-on',
    softClass: 'bg-supp-water-soft text-supp-water-bright',
  },
  {
    id: 'sage',
    label: 'Шалфей',
    swatchClass: 'bg-supp-sage',
    activeClass: 'bg-supp-sage text-supp-sage-on',
    softClass: 'bg-supp-sage-soft text-supp-sage-bright',
  },
  {
    id: 'sleep',
    label: 'Индиго',
    swatchClass: 'bg-supp-sleep',
    activeClass: 'bg-supp-sleep text-supp-sleep-on',
    softClass: 'bg-supp-sleep-soft text-supp-sleep-bright',
  },
  {
    id: 'terracotta',
    label: 'Терракота',
    swatchClass: 'bg-supp-terracotta',
    activeClass: 'bg-supp-terracotta text-supp-terracotta-on',
    softClass: 'bg-supp-terracotta-soft text-supp-terracotta-bright',
  },
  {
    id: 'amber',
    label: 'Янтарь',
    swatchClass: 'bg-supp-amber',
    activeClass: 'bg-supp-amber text-supp-amber-on',
    softClass: 'bg-supp-amber-soft text-supp-amber-bright',
  },
  {
    id: 'cobalt',
    label: 'Кобальт',
    swatchClass: 'bg-supp-cobalt',
    activeClass: 'bg-supp-cobalt text-supp-cobalt-on',
    softClass: 'bg-supp-cobalt-soft text-supp-cobalt-bright',
  },
  {
    id: 'teal',
    label: 'Бирюза',
    swatchClass: 'bg-supp-teal',
    activeClass: 'bg-supp-teal text-supp-teal-on',
    softClass: 'bg-supp-teal-soft text-supp-teal-bright',
  },
  {
    id: 'plum',
    label: 'Слива',
    swatchClass: 'bg-supp-plum',
    activeClass: 'bg-supp-plum text-supp-plum-on',
    softClass: 'bg-supp-plum-soft text-supp-plum-bright',
  },
  {
    id: 'olive',
    label: 'Олива',
    swatchClass: 'bg-supp-olive',
    activeClass: 'bg-supp-olive text-supp-olive-on',
    softClass: 'bg-supp-olive-soft text-supp-olive-bright',
  },
  {
    id: 'coral',
    label: 'Коралл',
    swatchClass: 'bg-supp-coral',
    activeClass: 'bg-supp-coral text-supp-coral-on',
    softClass: 'bg-supp-coral-soft text-supp-coral-bright',
  },
  {
    id: 'berry',
    label: 'Ягода',
    swatchClass: 'bg-supp-berry',
    activeClass: 'bg-supp-berry text-supp-berry-on',
    softClass: 'bg-supp-berry-soft text-supp-berry-bright',
  },
  {
    id: 'mint',
    label: 'Мята',
    swatchClass: 'bg-supp-mint',
    activeClass: 'bg-supp-mint text-supp-mint-on',
    softClass: 'bg-supp-mint-soft text-supp-mint-bright',
  },
  {
    id: 'slate',
    label: 'Сланец',
    swatchClass: 'bg-supp-slate',
    activeClass: 'bg-supp-slate text-supp-slate-on',
    softClass: 'bg-supp-slate-soft text-supp-slate-bright',
  },
  {
    id: 'sand',
    label: 'Песок',
    swatchClass: 'bg-supp-sand',
    activeClass: 'bg-supp-sand text-supp-sand-on',
    softClass: 'bg-supp-sand-soft text-supp-sand-bright',
  },
];

export const ALL_SUPPLEMENT_COLORS: SupplementColor[] = SUPPLEMENT_COLOR_OPTIONS.map((c) => c.id);

export function getSupplementColorMeta(color: SupplementColor): SupplementColorOption {
  return SUPPLEMENT_COLOR_OPTIONS.find((c) => c.id === color) ?? SUPPLEMENT_COLOR_OPTIONS[0];
}

/**
 * Базовый каталог добавок (v6.2):
 * — у каждой позиции закреплён точный слот времени суток и уникальный гармоничный оттенок;
 * — Креатин включён по умолчанию (сохраняет ультракомпактный режим для 1 добавки).
 */
export function createDefaultSupplements(creatineGrams = 5): SupplementItem[] {
  return [
    {
      id: 'vitamin-d3',
      name: 'Витамин D3',
      dose: '2000 МЕ',
      timing: 'morning',
      color: 'amber',
      enabled: false,
    },
    {
      id: 'multivitamin',
      name: 'Мультивитамины',
      dose: '1 шт',
      timing: 'morning',
      color: 'olive',
      enabled: false,
    },
    {
      id: 'vitamin-c',
      name: 'Витамин C',
      dose: '500 мг',
      timing: 'morning',
      color: 'coral',
      enabled: false,
    },
    {
      id: 'omega-3',
      name: 'Омега-3',
      dose: '1000 мг',
      timing: 'day',
      color: 'cobalt',
      enabled: false,
    },
    {
      id: 'zinc',
      name: 'Цинк',
      dose: '15 мг',
      timing: 'day',
      color: 'slate',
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
      color: 'teal',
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
