import { ArrowUpCircle, Settings, User } from 'lucide-react';
import { startTransition, useCallback, useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { TimerProvider } from './context/TimerContext';
import { resolveWorkoutTabTarget } from './data/workouts';
import { BottomNav } from './design-system/BottomNav';
import { BrandMark } from './design-system/BrandMark';
import { ParticleLayer } from './design-system/ParticleLayer';
import { WakeLockIndicator } from './design-system/WakeLockIndicator';
import { ProgressPage } from './features/calendar/ProgressPage';
import { FoodPhotoScannerModal } from './features/nutrition/FoodPhotoScannerModal';
import { NutritionPage, type NutritionTab } from './features/nutrition/NutritionPage';
import { BodyProfileSheet, type BodyProfileTab } from './features/profile/BodyProfileSheet';
import { SettingsModal } from './features/settings/SettingsModal';
import { UpdateSheet } from './features/settings/UpdateSheet';
import { TodayPage } from './features/today/TodayPage';
import { ActiveTimerBar } from './features/workouts/ActiveTimerBar';
import { EquipmentInventorySheet } from './features/workouts/EquipmentInventorySheet';
import { ProgramGeneratorSheet } from './features/workouts/ProgramGeneratorSheet';
import { WorkoutPage } from './features/workouts/WorkoutPage';
import { isNativeApp, registerAndroidBackHandler } from './storage/native';
import { APP_VERSION, type AppUpdateInfo, checkForAppUpdate } from './storage/updater';
import type { TabId, WorkoutId } from './types/app';
import { getLatestWeightKg } from './utils/autoNorms';
import { isActiveSessionFromToday, parseDateKey } from './utils/dates';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function AppShell() {
  const { state, todayKey, syncTodayKey } = useApp();
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [workoutVisitNonce, setWorkoutVisitNonce] = useState(0);
  const [nutritionTab, setNutritionTab] = useState<NutritionTab>('log');
  const [nutritionFocusSignal, setNutritionFocusSignal] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [profileSheetMounted, setProfileSheetMounted] = useState(false);
  const [profileSheetTab, setProfileSheetTab] = useState<BodyProfileTab>('body');
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [inventoryMounted, setInventoryMounted] = useState(false);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [generatorMounted, setGeneratorMounted] = useState(false);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const currentWeightKg = getLatestWeightKg(state.weightEntries, state.profile.startWeightKg);

  // Глобальная шторка ИИ-сканера еды по фото (доступна с «Сегодня» и «Питания»)
  const [photoScannerOpen, setPhotoScannerOpen] = useState(false);
  const [photoScannerFile, setPhotoScannerFile] = useState<File | null>(null);

  // Встроенная проверка обновлений (GitHub Pages OTA + GitHub Releases)
  const [runningVersion, setRunningVersion] = useState(APP_VERSION);
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdateInfo | null>(null);
  const [updateSheetOpen, setUpdateSheetOpen] = useState(false);

  const todayActiveSession = isActiveSessionFromToday(state.activeSession, todayKey)
    ? state.activeSession
    : null;

  const [selectedWorkoutId, setSelectedWorkoutId] = useState<WorkoutId>(
    () => resolveWorkoutTabTarget(state.activeSession, new Date()).workoutId,
  );
  const [selectedRestWeekday, setSelectedRestWeekday] = useState<number | null>(
    () => resolveWorkoutTabTarget(state.activeSession, new Date()).restWeekday,
  );

  // При смене календарной даты (если нет сессии, начатой именно сегодня) автоматически переключаемся на новый сегодняшний день
  useEffect(() => {
    const target = resolveWorkoutTabTarget(todayActiveSession, parseDateKey(todayKey));
    if (target.preservedActiveSession) return;
    setSelectedWorkoutId(target.workoutId);
    setSelectedRestWeekday(target.restWeekday);
    setWorkoutVisitNonce((n) => n + 1);
  }, [todayKey, todayActiveSession]);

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
    const isLocalPreview =
      !isNativeApp() &&
      typeof window !== 'undefined' &&
      (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost');
    if (isLocalPreview) return;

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
      if (generatorOpen) {
        setGeneratorOpen(false);
        return true;
      }
      if (inventoryOpen) {
        setInventoryOpen(false);
        return true;
      }
      if (profileSheetOpen) {
        setProfileSheetOpen(false);
        return true;
      }
      if (photoScannerOpen) {
        setPhotoScannerOpen(false);
        setPhotoScannerFile(null);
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
  }, [
    activeTab,
    generatorOpen,
    inventoryOpen,
    photoScannerOpen,
    profileSheetOpen,
    settingsOpen,
    updateSheetOpen,
  ]);

  const handleInstallPwa = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  }, [installEvent]);

  const handleGoToWorkout = useCallback((workoutId: WorkoutId) => {
    startTransition(() => {
      setSelectedWorkoutId(workoutId);
      setSelectedRestWeekday(null);
      setWorkoutVisitNonce((n) => n + 1);
      setActiveTab('workout');
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handleGoToRestDay = useCallback((weekdayIndex: number) => {
    startTransition(() => {
      setSelectedRestWeekday(weekdayIndex);
      setWorkoutVisitNonce((n) => n + 1);
      setActiveTab('workout');
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handleSelectTab = useCallback(
    (tab: TabId) => {
      const freshTodayKey = syncTodayKey();
      startTransition(() => {
        if (tab === 'workout') {
          const target = resolveWorkoutTabTarget(
            isActiveSessionFromToday(state.activeSession, freshTodayKey)
              ? state.activeSession
              : null,
            new Date(),
          );
          setSelectedWorkoutId(target.workoutId);
          setSelectedRestWeekday(target.restWeekday);
          setWorkoutVisitNonce((n) => n + 1);
        }
        setActiveTab(tab);
      });
      window.scrollTo({ top: 0, behavior: 'instant' });
    },
    [state.activeSession, syncTodayKey],
  );

  const handleOpenFreeFood = useCallback(() => {
    startTransition(() => {
      setNutritionTab('log');
      setNutritionFocusSignal((n) => n + 1);
      setActiveTab('nutrition');
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handleOpenPhotoScanner = useCallback((file?: File) => {
    setPhotoScannerFile(file ?? null);
    setPhotoScannerOpen(true);
  }, []);

  const handleClosePhotoScanner = useCallback(() => {
    setPhotoScannerOpen(false);
    setPhotoScannerFile(null);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
  }, []);

  const handleOpenBodyProfile = useCallback((initialTab: BodyProfileTab = 'body') => {
    setProfileSheetTab(initialTab);
    setProfileSheetMounted(true);
    setProfileSheetOpen(true);
  }, []);

  const handleOpenInventory = useCallback(() => {
    setInventoryMounted(true);
    setInventoryOpen(true);
  }, []);

  const handleOpenProgramGenerator = useCallback(() => {
    setGeneratorMounted(true);
    setGeneratorOpen(true);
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
        {/* Чистая минималистичная шапка без лишних подписей */}
        <header className="safe-top-header sticky top-0 z-30 border-b border-line bg-canvas">
          <div className="mx-auto flex h-14 max-w-md items-center justify-between gap-2 px-4">
            <button
              type="button"
              onClick={() => handleSelectTab('today')}
              className="flex min-w-0 items-center gap-2.5 text-left transition-transform duration-100 active:scale-[0.97]"
            >
              <BrandMark className="h-8 w-8 shrink-0 rounded-[10px]" />
              <span className="font-display truncate text-[18px] leading-none font-bold tracking-[-0.025em] text-ink">
                Форма
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              {availableUpdate && (
                <button
                  type="button"
                  onClick={() => setUpdateSheetOpen(true)}
                  className="btn-secondary inline-flex h-9 items-center gap-1 rounded-full bg-accent-soft px-3 text-[11px] font-semibold text-accent-bright"
                >
                  <ArrowUpCircle className="h-3.5 w-3.5" />v{availableUpdate.version}
                </button>
              )}
              <WakeLockIndicator />
              <button
                type="button"
                onClick={() => handleOpenBodyProfile('body')}
                className="btn-secondary flex h-9 items-center gap-1.5 rounded-full bg-surface px-3 text-ink hover:text-accent-bright"
                aria-label="Профиль тела и спортивный опыт"
              >
                <User className="h-3.5 w-3.5 text-ink-muted" />
                <span className="metric-inline text-[12.5px] font-semibold">
                  {currentWeightKg.toFixed(1).replace('.', ',')} кг
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="btn-secondary relative flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink-muted hover:text-ink"
                aria-label="Настройки и оформление"
              >
                <Settings className="h-[17px] w-[17px]" />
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
        <main className="safe-main-bottom mx-auto max-w-md px-4 pt-3">
          <div key={activeTab} className="animate-view-enter">
            {activeTab === 'today' && (
              <TodayPage
                onGoToWorkout={handleGoToWorkout}
                onGoToRestDay={handleGoToRestDay}
                onGoToTab={handleSelectTab}
                onOpenFreeFood={handleOpenFreeFood}
                onOpenPhotoScanner={handleOpenPhotoScanner}
              />
            )}
            {activeTab === 'workout' && (
              <WorkoutPage
                selectedWorkoutId={selectedWorkoutId}
                onSelectWorkoutId={setSelectedWorkoutId}
                selectedRestWeekday={selectedRestWeekday}
                onSelectRestWeekday={setSelectedRestWeekday}
                visitNonce={workoutVisitNonce}
              />
            )}
            {activeTab === 'nutrition' && (
              <NutritionPage
                subTab={nutritionTab}
                onSelectSubTab={setNutritionTab}
                focusSignal={nutritionFocusSignal}
                onOpenPhotoScanner={handleOpenPhotoScanner}
              />
            )}
            {activeTab === 'progress' && (
              <ProgressPage onOpenProfileSettings={() => handleOpenBodyProfile('body')} />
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
          hasActiveWorkout={todayActiveSession !== null}
        />

        {/* Шторка ИИ-распознавания еды по фото */}
        <FoodPhotoScannerModal
          open={photoScannerOpen}
          initialFile={photoScannerFile}
          onClose={handleClosePhotoScanner}
        />

        {/* Шторка настроек, тем, RGB-акцента и резервной копии */}
        <SettingsModal
          open={settingsOpen}
          runningVersion={runningVersion}
          availableUpdate={availableUpdate}
          onUpdateFound={handleManualUpdateFound}
          onOpenBodyProfile={() => handleOpenBodyProfile('body')}
          onClose={handleCloseSettings}
          canInstallPwa={Boolean(installEvent)}
          onInstallPwa={handleInstallPwa}
        />

        {/* Быстрая 1-тап шторка «Профиль тела, цель и спортивный опыт» (lazy) */}
        {profileSheetMounted && (
          <BodyProfileSheet
            open={profileSheetOpen}
            initialTab={profileSheetTab}
            onClose={() => setProfileSheetOpen(false)}
            onOpenInventory={handleOpenInventory}
            onOpenProgramGenerator={handleOpenProgramGenerator}
          />
        )}

        {/* Глобальная шторка инвентаря (запускается из Профиля тела) */}
        {inventoryMounted && (
          <EquipmentInventorySheet
            open={inventoryOpen}
            onClose={() => setInventoryOpen(false)}
            onOpenProgramGenerator={() => {
              setInventoryOpen(false);
              handleOpenProgramGenerator();
            }}
          />
        )}

        {/* Глобальный генератор программы (запускается из Профиля тела / Инвентаря) */}
        {generatorMounted && (
          <ProgramGeneratorSheet open={generatorOpen} onClose={() => setGeneratorOpen(false)} />
        )}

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
