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
 * Воздушная редакционная нижняя навигация v6.2 (Концепт B × Форма):
 * — единый чистый фон холста с тонкой верхней 1px границей без тяжёлых капсул вокруг иконок;
 * — выразительная 2.5px акцентная полоса-индикатор скользит строго через GPU translateX;
 * — контрастная типографика Oswald на активной вкладке и спокойный Manrope на неактивных.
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
        className="relative mx-auto grid max-w-md grid-cols-4 px-2 pt-2 pb-1"
      >
        {/* Скользящая акцентная линия активной вкладки (строго GPU transform) */}
        <span
          aria-hidden="true"
          className="segment-thumb pointer-events-none absolute -top-px left-2 flex justify-center"
          style={{
            width: 'calc((100% - 1rem) / 4)',
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        >
          <span className="h-[2.5px] w-12 rounded-full bg-accent" />
        </span>

        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`pressable relative z-10 flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-1 px-1 ${
                isActive ? 'text-ink' : 'text-ink-muted hover:text-ink'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <span
                key={`${item.id}-${isActive ? 'on' : 'off'}`}
                className={`relative flex h-6 items-center justify-center ${
                  isActive ? 'animate-nav-spring text-accent-bright' : 'text-ink-subtle'
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] ${isActive ? 'stroke-[2.3]' : 'stroke-[1.7]'}`}
                />
                {item.id === 'workout' && hasActiveWorkout && (
                  <span
                    className="absolute -top-0.5 -right-2 h-2 w-2 rounded-full bg-sage ring-2 ring-canvas"
                    aria-hidden="true"
                  />
                )}
              </span>
              <span
                className={`max-w-full truncate leading-none ${
                  isActive
                    ? 'font-display text-[12.5px] font-semibold tracking-[0.025em] text-ink uppercase'
                    : 'text-[11px] font-medium text-ink-muted'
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
