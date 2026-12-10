import { Settings } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { TimerProvider } from './context/TimerContext';
import { getScheduleForWeekday } from './data/workouts';
import { BottomNav } from './design-system/BottomNav';
import { BrandMark } from './design-system/BrandMark';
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
  const [settingsFocusProfile, setSettingsFocusProfile] = useState(false);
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

  // Системная кнопка «Назад» на Android (Capacitor)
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

  const handleOpenProfileSettings = useCallback(() => {
    setSettingsFocusProfile(true);
    setSettingsOpen(true);
  }, []);

  return (
    <TimerProvider soundEnabled={state.soundEnabled} vibrationEnabled={state.vibrationEnabled}>
      <div className="min-h-dvh bg-canvas text-ink">
        {/* Чистая верхняя шапка без тяжёлых рамок */}
        <header className="safe-top-header sticky top-0 z-30 bg-canvas">
          <div className="mx-auto flex h-14 max-w-md items-center justify-between gap-2 px-4">
            <button
              type="button"
              onClick={() => handleSelectTab('today')}
              className="flex min-w-0 items-center gap-2.5 text-left transition-transform duration-100 active:scale-[0.97]"
            >
              <BrandMark className="h-8 w-8 shrink-0 rounded-[10px]" />
              <div className="min-w-0">
                <span className="block truncate text-[15px] leading-none font-extrabold tracking-tight text-ink">
                  Форма
                </span>
                <span className="mt-0.5 block font-mono text-[10px] leading-none text-ink-subtle">
                  {state.profile.startWeightKg.toFixed(1).replace('.', ',')} →{' '}
                  {state.profile.targetWeightMin}–{state.profile.targetWeightMax} кг
                </span>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-2">
              <WakeLockIndicator />
              <button
                type="button"
                onClick={() => {
                  setSettingsFocusProfile(false);
                  setSettingsOpen(true);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-muted transition-transform duration-100 hover:text-ink active:scale-[0.94]"
                aria-label="Настройки и оформление"
              >
                <Settings className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>
        </header>

        {/* Основной контент вкладки */}
        <main className="mx-auto max-w-md px-4 pt-2 pb-36">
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
          {activeTab === 'progress' && (
            <ProgressPage onOpenProfileSettings={handleOpenProfileSettings} />
          )}
        </main>

        {/* Плавающая пилюля активного таймера */}
        <ActiveTimerBar />

        {/* Плавающая нижняя док-панель */}
        <BottomNav
          activeTab={activeTab}
          onSelect={handleSelectTab}
          hasActiveWorkout={state.activeSession !== null}
        />

        {/* Шторка настроек, тем и показателей */}
        <SettingsModal
          open={settingsOpen}
          initialExpandProfile={settingsFocusProfile}
          onClose={() => {
            setSettingsOpen(false);
            setSettingsFocusProfile(false);
          }}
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
