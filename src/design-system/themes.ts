import type { AccentId, ThemeId } from '../types/app';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  shortDesc: string;
  isDark: boolean;
  statusBarHex: string;
  swatchBg: string;
  swatchSurface: string;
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
    shortDesc: 'Мягкая тёмная',
    isDark: true,
    statusBarHex: '#0f1115',
    swatchBg: '#0f1115',
    swatchSurface: '#171a20',
  },
  {
    id: 'amoled',
    name: 'AMOLED',
    shortDesc: 'Чистый чёрный',
    isDark: true,
    statusBarHex: '#000000',
    swatchBg: '#000000',
    swatchSurface: '#13161c',
  },
  {
    id: 'light',
    name: 'Светлая',
    shortDesc: 'Тёплая дневная',
    isDark: false,
    statusBarHex: '#eeeae2',
    swatchBg: '#eeeae2',
    swatchSurface: '#faf8f4',
  },
  {
    id: 'warm',
    name: 'Эспрессо',
    shortDesc: 'Тёплая тёмная',
    isDark: true,
    statusBarHex: '#141210',
    swatchBg: '#141210',
    swatchSurface: '#1e1b18',
  },
];

export const ACCENTS: AccentMeta[] = [
  { id: 'ochre', name: 'Охра', swatchHex: '#d99b3c' },
  { id: 'sage', name: 'Шалфей', swatchHex: '#5fa87d' },
  { id: 'cobalt', name: 'Кобальт', swatchHex: '#5b8ee6' },
  { id: 'terracotta', name: 'Терракота', swatchHex: '#d46a50' },
  { id: 'steel', name: 'Стальной', swatchHex: '#6c98bc' },
  { id: 'plum', name: 'Слива', swatchHex: '#b8769a' },
];

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
