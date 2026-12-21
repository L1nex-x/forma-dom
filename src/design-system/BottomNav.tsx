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
 * Воздушная закреплённая панель навигации v6.0:
 * без тяжёлых цветных пилюль и теней — тонкая линия-разделитель, лаконичная скользящая
 * риска сверху (GPU translateX) и чёткий контраст активной вкладки.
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
    <div className="safe-bottom-dock fixed right-0 bottom-0 left-0 z-40 border-t border-line bg-canvas">
      <nav
        aria-label="Основная навигация"
        className="relative mx-auto grid max-w-md grid-cols-4 px-2 pt-1.5 pb-1"
      >
        {/* Тонкий скользящий индикатор активной вкладки (строго GPU transform) */}
        <span
          aria-hidden="true"
          className="segment-thumb pointer-events-none absolute top-0 left-2 flex justify-center"
          style={{
            width: 'calc((100% - 1rem) / 4)',
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        >
          <span className="h-[2.5px] w-6 rounded-full bg-accent" />
        </span>

        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`relative z-10 flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 transition-transform duration-100 active:scale-[0.94] ${
                isActive ? 'text-ink' : 'text-ink-subtle hover:text-ink-muted'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <span
                key={`${item.id}-${isActive ? 'on' : 'off'}`}
                className={`relative flex h-5.5 w-5.5 items-center justify-center ${
                  isActive ? 'animate-nav-spring' : ''
                }`}
              >
                <Icon
                  className={`h-[19px] w-[19px] ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
                />
                {item.id === 'workout' && hasActiveWorkout && (
                  <span
                    className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-sage ring-2 ring-canvas"
                    aria-hidden="true"
                  />
                )}
              </span>
              <span
                className={`max-w-full truncate text-[11px] leading-none tracking-[-0.005em] ${
                  isActive ? 'font-semibold' : 'font-medium'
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
