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
  /** Компактный вертикальный вариант (иконка над подписью) для 4–5 вкладок на узких экранах */
  stacked?: boolean;
}

/**
 * Нативный сегментированный переключатель v6.2:
 * — утопленный трек без лишней внешней обводки + чёткий приподнятый бегунок;
 * — активная подложка перемещается строго через GPU `transform: translateX(...)` без layout-пересчётов.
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
      className="relative grid rounded-[15px] bg-surface-raised p-[3px]"
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {/* Плавно скользящий приподнятый бегунок */}
      <span
        aria-hidden="true"
        className="segment-thumb segment-active-pill pointer-events-none absolute top-[3px] bottom-[3px] left-[3px] rounded-[12px] bg-surface"
        style={{
          width: `calc((100% - 6px) / ${count})`,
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
            className={`pressable relative z-10 flex min-w-0 items-center justify-center rounded-[12px] ${
              stacked
                ? 'min-h-[46px] flex-col gap-0.5 px-1 py-1.5'
                : 'min-h-[38px] gap-1.5 px-2 py-1.5'
            } ${active ? 'text-ink' : 'text-ink-muted hover:text-ink'}`}
          >
            {Icon && (
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  className={`${stacked ? 'h-4 w-4' : 'h-3.5 w-3.5'} shrink-0 ${
                    active ? 'stroke-[2.2] text-accent-bright' : 'stroke-[1.75]'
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
              className={`max-w-full truncate leading-tight ${
                stacked ? 'text-[11px]' : 'text-[12.5px]'
              } ${active ? 'font-semibold text-ink' : 'font-medium'}`}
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
