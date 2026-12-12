import { RotateCcw } from 'lucide-react';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  applyCustomAccentCss,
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
  /** Фиксирует выбранный цвет в состоянии и localStorage (вызывается при отпускании пальца) */
  onCommit: (hex: string | null) => void;
}

const WHEEL_SIZE = 184;
const RING_RADIUS = 76; // Центр кольца Hue от середины круга

/**
 * Интерактивное круговое меню выбора RGB-акцента (Hue 0–360° + Насыщенность + Яркость):
 * — обновление интерфейса во время вращения идёт строго через rAF на 120 Гц;
 * — запись в localStorage происходит только при отпускании пальца;
 * — автоматический WCAG-контраст текста на кнопках для любого цвета.
 */
export const ColorWheelPicker = memo(function ColorWheelPicker({
  value,
  fallbackHex,
  isLightTheme,
  onCommit,
}: ColorWheelPickerProps) {
  const initialHex = normalizeHex(value) ?? normalizeHex(fallbackHex) ?? '#de9e3c';
  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(initialHex));
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number>(0);
  const pendingHexRef = useRef<string | null>(null);
  const latestHsvRef = useRef<HsvColor>(hsv);
  latestHsvRef.current = hsv;

  // Синхронизируем маркер, если пользователь переключил готовый пресет снаружи
  useEffect(() => {
    const targetHex = normalizeHex(value) ?? normalizeHex(fallbackHex);
    if (!targetHex) return;
    const currentHex = hsvToHex(latestHsvRef.current);
    if (currentHex.toLowerCase() !== targetHex.toLowerCase()) {
      setHsv(hexToHsv(targetHex));
    }
  }, [value, fallbackHex]);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const scheduleLiveCss = useCallback(
    (nextHex: string) => {
      pendingHexRef.current = nextHex;
      if (rafRef.current !== 0) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = 0;
        if (pendingHexRef.current) {
          applyCustomAccentCss(pendingHexRef.current, isLightTheme);
        }
      });
    },
    [isLightTheme],
  );

  const updateHueFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = wheelRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      // 0° сверху (как в CSS conic-gradient from 0deg)
      const angleRad = Math.atan2(dy, dx);
      const deg = ((angleRad * 180) / Math.PI + 90 + 360) % 360;
      const nextHsv: HsvColor = {
        h: Math.round(deg),
        s: Math.max(18, latestHsvRef.current.s),
        v: Math.max(35, latestHsvRef.current.v),
      };
      latestHsvRef.current = nextHsv;
      setHsv(nextHsv);
      const nextHex = hsvToHex(nextHsv);
      scheduleLiveCss(nextHex);
      return nextHex;
    },
    [scheduleLiveCss],
  );

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateHueFromPointer(e.clientX, e.clientY);
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateHueFromPointer(e.clientX, e.clientY);
  };

  const handleWheelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const hex = updateHueFromPointer(e.clientX, e.clientY);
    if (hex) onCommit(hex);
  };

  const handleSliderChange = (field: 's' | 'v', raw: number) => {
    const nextHsv: HsvColor = { ...latestHsvRef.current, [field]: raw };
    latestHsvRef.current = nextHsv;
    setHsv(nextHsv);
    scheduleLiveCss(hsvToHex(nextHsv));
  };

  const handleSliderCommit = () => {
    onCommit(hsvToHex(latestHsvRef.current));
  };

  const currentHex = hsvToHex(hsv);
  const rgb = hexToRgb(currentHex);
  const previewTokens = computeCustomAccentTokens(currentHex, isLightTheme);

  // Позиция ручки на кольце Hue
  const rad = ((hsv.h - 90) * Math.PI) / 180;
  const thumbX = WHEEL_SIZE / 2 + Math.cos(rad) * RING_RADIUS;
  const thumbY = WHEEL_SIZE / 2 + Math.sin(rad) * RING_RADIUS;

  const pureHueHex = hsvToHex({ h: hsv.h, s: 100, v: 100 });
  const satTrackBg = `linear-gradient(90deg, ${hsvToHex({ h: hsv.h, s: 0, v: hsv.v })}, ${hsvToHex({ h: hsv.h, s: 100, v: hsv.v })})`;
  const valTrackBg = `linear-gradient(90deg, #16181d, ${hsvToHex({ h: hsv.h, s: hsv.s, v: 100 })})`;

  return (
    <div className="space-y-3.5 border-t border-line pt-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold text-ink">RGB-круг акцента</p>
          <p className="font-mono text-[10.5px] text-ink-subtle tabular-nums">
            {currentHex.toUpperCase()} · RGB {rgb.r}, {rgb.g}, {rgb.b}
          </p>
        </div>
        {value && (
          <button
            type="button"
            onClick={() => onCommit(null)}
            className="btn-subtle inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-[11px] font-bold text-ink-muted hover:text-ink"
          >
            <RotateCcw className="h-3 w-3" />
            Сброс
          </button>
        )}
      </div>

      {/* Интерактивный цветовой круг */}
      <div className="flex items-center justify-center py-1">
        <div
          ref={wheelRef}
          role="slider"
          tabIndex={0}
          aria-label="Выбор оттенка акцента (RGB круг)"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={hsv.h}
          onPointerDown={handleWheelPointerDown}
          onPointerMove={handleWheelPointerMove}
          onPointerUp={handleWheelPointerUp}
          onPointerCancel={handleWheelPointerUp}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
              e.preventDefault();
              const next = { ...hsv, h: (hsv.h + 10) % 360 };
              setHsv(next);
              const hex = hsvToHex(next);
              applyCustomAccentCss(hex, isLightTheme);
              onCommit(hex);
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
              e.preventDefault();
              const next = { ...hsv, h: (hsv.h + 350) % 360 };
              setHsv(next);
              const hex = hsvToHex(next);
              applyCustomAccentCss(hex, isLightTheme);
              onCommit(hex);
            }
          }}
          className="relative select-none rounded-full"
          style={{
            width: WHEEL_SIZE,
            height: WHEEL_SIZE,
            touchAction: 'none',
            background:
              'conic-gradient(from 0deg, #ff3b30, #ff9500, #ffcc00, #34c759, #00c7be, #007aff, #5856d6, #af52de, #ff2d55, #ff3b30)',
            boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.12)',
          }}
        >
          {/* Внутренний вырез круга с живым превью контрастной кнопки */}
          <div
            className="pointer-events-none absolute inset-[26px] flex flex-col items-center justify-center gap-1.5 rounded-full bg-surface"
            style={{
              boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.22), 0 0 0 1px var(--border-hairline)',
            }}
          >
            <span
              className="btn-primary inline-flex items-center justify-center rounded-full px-3.5 py-1.5 font-mono text-[11px] font-extrabold tabular-nums"
              style={{
                backgroundColor: previewTokens.accent,
                color: previewTokens.accentOn,
              }}
            >
              {currentHex.toUpperCase()}
            </span>
            <span className="font-mono text-[9.5px] font-semibold tracking-tight text-ink-subtle tabular-nums">
              H{hsv.h}° S{hsv.s}% V{hsv.v}%
            </span>
          </div>

          {/* Маркер на кольце Hue */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white"
            style={{
              transform: `translate(${thumbX}px, ${thumbY}px) translate(-50%, -50%)`,
              backgroundColor: pureHueHex,
              boxShadow: '0 2px 5px rgba(0,0,0,0.42)',
            }}
          />
        </div>
      </div>

      {/* Компактные ползунки Насыщенности и Яркости */}
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted">
            <span>Насыщенность</span>
            <span className="font-mono tabular-nums">{hsv.s}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={hsv.s}
            onChange={(e) => handleSliderChange('s', Number(e.target.value))}
            onPointerUp={handleSliderCommit}
            onKeyUp={handleSliderCommit}
            className="rgb-range h-3 w-full cursor-pointer appearance-none rounded-full"
            style={{ background: satTrackBg }}
            aria-label="Насыщенность акцента"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted">
            <span>Яркость</span>
            <span className="font-mono tabular-nums">{hsv.v}%</span>
          </div>
          <input
            type="range"
            min={25}
            max={100}
            value={hsv.v}
            onChange={(e) => handleSliderChange('v', Number(e.target.value))}
            onPointerUp={handleSliderCommit}
            onKeyUp={handleSliderCommit}
            className="rgb-range h-3 w-full cursor-pointer appearance-none rounded-full"
            style={{ background: valTrackBg }}
            aria-label="Яркость акцента"
          />
        </label>
      </div>
    </div>
  );
});
