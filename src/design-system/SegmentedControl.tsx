import type { ComponentType } from 'react';

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  icon?: ComponentType<{ className?: string }>;
  badge?: number;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  /** Компактный вертикальный вариант (иконка над подписью) для 3–5 вкладок на узких экранах */
  stacked?: boolean;
}

/**
 * Открытые редакционные вкладки v6.2 (Концепт B «Спортивная типографика»):
 * — без тяжёлой утопленной коробки: чистая нижняя 1px базовая линия;
 * — выразительная 2.5px акцентная полоса скользит строго через GPU translateX;
 * — контрастная типографика Oswald на активной вкладке.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  stacked = false,
}: SegmentedControlProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.id === value),
  );
  const count = Math.max(1, options.length);

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="relative grid border-b border-line"
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {/* Плавно скользящая акцентная полоса-индикатор (строго GPU translateX) */}
      <span
        aria-hidden="true"
        className="segment-thumb pointer-events-none absolute -bottom-px left-0 h-[2.5px] rounded-full bg-accent"
        style={{
          width: `calc(100% / ${count})`,
          transform: `translateX(${activeIndex * 100}%)`,
        }}
      />

      {options.map((opt) => {
        const active = opt.id === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`pressable relative z-10 flex min-w-0 items-center justify-center ${
              stacked
                ? 'min-h-[46px] flex-col gap-1 px-1 pt-1.5 pb-2.5'
                : 'min-h-[42px] gap-1.5 px-2 pt-1.5 pb-2.5'
            } ${active ? 'text-ink' : 'text-ink-muted hover:text-ink'}`}
          >
            {Icon && (
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  className={`${stacked ? 'h-4 w-4' : 'h-3.5 w-3.5'} shrink-0 ${
                    active ? 'stroke-[2.25] text-accent-bright' : 'stroke-[1.7] text-ink-subtle'
                  }`}
                />
                {opt.badge !== undefined && opt.badge > 0 && stacked && (
                  <span className="metric-inline absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9.5px] font-semibold text-accent-on">
                    {opt.badge}
                  </span>
                )}
              </span>
            )}
            <span
              className={`max-w-full truncate leading-none ${
                stacked
                  ? 'font-display text-[13px] tracking-[0.025em] uppercase'
                  : 'font-display text-[15px] tracking-[0.02em] uppercase'
              } ${active ? 'font-bold text-ink' : 'font-medium text-ink-muted'}`}
            >
              {opt.label}
            </span>
            {opt.badge !== undefined && opt.badge > 0 && !stacked && (
              <span className="metric-inline rounded-full bg-accent-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-accent-bright">
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
