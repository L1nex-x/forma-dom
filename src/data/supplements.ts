import type { SupplementColor, SupplementItem, SupplementTiming } from '../types/app';

export const SUPPLEMENT_TIMING_LABELS: Record<SupplementTiming, string> = {
  morning: 'Утро',
  day: 'День',
  evening: 'Вечер',
  any: 'Любое время',
};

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
 * Базовый каталог добавок:
 * — Креатин 5 г включён по умолчанию (сохраняет ультракомпактный режим для 1 добавки);
 * — остальные популярные добавки включаются в 1 тап в шторке «Добавки».
 */
export function createDefaultSupplements(creatineGrams = 5): SupplementItem[] {
  return [
    {
      id: 'creatine',
      name: 'Креатин',
      dose: `${creatineGrams} г`,
      timing: 'evening',
      color: 'creatine',
      enabled: true,
    },
    {
      id: 'vitamin-d3',
      name: 'Витамин D3',
      dose: '2000 МЕ',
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
      id: 'magnesium',
      name: 'Магний',
      dose: '400 мг',
      timing: 'evening',
      color: 'sleep',
      enabled: false,
    },
    {
      id: 'protein',
      name: 'Протеин / Гейнер',
      dose: '1 порция',
      timing: 'day',
      color: 'sage',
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
      id: 'zinc',
      name: 'Цинк',
      dose: '15 мг',
      timing: 'evening',
      color: 'terracotta',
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
      id: 'electrolytes',
      name: 'Электролиты / Изотоник',
      dose: '1 порция',
      timing: 'day',
      color: 'water',
      enabled: false,
    },
  ];
}
