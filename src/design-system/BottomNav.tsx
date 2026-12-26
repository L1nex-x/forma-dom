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
 * Нативная нижняя панель навигации v6.2:
 * — цельная спокойная поверхность без декоративных рамок;
 * — плавно скользящая тактильная капсула под активной иконкой строго через GPU translateX;
 * — выразительный контраст активного состояния и естественный press-отклик 120 Гц.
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
    <div className="safe-bottom-dock fixed right-0 bottom-0 left-0 z-40 border-t border-line bg-surface">
      <nav
        aria-label="Основная навигация"
        className="relative mx-auto grid max-w-md grid-cols-4 px-2.5 pt-2 pb-1.5"
      >
        {/* Скользящая капсула активной иконки (строго GPU transform) */}
        <span
          aria-hidden="true"
          className="segment-thumb pointer-events-none absolute top-2 left-2.5 flex justify-center"
          style={{
            width: 'calc((100% - 1.25rem) / 4)',
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        >
          <span className="h-[30px] w-14 rounded-full bg-accent-soft" />
        </span>

        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`pressable relative z-10 flex min-h-[48px] min-w-0 flex-col items-center justify-start gap-1 rounded-2xl px-1 ${
                isActive ? 'text-accent-bright' : 'text-ink-subtle hover:text-ink-muted'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <span
                key={`${item.id}-${isActive ? 'on' : 'off'}`}
                className={`relative flex h-[30px] w-14 items-center justify-center ${
                  isActive ? 'animate-nav-spring' : ''
                }`}
              >
                <Icon
                  className={`h-[19px] w-[19px] ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
                />
                {item.id === 'workout' && hasActiveWorkout && (
                  <span
                    className="absolute top-1 right-3.5 h-2 w-2 rounded-full bg-sage ring-2 ring-surface"
                    aria-hidden="true"
                  />
                )}
              </span>
              <span
                className={`max-w-full truncate text-[11px] leading-none tracking-[-0.005em] ${
                  isActive ? 'font-semibold text-ink' : 'font-medium text-ink-subtle'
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
