import { CalendarCheck2, Dumbbell, TrendingUp, UtensilsCrossed } from 'lucide-react';
import { memo } from 'react';
import { useApp } from '../context/AppContext';
import type { TabId } from '../types/app';

const NAV_ITEMS: { id: TabId; label: string; icon: typeof CalendarCheck2 }[] = [
  { id: 'today', label: 'Сегодня', icon: CalendarCheck2 },
  { id: 'workout', label: 'Тренировка', icon: Dumbbell },
  { id: 'nutrition', label: 'Питание', icon: UtensilsCrossed },
  { id: 'progress', label: 'Прогресс', icon: TrendingUp },
];

export const BottomNav = memo(function BottomNav() {
  const { activeTab, setActiveTab, state } = useApp();
  const hasActiveSession = Boolean(state.activeSession);

  return (
    <nav
      aria-label="Основная навигация"
      className="safe-bottom-nav fixed inset-x-0 bottom-0 z-30 border-t border-white/12 bg-[#14171C] md:bottom-4 md:mx-auto md:w-[min(calc(100%-2rem),560px)] md:rounded-2xl md:border md:pb-2.5"
    >
      <div className="mx-auto grid max-w-[560px] grid-cols-4 gap-1 px-2 pt-2">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-transform duration-100 active:scale-95 ${
                active ? 'bg-amber-soft text-amber-bright' : 'text-ink-muted'
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" strokeWidth={active ? 2.3 : 1.9} />
                {id === 'workout' && hasActiveSession ? (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-sage ring-2 ring-[#14171C]"
                  />
                ) : null}
              </div>
              <span className="text-[11px] font-semibold leading-none tracking-tight">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
});
