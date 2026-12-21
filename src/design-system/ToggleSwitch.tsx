import { memo } from 'react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: () => void;
  label: string;
  accent?: 'accent' | 'terracotta' | 'sage';
}

/** Компактный нативный переключатель без лишней вложенной обёртки */
export const ToggleSwitch = memo(function ToggleSwitch({
  checked,
  onChange,
  label,
  accent = 'accent',
}: ToggleSwitchProps) {
  const trackColor = checked
    ? accent === 'terracotta'
      ? 'bg-terracotta'
      : accent === 'sage'
        ? 'bg-sage'
        : 'bg-accent'
    : 'bg-line-strong';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-transform duration-100 active:scale-[0.95] ${trackColor}`}
    >
      <span
        className={`block h-6 w-6 rounded-full transition-transform duration-150 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
        style={{ backgroundColor: 'var(--toggle-thumb)' }}
      />
    </button>
  );
});
