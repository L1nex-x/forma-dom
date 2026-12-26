import { Check, Minus, Pencil, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { WaterDropIcon } from '../../design-system/WaterDropIcon';

interface DrinkHydrationPillProps {
  enabled: boolean;
  hydrationMl: number;
  detailLabel?: string;
  onToggle: () => void;
  onChangeMl: (nextMl: number) => void;
}

/**
 * Интерактивная плашка зачёта напитка в воду (Концепт B × OKLCH `water`):
 * — включена по умолчанию, переключается в 1 тап;
 * — позволяет тут же подправить объём (±50 мл или прямой ввод в мл) до сохранения.
 */
export function DrinkHydrationPill({
  enabled,
  hydrationMl,
  detailLabel,
  onToggle,
  onChangeMl,
}: DrinkHydrationPillProps) {
  const [editing, setEditing] = useState(false);
  const [textVal, setTextVal] = useState(String(hydrationMl));

  useEffect(() => {
    setTextVal(String(hydrationMl));
  }, [hydrationMl]);

  const setSafeMl = (val: number) => {
    const clamped = Math.max(10, Math.min(3000, Math.round(val)));
    setTextVal(String(clamped));
    onChangeMl(clamped);
  };

  const handleTyping = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 4);
    setTextVal(digits);
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed >= 10) {
      onChangeMl(Math.min(3000, parsed));
    }
  };

  return (
    <div
      className={`rounded-2xl border p-3 transition-colors duration-150 ${
        enabled ? 'border-water/45 bg-water-soft' : 'border-line bg-surface-raised/60 opacity-75'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-pressed={enabled}
          onClick={onToggle}
          className="pressable flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
              enabled
                ? 'border-water/35 bg-surface text-water'
                : 'border-line bg-surface text-ink-subtle'
            }`}
          >
            <WaterDropIcon className="h-[19px] w-[19px]" />
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={`font-display text-[16px] leading-tight font-bold tracking-[0.015em] tabular-nums ${
                enabled ? 'text-ink' : 'text-ink-muted line-through'
              }`}
            >
              +{hydrationMl} мл в воду
            </p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
              {enabled
                ? detailLabel || 'Прибавится к воде за сегодня'
                : 'Не добавлять в воду (нажми, чтобы включить)'}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {enabled && (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              aria-expanded={editing}
              aria-label="Изменить объём в воду"
              className={`pressable flex h-8 w-8 items-center justify-center rounded-full ${
                editing ? 'bg-water text-water-on' : 'bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-pressed={enabled}
            aria-label={enabled ? 'Отключить добавление в воду' : 'Включить добавление в воду'}
            onClick={onToggle}
            className={`pressable flex h-8 w-8 items-center justify-center rounded-full ${
              enabled
                ? 'bg-water text-water-on'
                : 'border border-line-strong bg-surface text-transparent'
            }`}
          >
            <Check className="h-4 w-4 stroke-[2.75]" />
          </button>
        </div>
      </div>

      {enabled && editing && (
        <div className="animate-reveal mt-2.5 flex items-center justify-between gap-2 border-t border-water/20 pt-2.5">
          <span className="text-[11px] font-semibold text-ink-muted">В воду, мл:</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSafeMl(hydrationMl - 50)}
              className="btn-secondary flex h-8 items-center gap-0.5 rounded-full px-2.5 metric-inline text-[11px] font-semibold"
              aria-label="Уменьшить на 50 мл"
            >
              <Minus className="h-3 w-3" />
              50
            </button>
            <label className="inline-flex h-8 items-center gap-1 rounded-full border border-line bg-surface px-2.5 metric-inline text-xs text-ink-subtle">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={textVal}
                onChange={(e) => handleTyping(e.target.value)}
                onBlur={() => setTextVal(String(hydrationMl))}
                aria-label="Объём в воду (мл)"
                className="w-12 bg-transparent text-center font-semibold text-ink focus:outline-none"
              />
              <span>мл</span>
            </label>
            <button
              type="button"
              onClick={() => setSafeMl(hydrationMl + 50)}
              className="btn-secondary flex h-8 items-center gap-0.5 rounded-full px-2.5 metric-inline text-[11px] font-semibold"
              aria-label="Увеличить на 50 мл"
            >
              <Plus className="h-3 w-3" />
              50
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
