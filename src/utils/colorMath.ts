import { invalidateParticlePalette } from '../design-system/ParticleLayer';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

export function normalizeHex(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  if (/^[0-9a-f]{3}$/i.test(cleaned)) {
    const [r, g, b] = cleaned.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

export function hexToRgb(hex: string): RgbColor {
  const norm = normalizeHex(hex) ?? '#de9e3c';
  const int = Number.parseInt(norm.slice(1), 16);
  return {
    r: (int >> 16) & 255,
    g: (int >> 8) & 255,
    b: int & 255,
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`;
}

export function hsvToRgb({ h, s, v }: HsvColor): RgbColor {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(100, s)) / 100;
  const vv = Math.max(0, Math.min(100, v)) / 100;

  const c = vv * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vv - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hh < 60) [r1, g1, b1] = [c, x, 0];
  else if (hh < 120) [r1, g1, b1] = [x, c, 0];
  else if (hh < 180) [r1, g1, b1] = [0, c, x];
  else if (hh < 240) [r1, g1, b1] = [0, x, c];
  else if (hh < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function hsvToHex(hsv: HsvColor): string {
  return rgbToHex(hsvToRgb(hsv));
}

export function hexToHsv(hex: string): HsvColor {
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d > 0) {
    if (max === rn) h = 60 * (((gn - bn) / d) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h: Math.round(h), s: Math.round(s), v: Math.round(v) };
}

/** Относительная яркость WCAG 2.1 (0 — чёрный, 1 — белый) */
export function getRelativeLuminance({ r, g, b }: RgbColor): number {
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function mixRgb(a: RgbColor, b: RgbColor, ratioB: number): RgbColor {
  const t = Math.max(0, Math.min(1, ratioB));
  return {
    r: Math.round(a.r * (1 - t) + b.r * t),
    g: Math.round(a.g * (1 - t) + b.g * t),
    b: Math.round(a.b * (1 - t) + b.b * t),
  };
}

export interface ComputedAccentPalette {
  accent: string;
  accentBright: string;
  accentSoft: string;
  accentOn: string;
  btnPrimaryBg: string;
  btnPrimaryBgHover: string;
  btnPrimaryBgActive: string;
  btnPrimaryBorder: string;
  btnPrimaryInk: string;
}

/**
 * Автоматически рассчитывает контрастный текст (--accent-on по WCAG),
 * читаемый оттенок (--accent-bright), мягкую подложку (--accent-soft)
 * и спокойную матовую главную кнопку (--btn-primary-*) для любого RGB-цвета.
 */
export function computeCustomAccentTokens(
  hex: string,
  isLightTheme: boolean,
): ComputedAccentPalette {
  const baseHex = normalizeHex(hex) ?? '#de9e3c';
  const baseRgb = hexToRgb(baseHex);
  const lum = getRelativeLuminance(baseRgb);

  // Порог WCAG: если яркость выше 0.34 (жёлтый, лайм, яркий циан, белый) — текст глубокий графит
  const accentOn = lum > 0.34 ? '#121316' : '#ffffff';

  const white: RgbColor = { r: 242, g: 243, b: 245 };
  const darkBase: RgbColor = { r: 14, g: 16, b: 20 };
  const darkSurface: RgbColor = { r: 21, g: 24, b: 32 };
  const lightBase: RgbColor = { r: 246, g: 247, b: 250 };
  const lightInkDark: RgbColor = { r: 20, g: 24, b: 33 };

  if (isLightTheme) {
    // На светлом фоне текст --accent-bright и Primary CTA должны быть достаточно глубокими (WCAG AA)
    const darkMix = lum > 0.52 ? 0.54 : lum > 0.26 ? 0.38 : 0.16;
    const brightRgb = mixRgb(baseRgb, darkBase, darkMix);
    const softRgb = mixRgb(lightBase, baseRgb, 0.16);

    const ctaDarkMix = lum > 0.5 ? 0.54 : lum > 0.28 ? 0.36 : 0.18;
    const btnBg = mixRgb(baseRgb, lightInkDark, ctaDarkMix);
    const btnHover = mixRgb(baseRgb, lightInkDark, Math.max(0.08, ctaDarkMix - 0.08));
    const btnActive = mixRgb(baseRgb, lightInkDark, Math.min(0.68, ctaDarkMix + 0.1));
    const btnBorder = mixRgb(btnBg, lightInkDark, 0.16);

    return {
      accent: baseHex,
      accentBright: rgbToHex(brightRgb),
      accentSoft: rgbToHex(softRgb),
      accentOn,
      btnPrimaryBg: rgbToHex(btnBg),
      btnPrimaryBgHover: rgbToHex(btnHover),
      btnPrimaryBgActive: rgbToHex(btnActive),
      btnPrimaryBorder: rgbToHex(btnBorder),
      btnPrimaryInk: '#ffffff',
    };
  }

  // На тёмном фоне: гарантируем высокий контраст --accent-bright и матовой кнопки (≥ 5.5:1 с #F2F3F5)
  const whiteMix = lum < 0.14 ? 0.44 : lum < 0.28 ? 0.3 : lum < 0.45 ? 0.18 : 0;
  const brightRgb = whiteMix > 0 ? mixRgb(baseRgb, white, whiteMix) : baseRgb;
  const softRgb = mixRgb(darkBase, baseRgb, 0.15);

  // Доля акцента в матовой кнопке подстраивается под яркость выбранного RGB (никогда не выцветает в белую плашку)
  const accentRatio = lum > 0.52 ? 0.28 : lum > 0.32 ? 0.36 : lum < 0.05 ? 0.26 : 0.42;
  const anchorSurface: RgbColor = lum < 0.05 ? { r: 34, g: 39, b: 51 } : darkSurface;
  const btnBg = mixRgb(anchorSurface, baseRgb, accentRatio);
  const btnHover = mixRgb(anchorSurface, baseRgb, Math.min(0.52, accentRatio + 0.07));
  const btnActive = mixRgb(anchorSurface, baseRgb, Math.max(0.18, accentRatio - 0.07));
  const btnBorder = mixRgb(
    anchorSurface,
    lum < 0.05 ? white : baseRgb,
    lum < 0.05 ? 0.18 : Math.min(0.58, accentRatio + 0.14),
  );

  return {
    accent: baseHex,
    accentBright: rgbToHex(brightRgb),
    accentSoft: rgbToHex(softRgb),
    accentOn,
    btnPrimaryBg: rgbToHex(btnBg),
    btnPrimaryBgHover: rgbToHex(btnHover),
    btnPrimaryBgActive: rgbToHex(btnActive),
    btnPrimaryBorder: rgbToHex(btnBorder),
    btnPrimaryInk: '#f2f3f5',
  };
}

/** Применяет произвольный RGB-акцент напрямую на :root (120 Гц, 0 пересборки DOM) */
export function applyCustomAccentCss(hex: string | null | undefined, isLightTheme: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const validHex = normalizeHex(hex);
  if (!validHex) {
    root.style.removeProperty('--accent');
    root.style.removeProperty('--accent-bright');
    root.style.removeProperty('--accent-soft');
    root.style.removeProperty('--accent-on');
    root.style.removeProperty('--btn-primary-bg');
    root.style.removeProperty('--btn-primary-bg-hover');
    root.style.removeProperty('--btn-primary-bg-active');
    root.style.removeProperty('--btn-primary-border');
    root.style.removeProperty('--btn-primary-ink');
    root.removeAttribute('data-custom-accent');
    invalidateParticlePalette();
    return;
  }

  const tokens = computeCustomAccentTokens(validHex, isLightTheme);
  root.style.setProperty('--accent', tokens.accent);
  root.style.setProperty('--accent-bright', tokens.accentBright);
  root.style.setProperty('--accent-soft', tokens.accentSoft);
  root.style.setProperty('--accent-on', tokens.accentOn);
  root.style.setProperty('--btn-primary-bg', tokens.btnPrimaryBg);
  root.style.setProperty('--btn-primary-bg-hover', tokens.btnPrimaryBgHover);
  root.style.setProperty('--btn-primary-bg-active', tokens.btnPrimaryBgActive);
  root.style.setProperty('--btn-primary-border', tokens.btnPrimaryBorder);
  root.style.setProperty('--btn-primary-ink', tokens.btnPrimaryInk);
  root.setAttribute('data-custom-accent', 'true');
  invalidateParticlePalette();
}
