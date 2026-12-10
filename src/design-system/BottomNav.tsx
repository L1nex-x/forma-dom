import { CalendarDays, Dumbbell, Home, UtensilsCrossed } from 'lucide-react';
import { type ComponentType, memo } from 'react';
import type { TabId } from '../types/app';

interface BottomNavProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
  hasActiveWorkout: boolean;
}

const NAV_ITEMS: { id: TabId; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { id: 'today', label: 'Сегодня', icon: Home },
  { id: 'workout', label: 'Тренировка', icon: Dumbbell },
  { id: 'nutrition', label: 'Питание', icon: UtensilsCrossed },
  { id: 'progress', label: 'Календарь', icon: CalendarDays },
];

export const BottomNav = memo(function BottomNav({
  activeTab,
  onSelect,
  hasActiveWorkout,
}: BottomNavProps) {
  return (
    <nav
      aria-label="Основная навигация"
      className="fixed right-0 bottom-0 left-0 z-40 border-t border-line bg-surface"
    >
      <div className="safe-bottom-nav mx-auto grid max-w-md grid-cols-4 px-1.5 pt-1.5">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-transform duration-100 active:scale-[0.96] ${
                isActive ? 'text-accent-bright' : 'text-ink-muted hover:text-ink'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <span
                className={`relative flex h-8 w-12 items-center justify-center rounded-full ${
                  isActive ? 'bg-accent-soft' : ''
                }`}
              >
                <Icon className="h-[19px] w-[19px] stroke-[2]" />
                {item.id === 'workout' && hasActiveWorkout && (
                  <span
                    className="absolute top-1 right-2.5 h-2 w-2 rounded-full bg-sage ring-2 ring-surface"
                    aria-hidden="true"
                  />
                )}
              </span>
              <span
                className={`max-w-full truncate text-[11px] leading-none ${
                  isActive ? 'font-bold' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
});
