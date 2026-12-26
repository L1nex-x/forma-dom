import { RotateCcw } from 'lucide-react';
import { memo, useCallback, useEffect, useRef } from 'react';
import type { ThemeId } from '../types/app';
import {
  computeCustomAccentTokens,
  type HsvColor,
  hexToHsv,
  hexToRgb,
  hsvToHex,
  normalizeHex,
} from '../utils/colorMath';

interface ColorWheelPickerProps {
  /** Текущий пользовательский HEX (null, если выбран один из 12 готовых пресетов) */
  value: string | null;
  /** Текущий активный HEX пресета (для начальной позиции маркера на круге) */
  fallbackHex: string;
  isLightTheme: boolean;
  themeId?: ThemeId;
  /** Фиксирует выбранный цвет в состоянии и localStorage (вызывается ОДИН раз при отпускании пальца) */
  onCommit: (hex: string | null) => void;
}

const WHEEL_SIZE = 184;
const RING_OUTER = 92;
const RING_INNER = 64;
const RING_RADIUS = (RING_OUTER + RING_INNER) / 2; // 78px
const VAL_MIN = 25;
const VAL_MAX = 100;

/** Рисует статическое сглаженное кольцо Hue на Canvas ровно один раз */
function drawStaticHueRing(canvas: HTMLCanvasElement): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(WHEEL_SIZE * dpr);
  canvas.height = Math.round(WHEEL_SIZE * dpr);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  const cx = WHEEL_SIZE / 2;
  const cy = WHEEL_SIZE / 2;
  const midR = RING_RADIUS;
  const ringWidth = RING_OUTER - RING_INNER;

  // Рисуем 180 гладких секторов по 2° с лёгким перекрытием (без зазоров на любом DPR)
  const stepDeg = 2;
  for (let deg = 0; deg < 360; deg += stepDeg) {
    const startRad = ((deg - 90 - 0.6) * Math.PI) / 180;
    const endRad = ((deg - 90 + stepDeg + 0.6) * Math.PI) / 180;
    ctx.beginPath();
    ctx.arc(cx, cy, midR, startRad, endRad);
    ctx.strokeStyle = `hsl(${deg}, 96%, 54%)`;
    ctx.lineWidth = ringWidth;
    ctx.stroke();
  }

  // Тонкий внутренний и внешний контур для аппаратной чёткости
  ctx.beginPath();
  ctx.arc(cx, cy, RING_OUTER - 0.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, RING_INNER + 0.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/**
 * Ультра-плавный 120 Гц RGB-круг акцента (v4.1):
 * — Статический <canvas> кольца рисуется ровно один раз при монтировании;
 * — Во время движения пальца: 0 React setState, 0 мутаций :root, 0 getBoundingClientRect;
 * — Все маркеры двигаются строго через transform: translate3d(...) в одном rAF;
 * — Мгновенный локальный предпросмотр (цветная кнопка + WCAG-контраст + HEX/RGB);
 * — Глобальное применение на приложение — ровно один раз на pointerup / pointercancel.
 */
export const ColorWheelPicker = memo(function ColorWheelPicker({
  value,
  fallbackHex,
  isLightTheme,
  themeId,
  onCommit,
}: ColorWheelPickerProps) {
  const initialHex = normalizeHex(value) ?? normalizeHex(fallbackHex) ?? '#d69b47';
  const hsvRef = useRef<HsvColor>(hexToHsv(initialHex));
  const isLightRef = useRef(isLightTheme);
  isLightRef.current = isLightTheme;
  const themeIdRef = useRef(themeId);
  themeIdRef.current = themeId;

  // DOM-ссылки для 0-React-рендер обновлений на 120 Гц
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wheelElRef = useRef<HTMLDivElement | null>(null);
  const wheelThumbRef = useRef<HTMLSpanElement | null>(null);

  const satTrackRef = useRef<HTMLDivElement | null>(null);
  const satThumbRef = useRef<HTMLSpanElement | null>(null);
  const satLabelRef = useRef<HTMLSpanElement | null>(null);

  const valTrackRef = useRef<HTMLDivElement | null>(null);
  const valThumbRef = useRef<HTMLSpanElement | null>(null);
  const valLabelRef = useRef<HTMLSpanElement | null>(null);

  const headerMetaRef = useRef<HTMLParagraphElement | null>(null);
  const previewBtnRef = useRef<HTMLSpanElement | null>(null);
  const previewHsvRef = useRef<HTMLSpanElement | null>(null);
  const previewDotRef = useRef<HTMLSpanElement | null>(null);
  const previewSoftPillRef = useRef<HTMLSpanElement | null>(null);

  // Кэш прямоугольников, ширин треков и rAF (0 layout thrashing, 0 forced reflow)
  const wheelRectRef = useRef<DOMRect | null>(null);
  const satRectRef = useRef<DOMRect | null>(null);
  const valRectRef = useRef<DOMRect | null>(null);
  const satWidthRef = useRef<number>(220);
  const valWidthRef = useRef<number>(220);
  const lastSyncedRef = useRef<{ hex: string; isLight: boolean }>({
    hex: initialHex.toLowerCase(),
    isLight: isLightTheme,
  });
  const rafRef = useRef<number>(0);
  const dirtyRef = useRef<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);

  /** Единоразово считывает ширину треков ДО любых записей в style (без forced layout) */
  const measureTrackWidths = useCallback(() => {
    const sw = satTrackRef.current?.clientWidth;
    const vw = valTrackRef.current?.clientWidth;
    if (sw && sw > 0) satWidthRef.current = sw;
    if (vw && vw > 0) valWidthRef.current = vw;
  }, []);

  /** Обновляет все маркеры и компактный блок предпросмотра напрямую в DOM без React-рендера и чтения layout */
  const paintDomFromHsv = useCallback(() => {
    const hsv = hsvRef.current;
    const hex = hsvToHex(hsv);
    const hexUpper = hex.toUpperCase();
    const rgb = hexToRgb(hex);
    const pureHue = hsvToHex({ h: hsv.h, s: 100, v: 100 });
    const tokens = computeCustomAccentTokens(hex, isLightRef.current, themeIdRef.current);
    lastSyncedRef.current = { hex: hex.toLowerCase(), isLight: isLightRef.current };

    // 1. Маркер на круге Hue — строго transform: translate3d
    if (wheelThumbRef.current) {
      const rad = ((hsv.h - 90) * Math.PI) / 180;
      const x = WHEEL_SIZE / 2 + Math.cos(rad) * RING_RADIUS;
      const y = WHEEL_SIZE / 2 + Math.sin(rad) * RING_RADIUS;
      wheelThumbRef.current.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      wheelThumbRef.current.style.backgroundColor = pureHue;
    }

    if (wheelElRef.current) {
      wheelElRef.current.setAttribute('aria-valuenow', String(hsv.h));
    }

    // 2. Слайдер Насыщенности (0–100%) — использует только кэшированную ширину
    if (satTrackRef.current && satThumbRef.current) {
      const trackWidth = satWidthRef.current;
      const thumbX = (hsv.s / 100) * trackWidth;
      satThumbRef.current.style.transform = `translate3d(${thumbX.toFixed(1)}px, -50%, 0) translateX(-50%)`;
      satTrackRef.current.style.backgroundImage = `linear-gradient(90deg, ${hsvToHex({ h: hsv.h, s: 0, v: hsv.v })}, ${hsvToHex({ h: hsv.h, s: 100, v: hsv.v })})`;
      satTrackRef.current.setAttribute('aria-valuenow', String(hsv.s));
    }
    if (satLabelRef.current) {
      satLabelRef.current.textContent = `${hsv.s}%`;
    }

    // 3. Слайдер Яркости (25–100%) — использует только кэшированную ширину
    if (valTrackRef.current && valThumbRef.current) {
      const trackWidth = valWidthRef.current;
      const ratio = (hsv.v - VAL_MIN) / (VAL_MAX - VAL_MIN);
      const thumbX = Math.max(0, Math.min(1, ratio)) * trackWidth;
      valThumbRef.current.style.transform = `translate3d(${thumbX.toFixed(1)}px, -50%, 0) translateX(-50%)`;
      valTrackRef.current.style.backgroundImage = `linear-gradient(90deg, #16181d, ${hsvToHex({ h: hsv.h, s: hsv.s, v: 100 })})`;
      valTrackRef.current.setAttribute('aria-valuenow', String(hsv.v));
    }
    if (valLabelRef.current) {
      valLabelRef.current.textContent = `${hsv.v}%`;
    }

    // 4. Локальный предпросмотр (0 изменений на :root!)
    if (headerMetaRef.current) {
      headerMetaRef.current.textContent = `${hexUpper} · RGB ${rgb.r}, ${rgb.g}, ${rgb.b}`;
    }
    if (previewBtnRef.current) {
      previewBtnRef.current.style.backgroundColor = tokens.btnPrimaryBg;
      previewBtnRef.current.style.borderColor = tokens.btnPrimaryBorder;
      previewBtnRef.current.style.color = tokens.btnPrimaryInk;
      previewBtnRef.current.textContent = hexUpper;
    }
    if (previewHsvRef.current) {
      previewHsvRef.current.textContent = `H${hsv.h}° S${hsv.s}% V${hsv.v}%`;
    }
    if (previewDotRef.current) {
      previewDotRef.current.style.backgroundColor = tokens.accent;
    }
    if (previewSoftPillRef.current) {
      previewSoftPillRef.current.style.backgroundColor = tokens.accentSoft;
      previewSoftPillRef.current.style.color = tokens.accentBright;
    }
  }, []);

  const schedulePaint = useCallback(() => {
    dirtyRef.current = true;
    if (rafRef.current !== 0) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0;
      if (!dirtyRef.current) return;
      dirtyRef.current = false;
      paintDomFromHsv();
    });
  }, [paintDomFromHsv]);

  // Рисуем статический canvas круга ровно 1 раз и выставляем начальные позиции маркеров
  useEffect(() => {
    measureTrackWidths();
    if (canvasRef.current) {
      drawStaticHueRing(canvasRef.current);
    }
    paintDomFromHsv();
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [measureTrackWidths, paintDomFromHsv]);

  // Перепозиционируем маркеры слайдеров при ресайзе (без драга)
  useEffect(() => {
    const onResize = () => {
      satRectRef.current = null;
      valRectRef.current = null;
      measureTrackWidths();
      paintDomFromHsv();
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [measureTrackWidths, paintDomFromHsv]);

  // Синхронизируем маркер только при реальном внешнем изменении (пресет / смена темы)
  useEffect(() => {
    if (isDraggingRef.current) return;
    const targetHex = normalizeHex(value) ?? normalizeHex(fallbackHex);
    const targetLower = targetHex?.toLowerCase();
    if (
      targetLower &&
      targetLower === lastSyncedRef.current.hex &&
      isLightTheme === lastSyncedRef.current.isLight
    ) {
      return;
    }
    if (targetHex) {
      hsvRef.current = hexToHsv(targetHex);
    }
    paintDomFromHsv();
  }, [value, fallbackHex, isLightTheme, paintDomFromHsv]);

  // ==================== ОБРАБОТЧИКИ КОЛЬЦА HUE ====================
  const applyHueCoords = useCallback(
    (clientX: number, clientY: number) => {
      const rect = wheelRectRef.current;
      if (!rect) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const deg = ((Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI + 90 + 360) % 360;
      hsvRef.current = {
        h: Math.round(deg) % 360,
        s: Math.max(18, hsvRef.current.s),
        v: Math.max(35, hsvRef.current.v),
      };
      schedulePaint();
    },
    [schedulePaint],
  );

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    isDraggingRef.current = true;
    wheelRectRef.current = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    applyHueCoords(e.clientX, e.clientY);
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    applyHueCoords(e.clientX, e.clientY);
  };

  const handleWheelPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    applyHueCoords(e.clientX, e.clientY);
    isDraggingRef.current = false;
    wheelRectRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    paintDomFromHsv();
    onCommit(hsvToHex(hsvRef.current));
  };

  // ==================== ОБРАБОТЧИКИ СЛАЙДЕРОВ S И V (0-RERENDER POINTER TRACKS) ====================
  const applyTrackCoords = useCallback(
    (field: 's' | 'v', clientX: number) => {
      const rect = field === 's' ? satRectRef.current : valRectRef.current;
      if (!rect || rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const nextVal =
        field === 's' ? Math.round(ratio * 100) : Math.round(VAL_MIN + ratio * (VAL_MAX - VAL_MIN));
      if (hsvRef.current[field] === nextVal) return;
      hsvRef.current = { ...hsvRef.current, [field]: nextVal };
      schedulePaint();
    },
    [schedulePaint],
  );

  const makeTrackHandlers = (field: 's' | 'v') => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      isDraggingRef.current = true;
      const rect = e.currentTarget.getBoundingClientRect();
      if (field === 's') {
        satRectRef.current = rect;
        if (rect.width > 0) satWidthRef.current = rect.width;
      } else {
        valRectRef.current = rect;
        if (rect.width > 0) valWidthRef.current = rect.width;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      applyTrackCoords(field, e.clientX);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingRef.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
      applyTrackCoords(field, e.clientX);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingRef.current) return;
      applyTrackCoords(field, e.clientX);
      isDraggingRef.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      paintDomFromHsv();
      onCommit(hsvToHex(hsvRef.current));
    },
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      paintDomFromHsv();
      onCommit(hsvToHex(hsvRef.current));
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
      const step = field === 's' ? 5 : 5;
      const min = field === 's' ? 0 : VAL_MIN;
      const max = field === 's' ? 100 : VAL_MAX;
      let delta = 0;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = step;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -step;
      if (!delta) return;
      e.preventDefault();
      const clamped = Math.max(min, Math.min(max, hsvRef.current[field] + delta));
      hsvRef.current = { ...hsvRef.current, [field]: clamped };
      paintDomFromHsv();
      onCommit(hsvToHex(hsvRef.current));
    },
  });

  const satHandlers = makeTrackHandlers('s');
  const valHandlers = makeTrackHandlers('v');

  const initHex = hsvToHex(hsvRef.current);
  const initRgb = hexToRgb(initHex);
  const initTokens = computeCustomAccentTokens(initHex, isLightTheme, themeId);

  return (
    <div className="space-y-3.5 border-t border-line pt-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              ref={previewDotRef}
              className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/25"
              style={{ backgroundColor: initTokens.accent }}
              aria-hidden="true"
            />
            <p className="text-xs font-semibold text-ink">RGB-круг акцента</p>
          </div>
          <p
            ref={headerMetaRef}
            className="mt-0.5 font-mono text-[10.5px] text-ink-subtle tabular-nums"
          >
            {initHex.toUpperCase()} · RGB {initRgb.r}, {initRgb.g}, {initRgb.b}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            ref={previewSoftPillRef}
            className="rounded-full px-2.5 py-1 text-[10.5px] font-semibold"
            style={{
              backgroundColor: initTokens.accentSoft,
              color: initTokens.accentBright,
            }}
          >
            Превью
          </span>
          {value && (
            <button
              type="button"
              onClick={() => onCommit(null)}
              className="btn-subtle inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[11px] font-bold text-ink-muted hover:text-ink"
            >
              <RotateCcw className="h-3 w-3" />
              Сброс
            </button>
          )}
        </div>
      </div>

      {/* Интерактивный цветовой круг на статическом Canvas (0 ре-рендеров во время драга) */}
      <div className="flex items-center justify-center py-1">
        <div
          ref={wheelElRef}
          role="slider"
          tabIndex={0}
          aria-label="Выбор оттенка акцента (RGB круг)"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={hsvRef.current.h}
          onPointerDown={handleWheelPointerDown}
          onPointerMove={handleWheelPointerMove}
          onPointerUp={handleWheelPointerEnd}
          onPointerCancel={handleWheelPointerEnd}
          onKeyDown={(e) => {
            let delta = 0;
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = 10;
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -10;
            if (!delta) return;
            e.preventDefault();
            hsvRef.current = {
              ...hsvRef.current,
              h: (hsvRef.current.h + delta + 360) % 360,
            };
            paintDomFromHsv();
            onCommit(hsvToHex(hsvRef.current));
          }}
          className="relative cursor-pointer select-none rounded-full"
          style={{
            width: WHEEL_SIZE,
            height: WHEEL_SIZE,
            touchAction: 'none',
          }}
        >
          {/* Статический Canvas-слой кольца (рисуется 1 раз при монтировании) */}
          <canvas
            ref={canvasRef}
            className="pointer-events-none block h-full w-full rounded-full"
            style={{ width: WHEEL_SIZE, height: WHEEL_SIZE }}
          />

          {/* Внутренний компактный предпросмотр контрастной кнопки */}
          <div
            className="pointer-events-none absolute inset-[29px] flex flex-col items-center justify-center gap-1.5 rounded-full bg-surface"
            style={{
              boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.22), 0 0 0 1px var(--border-hairline)',
            }}
          >
            <span
              ref={previewBtnRef}
              className="btn-primary inline-flex items-center justify-center rounded-full px-3.5 py-1.5 metric-inline text-[11px] font-semibold"
              style={{
                backgroundColor: initTokens.btnPrimaryBg,
                borderColor: initTokens.btnPrimaryBorder,
                color: initTokens.btnPrimaryInk,
              }}
            >
              {initHex.toUpperCase()}
            </span>
            <span
              ref={previewHsvRef}
              className="font-mono text-[9.5px] font-semibold tracking-tight text-ink-subtle tabular-nums"
            >
              H{hsvRef.current.h}° S{hsvRef.current.s}% V{hsvRef.current.v}%
            </span>
          </div>

          {/* Маркер на кольце Hue (двигается строго через translate3d на GPU) */}
          <span
            ref={wheelThumbRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 h-7 w-7 rounded-full border-[3px] border-white will-change-transform"
            style={{
              boxShadow: '0 2px 5px rgba(0,0,0,0.42)',
            }}
          />
        </div>
      </div>

      {/* Ультра-лёгкие ползунки Насыщенности и Яркости на Pointer Events + translate3d */}
      <div className="grid grid-cols-2 gap-3.5">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted">
            <span>Насыщенность</span>
            <span ref={satLabelRef} className="metric-inline">
              {hsvRef.current.s}%
            </span>
          </div>
          <div
            ref={satTrackRef}
            role="slider"
            tabIndex={0}
            aria-label="Насыщенность акцента"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={hsvRef.current.s}
            {...satHandlers}
            className="relative h-3.5 w-full cursor-pointer select-none rounded-full ring-1 ring-black/15"
            style={{ touchAction: 'none' }}
          >
            <span
              ref={satThumbRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-0 h-5 w-5 rounded-full border-2 border-black/35 bg-white will-change-transform"
              style={{ boxShadow: '0 1px 3px rgba(0,0,0,0.35)' }}
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted">
            <span>Яркость</span>
            <span ref={valLabelRef} className="metric-inline">
              {hsvRef.current.v}%
            </span>
          </div>
          <div
            ref={valTrackRef}
            role="slider"
            tabIndex={0}
            aria-label="Яркость акцента"
            aria-valuemin={VAL_MIN}
            aria-valuemax={VAL_MAX}
            aria-valuenow={hsvRef.current.v}
            {...valHandlers}
            className="relative h-3.5 w-full cursor-pointer select-none rounded-full ring-1 ring-black/15"
            style={{ touchAction: 'none' }}
          >
            <span
              ref={valThumbRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-0 h-5 w-5 rounded-full border-2 border-black/35 bg-white will-change-transform"
              style={{ boxShadow: '0 1px 3px rgba(0,0,0,0.35)' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
});
