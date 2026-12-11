import { memo } from 'react';

interface BrandMarkProps {
  className?: string;
}

/**
 * Фирменный знак «Форма» v3.5 — две концентрические дуги с косым 35° архитектурным срезом.
 * Внутренняя дуга динамически реагирует на выбранный пользователем акцентный цвет темы.
 */
export const BrandMark = memo(function BrandMark({ className = 'h-8 w-8' }: BrandMarkProps) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Логотип Форма">
      <rect width="64" height="64" rx="16" fill="#101319" />
      {/* Внешняя сатиновая титановая дуга */}
      <path
        d="M 18.1 43.6 A 18.5 18.5 0 1 1 48.9 26.9 L 44.9 29.6 A 13.75 13.75 0 1 0 22.1 40.9 Z"
        fill="#F4F1EA"
      />
      {/* Внутренняя акцентная дуга */}
      <path
        d="M 24.0 39.6 A 11.5 11.5 0 1 1 43.1 29.2 L 39.4 31.9 A 7 7 0 1 0 27.8 37.0 Z"
        fill="var(--accent, #DE9E3C)"
      />
    </svg>
  );
});
