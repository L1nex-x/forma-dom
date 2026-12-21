import type { AccentId, ThemeId } from '../types/app';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  shortDesc: string;
  isDark: boolean;
  statusBarHex: string;
  swatchBg: string;
  swatchSurface: string;
  swatchDot: string;
}

export interface AccentMeta {
  id: AccentId;
  name: string;
  swatchHex: string;
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'graphite',
    name: 'Графит',
    shortDesc: 'Бархатный тёмный',
    isDark: true,
    statusBarHex: '#0e1014',
    swatchBg: '#0e1014',
    swatchSurface: '#151820',
    swatchDot: '#d69b47',
  },
  {
    id: 'amoled',
    name: 'Глубокая ночь',
    shortDesc: 'Угольно-тёмная',
    isDark: true,
    statusBarHex: '#0b0d11',
    swatchBg: '#0b0d11',
    swatchSurface: '#12151c',
    swatchDot: '#f2f3f5',
  },
  {
    id: 'light',
    name: 'Светлая',
    shortDesc: 'Чистая дневная',
    isDark: false,
    statusBarHex: '#eef1f5',
    swatchBg: '#eef1f5',
    swatchSurface: '#fcfdff',
    swatchDot: '#2d62c2',
  },
  {
    id: 'paper',
    name: 'Тёплая бумага',
    shortDesc: 'Мягкая кремовая',
    isDark: false,
    statusBarHex: '#efeae0',
    swatchBg: '#efeae0',
    swatchSurface: '#fbf8f2',
    swatchDot: '#b97817',
  },
  {
    id: 'ocean',
    name: 'Ночной океан',
    shortDesc: 'Тёмно-синяя',
    isDark: true,
    statusBarHex: '#0b1220',
    swatchBg: '#0b1220',
    swatchSurface: '#132036',
    swatchDot: '#38bdf8',
  },
  {
    id: 'matcha',
    name: 'Матча / Лес',
    shortDesc: 'Тёмно-зелёная',
    isDark: true,
    statusBarHex: '#0c1612',
    swatchBg: '#0c1612',
    swatchSurface: '#14241d',
    swatchDot: '#4cc394',
  },
  {
    id: 'twilight',
    name: 'Сумерки',
    shortDesc: 'Глубокая лаванда',
    isDark: true,
    statusBarHex: '#120f1c',
    swatchBg: '#120f1c',
    swatchSurface: '#1c172b',
    swatchDot: '#9d82eb',
  },
  {
    id: 'sakura',
    name: 'Сакура Ночь',
    shortDesc: 'Угольно-розовая',
    isDark: true,
    statusBarHex: '#171016',
    swatchBg: '#171016',
    swatchSurface: '#241822',
    swatchDot: '#ec6696',
  },
];

export const ACCENTS: AccentMeta[] = [
  { id: 'ochre', name: 'Охра', swatchHex: '#d69b47' },
  { id: 'rose', name: 'Сакура', swatchHex: '#cc6d8e' },
  { id: 'coral', name: 'Коралл', swatchHex: '#d47260' },
  { id: 'mint', name: 'Мята', swatchHex: '#4fae87' },
  { id: 'cobalt', name: 'Кобальт', swatchHex: '#5f89cf' },
  { id: 'teal', name: 'Бирюза', swatchHex: '#429ea8' },
  { id: 'lavender', name: 'Лаванда', swatchHex: '#947fd1' },
  { id: 'lime', name: 'Лайм', swatchHex: '#8fb354' },
  { id: 'terracotta', name: 'Терракота', swatchHex: '#c96f59' },
  { id: 'sky', name: 'Небесный', swatchHex: '#5b9fd6' },
  { id: 'amber', name: 'Янтарь', swatchHex: '#d48e3d' },
  { id: 'steel', name: 'Стальной', swatchHex: '#6894b8' },
];

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
