import { Settings, Sparkles } from 'lucide-react';
import { startTransition, useCallback, useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { TimerProvider } from './context/TimerContext';
import { getScheduleForWeekday } from './data/workouts';
import { BottomNav } from './design-system/BottomNav';
import { BrandMark } from './design-system/BrandMark';
import { ParticleLayer } from './design-system/ParticleLayer';
import { WakeLockIndicator } from './design-system/WakeLockIndicator';
import { ProgressPage } from './features/calendar/ProgressPage';
import { NutritionPage, type NutritionTab } from './features/nutrition/NutritionPage';
import { SettingsModal } from './features/settings/SettingsModal';
import { UpdateSheet } from './features/settings/UpdateSheet';
import { TodayPage } from './features/today/TodayPage';
import { ActiveTimerBar } from './features/workouts/ActiveTimerBar';
import { WorkoutPage } from './features/workouts/WorkoutPage';
import { registerAndroidBackHandler } from './storage/native';
import { APP_VERSION, type AppUpdateInfo, checkForAppUpdate } from './storage/updater';
import type { TabId, WorkoutId } from './types/app';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function AppShell() {
  const { state } = useApp();
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [nutritionTab, setNutritionTab] = useState<NutritionTab>('meals');
  const [nutritionFocusSignal, setNutritionFocusSignal] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsFocusProfile, setSettingsFocusProfile] = useState(false);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  // Встроенная проверка обновлений (OTA + GitHub Releases)
  const [runningVersion, setRunningVersion] = useState(APP_VERSION);
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdateInfo | null>(null);
  const [updateSheetOpen, setUpdateSheetOpen] = useState(false);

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

  // Тихая фоновая проверка обновлений (не чаще раза в 3 часа, 0 влияния на старт)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void checkForAppUpdate(false).then((res) => {
        setRunningVersion(res.currentVersion);
        if (res.update) {
          setAvailableUpdate(res.update);
        }
      });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, []);

  // Системная кнопка «Назад» на Android (Capacitor)
  useEffect(() => {
    return registerAndroidBackHandler(() => {
      const openDialog = document.querySelector<HTMLDialogElement>('dialog[open]');
      if (openDialog) {
        openDialog.close();
        return true;
      }
      if (updateSheetOpen) {
        setUpdateSheetOpen(false);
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
  }, [activeTab, settingsOpen, updateSheetOpen]);

  const handleInstallPwa = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  }, [installEvent]);

  const handleGoToWorkout = useCallback((workoutId: WorkoutId) => {
    startTransition(() => {
      setSelectedWorkoutId(workoutId);
      setActiveTab('workout');
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handleSelectTab = useCallback((tab: TabId) => {
    startTransition(() => {
      setActiveTab(tab);
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handleOpenFreeFood = useCallback(() => {
    startTransition(() => {
      setNutritionTab('free');
      setNutritionFocusSignal((n) => n + 1);
      setActiveTab('nutrition');
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
    setSettingsFocusProfile(false);
  }, []);

  const handleOpenProfileSettings = useCallback(() => {
    setSettingsFocusProfile(true);
    setSettingsOpen(true);
  }, []);

  const handleManualUpdateFound = useCallback((info: AppUpdateInfo, version: string) => {
    setRunningVersion(version);
    setAvailableUpdate(info);
    setSettingsOpen(false);
    setUpdateSheetOpen(true);
  }, []);

  return (
    <TimerProvider soundEnabled={state.soundEnabled} vibrationEnabled={state.vibrationEnabled}>
      <div className="min-h-dvh bg-canvas text-ink">
        {/* Чистая верхняя шапка */}
        <header className="safe-top-header sticky top-0 z-30 bg-canvas">
          <div className="mx-auto flex h-14 max-w-md items-center justify-between gap-2 px-4">
            <button
              type="button"
              onClick={() => handleSelectTab('today')}
              className="flex min-w-0 items-center gap-2.5 text-left transition-transform duration-100 active:scale-[0.97]"
            >
              <BrandMark className="h-8 w-8 shrink-0 rounded-[10px]" />
              <div className="min-w-0">
                <span className="font-display block truncate text-[16px] leading-none font-extrabold text-ink">
                  Форма
                </span>
                <span className="mt-0.5 block font-mono text-[10px] leading-none text-ink-subtle tabular-nums">
                  {state.profile.startWeightKg.toFixed(1).replace('.', ',')} →{' '}
                  {state.profile.targetWeightMin}–{state.profile.targetWeightMax} кг
                </span>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              {availableUpdate && (
                <button
                  type="button"
                  onClick={() => setUpdateSheetOpen(true)}
                  className="inline-flex h-9 items-center gap-1 rounded-full bg-accent-soft px-3 text-[11px] font-extrabold text-accent-bright active:scale-[0.95]"
                >
                  <Sparkles className="h-3.5 w-3.5" />v{availableUpdate.version}
                </button>
              )}
              <WakeLockIndicator />
              <button
                type="button"
                onClick={() => {
                  setSettingsFocusProfile(false);
                  setSettingsOpen(true);
                }}
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-muted transition-transform duration-100 hover:text-ink active:scale-[0.94]"
                aria-label="Настройки и оформление"
              >
                <Settings className="h-[18px] w-[18px]" />
                {availableUpdate && (
                  <span
                    className="absolute top-2 right-2 h-2 w-2 rounded-full bg-accent"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Основной контент вкладки с плавным переходом */}
        <main className="mx-auto max-w-md px-4 pt-2 pb-36">
          <div key={activeTab} className="animate-view-enter">
            {activeTab === 'today' && (
              <TodayPage
                onGoToWorkout={handleGoToWorkout}
                onGoToTab={handleSelectTab}
                onOpenFreeFood={handleOpenFreeFood}
              />
            )}
            {activeTab === 'workout' && (
              <WorkoutPage
                selectedWorkoutId={selectedWorkoutId}
                onSelectWorkoutId={setSelectedWorkoutId}
              />
            )}
            {activeTab === 'nutrition' && (
              <NutritionPage
                subTab={nutritionTab}
                onSelectSubTab={setNutritionTab}
                focusSignal={nutritionFocusSignal}
              />
            )}
            {activeTab === 'progress' && (
              <ProgressPage onOpenProfileSettings={handleOpenProfileSettings} />
            )}
          </div>
        </main>

        {/* Единый 120 Гц Canvas-слой частиц (0% CPU в простое) */}
        <ParticleLayer />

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
          runningVersion={runningVersion}
          availableUpdate={availableUpdate}
          onUpdateFound={handleManualUpdateFound}
          onClose={handleCloseSettings}
          canInstallPwa={Boolean(installEvent)}
          onInstallPwa={handleInstallPwa}
        />

        {/* Шторка доступного обновления */}
        <UpdateSheet
          update={updateSheetOpen ? availableUpdate : null}
          currentVersion={runningVersion}
          onClose={() => setUpdateSheetOpen(false)}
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
