import { CalendarDays, Dumbbell, Flame, UtensilsCrossed } from 'lucide-react';
import { type ComponentType, memo } from 'react';
import type { TabId } from '../types/app';

interface BottomNavProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
  hasActiveWorkout: boolean;
}

const NAV_ITEMS: { id: TabId; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { id: 'today', label: 'Сегодня', icon: Flame },
  { id: 'workout', label: 'Тренировка', icon: Dumbbell },
  { id: 'nutrition', label: 'Питание', icon: UtensilsCrossed },
  { id: 'progress', label: 'Прогресс', icon: CalendarDays },
];

/**
 * Плавающий док навигации v3.0 в духе Material 3 Expressive:
 * контрастная активная капсула на пружине (translateX) + пружинный отскок активной иконки.
 */
export const BottomNav = memo(function BottomNav({
  activeTab,
  onSelect,
  hasActiveWorkout,
}: BottomNavProps) {
  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((i) => i.id === activeTab),
  );

  return (
    <div className="safe-bottom-dock pointer-events-none fixed right-0 bottom-0 left-0 z-40 px-3.5 pt-1">
      <nav
        aria-label="Основная навигация"
        className="pointer-events-auto relative mx-auto grid max-w-md grid-cols-4 rounded-[28px] border border-line-strong bg-surface p-1.5"
        style={{ boxShadow: '0 8px 24px rgba(0, 0, 0, 0.24)' }}
      >
        {/* Выразительная скользящая капсула строго на GPU transform */}
        <span
          aria-hidden="true"
          className="segment-thumb pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 rounded-[22px] bg-accent-soft"
          style={{
            width: 'calc((100% - 0.75rem) / 4)',
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        />

        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`relative z-10 flex min-h-13 min-w-0 flex-col items-center justify-center gap-0.5 rounded-[22px] px-1 py-1.5 transition-transform duration-100 active:scale-[0.93] ${
                isActive ? 'text-accent-bright' : 'text-ink-subtle hover:text-ink'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <span
                key={`${item.id}-${isActive ? 'on' : 'off'}`}
                className={`relative flex h-6 w-6 items-center justify-center ${
                  isActive ? 'animate-nav-spring' : ''
                }`}
              >
                <Icon
                  className={`h-[20px] w-[20px] ${isActive ? 'stroke-[2.4]' : 'stroke-[1.85]'}`}
                />
                {item.id === 'workout' && hasActiveWorkout && (
                  <span
                    className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-sage ring-2 ring-surface"
                    aria-hidden="true"
                  />
                )}
              </span>
              <span
                className={`max-w-full truncate text-[10.5px] leading-none tracking-[-0.01em] ${
                  isActive ? 'font-extrabold' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
});
