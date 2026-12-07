import { Download, Settings, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ActiveTimerBar } from './components/ActiveTimerBar';
import { BottomNav } from './components/BottomNav';
import { SettingsModal } from './components/SettingsModal';
import { WakeLockIndicator } from './components/WakeLockIndicator';
import { useApp } from './context/AppContext';
import { NutritionPage } from './pages/NutritionPage';
import { ProgressPage } from './pages/ProgressPage';
import { TodayPage } from './pages/TodayPage';
import { WorkoutPage } from './pages/WorkoutPage';

export default function App() {
  const { activeTab, canInstallPwa, promptInstallPwa } = useApp();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  useEffect(() => {
    const goOnline = () => setIsOffline(false);
    const goOffline = () => setIsOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const handleCloseSettings = useCallback(() => setSettingsOpen(false), []);

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      {/* Компактная верхняя панель без backdrop-blur */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#121417]/96">
        <div className="mx-auto flex h-14 max-w-[560px] items-center justify-between gap-2 px-4 md:max-w-[780px]">
          <div className="flex items-center gap-2.5">
            <img
              src={`${import.meta.env.BASE_URL}icon.svg`}
              alt=""
              width={28}
              height={28}
              decoding="async"
              className="h-7 w-7 rounded-lg ring-1 ring-white/10"
            />
            <div className="leading-none">
              <span className="text-sm font-extrabold tracking-tight text-ink">ФОРМА</span>
              <span className="ml-2 hidden text-[11px] font-medium text-ink-muted sm:inline">
                дом · питание · прогресс
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <WakeLockIndicator />

            {isOffline ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-sage/35 bg-sage-soft px-2.5 py-1 text-[11px] font-bold text-sage">
                <WifiOff className="h-3 w-3" />
                Офлайн
              </span>
            ) : null}

            {canInstallPwa ? (
              <button
                type="button"
                onClick={() => void promptInstallPwa()}
                className="flex h-9 items-center gap-1.5 rounded-xl bg-amber px-3 text-xs font-extrabold text-[#14120E] transition-transform duration-100 active:scale-95"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Установить</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Настройки и резервная копия"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-surface text-ink-muted transition-transform duration-100 active:scale-95"
            >
              <Settings className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Основной контент (единый нативный скролл документа без вложенных скроллеров) */}
      <main className="mx-auto max-w-[560px] px-4 pb-36 pt-4 md:max-w-[780px] md:pb-36 md:pt-6">
        {activeTab === 'today' ? <TodayPage /> : null}
        {activeTab === 'workout' ? <WorkoutPage /> : null}
        {activeTab === 'nutrition' ? <NutritionPage /> : null}
        {activeTab === 'progress' ? <ProgressPage /> : null}
      </main>

      <ActiveTimerBar />
      <BottomNav />
      <SettingsModal open={settingsOpen} onClose={handleCloseSettings} />
    </div>
  );
}
