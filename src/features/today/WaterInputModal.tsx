import { Check, Minus, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ModalDialog } from '../../design-system/ModalDialog';
import { SegmentedControl, type SegmentOption } from '../../design-system/SegmentedControl';
import { WaterDropIcon } from '../../design-system/WaterDropIcon';

type WaterInputMode = 'delta' | 'total';

interface WaterInputModalProps {
  open: boolean;
  currentMl: number;
  targetMl: number;
  onAddDelta: (deltaMl: number, e: React.MouseEvent<HTMLButtonElement>) => void;
  onSetTotal: (totalMl: number, e: React.MouseEvent<HTMLButtonElement>) => void;
  onReset: () => void;
  onClose: () => void;
}

const EXACT_BOTTLE_PRESETS = [180, 330, 400, 750] as const;
const MAX_WATER_ML = 4500;

/**
 * Шторка точного ввода воды в миллилитрах (Концепт B):
 * — вкладка «Добавить / Убавить»: любой точный объём (напр. 330, 180, 420 мл), степперы ±50/±100 и быстрые чашки/бутылки;
 * — вкладка «Точный итог»: прямое выставление итогового объёма за день и аккуратный сброс.
 */
export function WaterInputModal({
  open,
  currentMl,
  targetMl,
  onAddDelta,
  onSetTotal,
  onReset,
  onClose,
}: WaterInputModalProps) {
  const [mode, setMode] = useState<WaterInputMode>('delta');
  const [deltaMl, setDeltaMl] = useState<number>(330);
  const [deltaText, setDeltaText] = useState<string>('330');
  const [totalMl, setTotalMl] = useState<number>(currentMl);
  const [totalText, setTotalText] = useState<string>(String(currentMl));

  useEffect(() => {
    if (!open) return;
    setMode('delta');
    setDeltaMl(330);
    setDeltaText('330');
    setTotalMl(currentMl);
    setTotalText(String(currentMl));
  }, [open, currentMl]);

  const progressRatio = Math.min(1, currentMl / Math.max(500, targetMl));

  const setSafeDelta = (next: number) => {
    const clamped = Math.max(10, Math.min(2500, Math.round(next)));
    setDeltaMl(clamped);
    setDeltaText(String(clamped));
  };

  const handleDeltaTyping = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 4);
    setDeltaText(digits);
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      setDeltaMl(Math.min(2500, parsed));
    }
  };

  const setSafeTotal = (next: number) => {
    const clamped = Math.max(0, Math.min(MAX_WATER_ML, Math.round(next)));
    setTotalMl(clamped);
    setTotalText(String(clamped));
  };

  const handleTotalTyping = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 4);
    setTotalText(digits);
    if (!digits) {
      setTotalMl(0);
      return;
    }
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed >= 0) {
      setTotalMl(Math.min(MAX_WATER_ML, parsed));
    }
  };

  const modeOptions: SegmentOption<WaterInputMode>[] = [
    { id: 'delta', label: 'Порция (мл)' },
    { id: 'total', label: 'Точный итог' },
  ];

  const handleApplyAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (deltaMl <= 0) return;
    onAddDelta(deltaMl, e);
    onClose();
  };

  const handleApplySubtract = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (deltaMl <= 0 || currentMl <= 0) return;
    onAddDelta(-deltaMl, e);
    onClose();
  };

  const handleApplyTotal = (e: React.MouseEvent<HTMLButtonElement>) => {
    onSetTotal(totalMl, e);
    onClose();
  };

  return (
    <ModalDialog open={open} onClose={onClose} title="Точный ввод воды">
      {() => (
        <div className="space-y-4 pb-1">
          {/* Открытая сводка текущего объёма воды за день */}
          <div className="border-b border-line pb-4">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
                  <WaterDropIcon className="h-3.5 w-3.5 text-water" />
                  Выпито сегодня
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="metric-display text-[38px] leading-none font-bold text-ink">
                    {currentMl}
                  </span>
                  <span className="metric-inline text-sm font-medium text-ink-muted">
                    / {targetMl} мл
                  </span>
                </div>
              </div>
              <span className="metric-inline rounded-full bg-water-soft px-2.5 py-1 text-xs font-semibold text-water-bright">
                {Math.round(progressRatio * 100)}%
              </span>
            </div>

            <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-line">
              <div
                className="bar-scale-smooth h-full w-full rounded-full bg-water"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
            </div>
          </div>

          <SegmentedControl
            options={modeOptions}
            value={mode}
            onChange={(next) => {
              setMode(next);
              if (next === 'total') {
                setTotalMl(currentMl);
                setTotalText(String(currentMl));
              }
            }}
            ariaLabel="Режим ввода воды"
          />

          {mode === 'delta' ? (
            <div key="water-delta" className="animate-reveal space-y-4">
              {/* Крупное поле прямого ввода в миллилитрах */}
              <div className="rounded-[22px] border border-line bg-canvas p-4">
                <p className="text-center text-[11px] font-semibold tracking-[0.06em] text-ink-subtle uppercase">
                  Объём порции
                </p>
                <label className="mt-2 flex items-baseline justify-center gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={deltaText}
                    onChange={(e) => handleDeltaTyping(e.target.value)}
                    onBlur={() => setDeltaText(String(deltaMl))}
                    aria-label="Точный объём воды в миллилитрах"
                    className="metric-display w-28 border-b border-line-strong bg-transparent pb-1 text-center text-[40px] leading-none font-bold text-ink focus:border-water focus:outline-none"
                  />
                  <span className="metric-display text-[20px] font-semibold text-ink-muted">
                    мл
                  </span>
                </label>

                {/* Тонкие степперы −100 / −50 / +50 / +100 */}
                <div className="mt-4 grid grid-cols-4 gap-1.5">
                  {([-100, -50, 50, 100] as const).map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => setSafeDelta(deltaMl + step)}
                      className="btn-secondary min-h-9 rounded-xl metric-inline text-xs font-semibold"
                    >
                      {step > 0 ? `+${step}` : `−${Math.abs(step)}`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Популярные реальные объёмы кружек и бутылок */}
              <div className="grid grid-cols-4 gap-1.5">
                {EXACT_BOTTLE_PRESETS.map((preset) => {
                  const active = deltaMl === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSafeDelta(preset)}
                      className={`pressable min-h-9 rounded-full font-display text-[13.5px] font-semibold tabular-nums ${
                        active ? 'btn-primary bg-water text-water-on' : 'btn-outline text-ink-muted'
                      }`}
                    >
                      {preset} мл
                    </button>
                  );
                })}
              </div>

              {/* Действия: добавить или аккуратно убавить выбранный объём */}
              <div className="flex items-center gap-2 pt-1">
                {currentMl > 0 && (
                  <button
                    type="button"
                    onClick={handleApplySubtract}
                    className="btn-outline inline-flex min-h-13 shrink-0 items-center justify-center gap-1 rounded-full px-4 font-display text-[15px] font-bold tracking-[0.02em] text-ink uppercase"
                    aria-label={`Убавить ${deltaMl} мл`}
                  >
                    <Minus className="h-4 w-4 stroke-[2.5]" />
                    {deltaMl}
                  </button>
                )}
                <button
                  type="button"
                  disabled={deltaMl <= 0}
                  onClick={handleApplyAdd}
                  className="btn-primary flex min-h-13 flex-1 items-center justify-center gap-2 rounded-full bg-water px-5 font-display text-[17px] font-bold tracking-[0.02em] text-water-on uppercase disabled:opacity-45"
                >
                  <Plus className="h-4 w-4 stroke-[2.75]" />
                  Добавить · +{deltaMl} мл
                </button>
              </div>
            </div>
          ) : (
            <div key="water-total" className="animate-reveal space-y-4">
              <div className="rounded-[22px] border border-line bg-canvas p-4">
                <p className="text-center text-[11px] font-semibold tracking-[0.06em] text-ink-subtle uppercase">
                  Итого за сегодня
                </p>
                <label className="mt-2 flex items-baseline justify-center gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={totalText}
                    onChange={(e) => handleTotalTyping(e.target.value)}
                    onBlur={() => setTotalText(String(totalMl))}
                    aria-label="Итоговый объём воды за день в миллилитрах"
                    className="metric-display w-32 border-b border-line-strong bg-transparent pb-1 text-center text-[40px] leading-none font-bold text-ink focus:border-water focus:outline-none"
                  />
                  <span className="metric-display text-[20px] font-semibold text-ink-muted">
                    мл
                  </span>
                </label>

                <div className="mt-4 grid grid-cols-4 gap-1.5">
                  {([-100, -50, 50, 100] as const).map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => setSafeTotal(totalMl + step)}
                      className="btn-secondary min-h-9 rounded-xl metric-inline text-xs font-semibold"
                    >
                      {step > 0 ? `+${step}` : `−${Math.abs(step)}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                {currentMl > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onReset();
                      onClose();
                    }}
                    className="btn-outline flex h-13 w-13 shrink-0 items-center justify-center rounded-full text-ink-muted hover:text-terracotta-bright"
                    aria-label="Сбросить воду за день"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleApplyTotal}
                  className="btn-primary flex min-h-13 flex-1 items-center justify-center gap-2 rounded-full bg-water px-5 font-display text-[17px] font-bold tracking-[0.02em] text-water-on uppercase"
                >
                  <Check className="h-4 w-4 stroke-[2.75]" />
                  Сохранить · {totalMl} мл
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
