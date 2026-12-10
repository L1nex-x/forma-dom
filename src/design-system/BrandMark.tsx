import { memo } from 'react';

interface BrandMarkProps {
  className?: string;
}

/** Скульптурный знак «Форма» — три восходящие колонны (шалфей, слоновая кость, охра) */
export const BrandMark = memo(function BrandMark({ className = 'h-8 w-8' }: BrandMarkProps) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Логотип Форма">
      <rect width="64" height="64" rx="16" fill="#13151A" />
      <path
        d="M 16 30 Q 16 28.5 17.5 27.8 L 24 24.5 Q 25.5 23.8 25.5 25.3 L 25.5 44.5 A 4.75 4.75 0 0 1 16 44.5 Z"
        fill="#6CB187"
      />
      <path
        d="M 27.5 24 Q 27.5 22.5 29 21.8 L 35.5 18.5 Q 37 17.8 37 19.3 L 37 44.5 A 4.75 4.75 0 0 1 27.5 44.5 Z"
        fill="#F3EFE6"
      />
      <path
        d="M 39 18 Q 39 16.5 40.5 15.8 L 47 12.5 Q 48.5 11.8 48.5 13.3 L 48.5 44.5 A 4.75 4.75 0 0 1 39 44.5 Z"
        fill="#E09F3E"
      />
    </svg>
  );
});
