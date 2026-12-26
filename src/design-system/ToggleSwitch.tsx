import { memo } from 'react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: () => void;
  label: string;
  accent?: 'accent' | 'terracotta' | 'sage';
}

/** Редакционный контурный переключатель v6.2 (Концепт B × Форма, 120 Гц) */
export const ToggleSwitch = memo(function ToggleSwitch({
  checked,
  onChange,
  label,
  accent = 'accent',
}: ToggleSwitchProps) {
  const trackCls = checked
    ? accent === 'terracotta'
      ? 'border-terracotta bg-terracotta'
      : accent === 'sage'
        ? 'border-sage bg-sage'
        : 'border-accent bg-accent'
    : 'border-line-strong bg-transparent';

  const thumbCls = checked
    ? accent === 'terracotta'
      ? 'bg-terracotta-on'
      : accent === 'sage'
        ? 'bg-sage-on'
        : 'bg-accent-on'
    : 'bg-ink';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`pressable relative inline-flex h-[26px] w-[46px] shrink-0 items-center rounded-full border-[1.5px] p-[3px] transition-colors duration-150 ${trackCls}`}
    >
      <span
        className={`block h-[17px] w-[17px] rounded-full transition-transform duration-180 ease-[var(--ease-out)] ${thumbCls} ${
          checked ? 'translate-x-[20px]' : 'translate-x-0'
        }`}
      />
    </button>
  );
});
