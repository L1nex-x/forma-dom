import { Settings } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { TimerProvider } from './context/TimerContext';
import { getScheduleForWeekday } from './data/workouts';
import { BottomNav } from './design-system/BottomNav';
import { WakeLockIndicator } from './design-system/WakeLockIndicator';
import { ProgressPage } from './features/calendar/ProgressPage';
import { NutritionPage } from './features/nutrition/NutritionPage';
import { SettingsModal } from './features/settings/SettingsModal';
import { TodayPage } from './features/today/TodayPage';
import { ActiveTimerBar } from './features/workouts/ActiveTimerBar';
import { WorkoutPage } from './features/workouts/WorkoutPage';
import { registerAndroidBackHandler } from './storage/native';
import type { TabId, WorkoutId } from './types/app';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function AppShell() {
  const { state } = useApp();
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  const initialWorkoutId: WorkoutId =
    state.activeSession?.workoutId ??
    getScheduleForWeekday(new Date().getDay()).workoutId ??
    'upper1';
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<WorkoutId>(initialWorkoutId);

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  // Системная кнопка «Назад» на Android (Capacitor):
  // 1) закрывает открытую модалку <dialog>,
  // 2) если открыта не вкладка «Сегодня» — возвращает на «Сегодня»,
  // 3) иначе сворачивает приложение.
  useEffect(() => {
    return registerAndroidBackHandler(() => {
      const openDialog = document.querySelector<HTMLDialogElement>('dialog[open]');
      if (openDialog) {
        openDialog.close();
        return true;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (activeTab !== 'today') {
        setActiveTab('today');
        return true;
      }
      return false;
    });
  }, [activeTab, settingsOpen]);

  const handleInstallPwa = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  }, [installEvent]);

  const handleGoToWorkout = useCallback((workoutId: WorkoutId) => {
    setSelectedWorkoutId(workoutId);
    setActiveTab('workout');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handleSelectTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  return (
    <TimerProvider soundEnabled={state.soundEnabled} vibrationEnabled={state.vibrationEnabled}>
      <div className="min-h-dvh bg-canvas text-ink">
        {/* Верхняя минималистичная шапка */}
        <header className="safe-top-header sticky top-0 z-30 border-b border-line bg-canvas">
          <div className="mx-auto flex h-14 max-w-md items-center justify-between gap-2 px-4">
            <button
              type="button"
              onClick={() => handleSelectTab('today')}
              className="flex min-w-0 items-center gap-2.5 text-left"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-sm font-extrabold tracking-tight text-accent-on">
                Ф
              </span>
              <span className="truncate text-[15px] font-extrabold tracking-tight text-ink">
                Форма
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-2">
              <WakeLockIndicator />
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-ink-muted transition-transform duration-100 hover:border-line-strong hover:text-ink active:scale-[0.95]"
                aria-label="Настройки и оформление"
              >
                <Settings className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>
        </header>

        {/* Основной контент вкладки */}
        <main className="mx-auto max-w-md px-4 pt-4 pb-32">
          {activeTab === 'today' && (
            <TodayPage onGoToWorkout={handleGoToWorkout} onGoToTab={handleSelectTab} />
          )}
          {activeTab === 'workout' && (
            <WorkoutPage
              selectedWorkoutId={selectedWorkoutId}
              onSelectWorkoutId={setSelectedWorkoutId}
            />
          )}
          {activeTab === 'nutrition' && <NutritionPage />}
          {activeTab === 'progress' && <ProgressPage />}
        </main>

        {/* Плавающая изолированная полоска таймера */}
        <ActiveTimerBar />

        {/* Нижняя навигация */}
        <BottomNav
          activeTab={activeTab}
          onSelect={handleSelectTab}
          hasActiveWorkout={state.activeSession !== null}
        />

        {/* Настройки, темы и бэкап */}
        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          canInstallPwa={Boolean(installEvent)}
          onInstallPwa={handleInstallPwa}
        />
      </div>
    </TimerProvider>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
