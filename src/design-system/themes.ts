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
    shortDesc: 'Глубокая база',
    isDark: true,
    statusBarHex: '#0f1115',
    swatchBg: '#0f1115',
    swatchSurface: '#191d24',
    swatchDot: '#de9e3c',
  },
  {
    id: 'amoled',
    name: 'AMOLED',
    shortDesc: 'Чистый чёрный',
    isDark: true,
    statusBarHex: '#000000',
    swatchBg: '#000000',
    swatchSurface: '#13161c',
    swatchDot: '#f3f0ea',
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
  { id: 'ochre', name: 'Охра', swatchHex: '#de9e3c' },
  { id: 'rose', name: 'Сакура', swatchHex: '#ec6696' },
  { id: 'coral', name: 'Коралл', swatchHex: '#eb7059' },
  { id: 'mint', name: 'Мята', swatchHex: '#4cc394' },
  { id: 'cobalt', name: 'Кобальт', swatchHex: '#5b8ee6' },
  { id: 'teal', name: 'Бирюза', swatchHex: '#36b2bd' },
  { id: 'lavender', name: 'Лаванда', swatchHex: '#9d82eb' },
  { id: 'lime', name: 'Лайм', swatchHex: '#96c449' },
  { id: 'terracotta', name: 'Терракота', swatchHex: '#d4694f' },
  { id: 'sky', name: 'Небесный', swatchHex: '#4ea8e8' },
  { id: 'amber', name: 'Янтарь', swatchHex: '#eb942f' },
  { id: 'steel', name: 'Стальной', swatchHex: '#6c98bc' },
];

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
