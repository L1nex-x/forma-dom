import {
  Check,
  ChevronDown,
  Database,
  Download,
  Dumbbell,
  HeartPulse,
  Palette,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Target,
  Timer,
  Trash2,
  Upload,
  Vibrate,
  Volume2,
  Wind,
} from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ColorWheelPicker } from '../../design-system/ColorWheelPicker';
import { ModalDialog } from '../../design-system/ModalDialog';
import { SegmentedControl, type SegmentOption } from '../../design-system/SegmentedControl';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import { ACCENTS, getThemeMeta, THEMES } from '../../design-system/themes';
import { isNativeApp } from '../../storage/native';
import { parseBackupJson } from '../../storage/storage';
import { type AppUpdateInfo, checkForAppUpdate } from '../../storage/updater';
import type {
  ColorMode,
  ExperienceLevel,
  FitnessGoal,
  MotionIntensity,
  RestTimerPreset,
} from '../../types/app';
import {
  computeAutoNorms,
  EXPERIENCE_LEVEL_LABELS,
  FITNESS_GOAL_META,
  FITNESS_GOAL_ORDER,
  getLatestWeightKg,
} from '../../utils/autoNorms';
import { toDateKey } from '../../utils/dates';
import { DislikesEditor } from '../nutrition/DislikesEditor';
import { EquipmentInventorySheet } from '../workouts/EquipmentInventorySheet';
import { ProgramGeneratorSheet } from '../workouts/ProgramGeneratorSheet';

interface SettingsModalProps {
  open: boolean;
  initialExpandProfile?: boolean;
  runningVersion: string;
  availableUpdate: AppUpdateInfo | null;
  onUpdateFound: (info: AppUpdateInfo, currentVersion: string) => void;
  onClose: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

type SettingsSection = 'appearance' | 'training' | 'data';

const SETTINGS_TABS: SegmentOption<SettingsSection>[] = [
  { id: 'appearance', label: 'Вид', icon: Palette },
  { id: 'training', label: 'Режим', icon: Dumbbell },
  { id: 'data', label: 'Данные', icon: Database },
];

const COLOR_MODE_OPTIONS: { id: ColorMode; label: string }[] = [
  { id: 'vivid', label: 'Живые цвета' },
  { id: 'uniform', label: 'Строгий акцент' },
];

const MOTION_MODE_OPTIONS: { id: MotionIntensity; label: string }[] = [
  { id: 'max', label: 'Максимум' },
  { id: 'moderate', label: 'Умеренные' },
  { id: 'calm', label: 'Спокойные' },
];

const REST_PRESETS: RestTimerPreset[] = [45, 60, 90, 120];

export const SettingsModal = memo(function SettingsModal({
  open,
  initialExpandProfile = false,
  runningVersion,
  availableUpdate,
  onUpdateFound,
  onClose,
  canInstallPwa,
  onInstallPwa,
}: SettingsModalProps) {
  const {
    state,
    todayKey,
    addWeightEntry,
    updateRestTimerSettings,
    updateProfile,
    resetProfile,
    setTheme,
    setAccent,
    setCustomAccentHex,
    setColorMode,
    setMotionIntensity,
    setDensity,
    setFontSize,
    toggleTip,
    toggleSickMode,
    toggleSound,
    toggleVibration,
    toggleKeepScreenAwake,
    importState,
    resetAllData,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [section, setSection] = useState<SettingsSection>('appearance');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [profileOpen, setProfileOpen] = useState(initialExpandProfile);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateNote, setUpdateNote] = useState<string | null>(null);
  const [profileChangedHint, setProfileChangedHint] = useState(false);
  const [weightDraft, setWeightDraft] = useState(() =>
    String(getLatestWeightKg(state.weightEntries, state.profile.startWeightKg)),
  );
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [inventoryMounted, setInventoryMounted] = useState(false);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [generatorMounted, setGeneratorMounted] = useState(false);

  const currentWeightKg = getLatestWeightKg(state.weightEntries, state.profile.startWeightKg);
  const autoNorms = computeAutoNorms({
    weightKg: currentWeightKg,
    heightCm: state.profile.heightCm,
    age: state.profile.age,
    goal: state.profile.goal ?? 'tone',
    workoutsPerWeek: state.profile.workoutsPerWeek ?? 4,
  });

  useEffect(() => {
    if (open) {
      setProfileOpen(initialExpandProfile);
      setSection(initialExpandProfile ? 'training' : 'appearance');
      setUpdateNote(null);
      setProfileChangedHint(false);
      setWeightDraft(String(getLatestWeightKg(state.weightEntries, state.profile.startWeightKg)));
    }
  }, [open, initialExpandProfile, state.weightEntries, state.profile.startWeightKg]);

  const profile = state.profile;
  const restCfg = state.restTimerSettings;
  const isLightTheme = !getThemeMeta(state.appearance.theme).isDark;
  const fallbackAccentHex =
    ACCENTS.find((a) => a.id === state.appearance.accent)?.swatchHex ?? '#de9e3c';

  const numPatch = (raw: string, fallback: number): number => {
    const parsed = Number.parseFloat(raw.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : fallback;
  };

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateNote(null);
    const res = await checkForAppUpdate(true);
    setCheckingUpdate(false);
    if (res.update) {
      onUpdateFound(res.update, res.currentVersion);
    } else if (res.error) {
      setUpdateNote(res.error);
    } else {
      setUpdateNote(`Установлена актуальная версия v${res.currentVersion}`);
    }
  };

  const handleExport = () => {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `forma-backup-${toDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg({ kind: 'ok', text: 'Бэкап JSON сохранён.' });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { state: parsedState, error } = parseBackupJson(text);
      if (error || !parsedState) {
        setStatusMsg({ kind: 'err', text: error ?? 'Ошибка чтения бэкапа.' });
      } else {
        importState(parsedState);
        setStatusMsg({
          kind: 'ok',
          text: `Бэкап восстановлен без потерь (${parsedState.workoutHistory.length} трен., ${parsedState.weightEntries.length} замеров).`,
        });
      }
    } catch {
      setStatusMsg({ kind: 'err', text: 'Не удалось прочитать выбранный файл.' });
    }
    e.target.value = '';
  };

  return (
    <>
      <ModalDialog
        open={open}
        onClose={() => {
          setConfirmReset(false);
          onClose();
        }}
        title="Настройки"
        subtitle={`Форма v${runningVersion}`}
      >
        {() => (
          <div className="space-y-4">
            {/* Липкий переключатель 3 разделов настроек (всегда под пальцем при прокрутке) */}
            <div className="sticky top-0 z-20 -mx-5 border-b border-line/70 bg-surface px-5 pt-0.5 pb-2.5">
              <SegmentedControl
                options={SETTINGS_TABS}
                value={section}
                onChange={setSection}
                ariaLabel="Разделы настроек"
                stacked
              />
            </div>

            {/* ==================== 1. ВНЕШНИЙ ВИД И 120 ГЦ RGB-КРУГ ==================== */}
            {section === 'appearance' && (
              <div key="appearance" className="animate-reveal space-y-4">
                <section className="space-y-3.5 rounded-[22px] bg-surface-raised/65 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Palette className="h-4 w-4 text-accent-bright" />
                      <h3 className="text-xs font-extrabold text-ink">Тема ({THEMES.length})</h3>
                    </div>
                    <span className="text-[10.5px] font-semibold text-ink-subtle">
                      {getThemeMeta(state.appearance.theme).name}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {THEMES.map((theme) => {
                      const active = state.appearance.theme === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => setTheme(theme.id)}
                          className={`flex items-center gap-2.5 rounded-2xl p-2.5 text-left transition-transform duration-100 active:scale-[0.97] ${
                            active ? 'bg-accent-soft ring-1 ring-accent' : 'bg-surface'
                          }`}
                        >
                          <span
                            className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line-strong"
                            style={{ backgroundColor: theme.swatchBg }}
                          >
                            <span
                              className="h-3.5 w-3.5 rounded-sm"
                              style={{ backgroundColor: theme.swatchSurface }}
                            />
                            <span
                              className="absolute right-0.5 bottom-0.5 h-2 w-2 rounded-full"
                              style={{ backgroundColor: theme.swatchDot }}
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-bold text-ink">
                              {theme.name}
                            </span>
                            <span className="block truncate text-[10px] text-ink-muted">
                              {theme.shortDesc}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* 12 готовых акцентов */}
                  <div className="pt-1">
                    <p className="text-[11px] font-bold text-ink-muted">
                      Готовые акценты ({ACCENTS.length})
                    </p>
                    <div className="mt-2 grid grid-cols-4 gap-1.5">
                      {ACCENTS.map((accent) => {
                        const active =
                          !state.appearance.customAccentHex &&
                          state.appearance.accent === accent.id;
                        return (
                          <button
                            key={accent.id}
                            type="button"
                            onClick={() => setAccent(accent.id)}
                            className={`flex flex-col items-center gap-1 rounded-2xl px-1.5 py-2 text-center transition-transform duration-100 active:scale-[0.95] ${
                              active ? 'bg-accent-soft ring-1 ring-accent' : 'bg-surface'
                            }`}
                          >
                            <span
                              className="flex h-6 w-6 items-center justify-center rounded-full"
                              style={{ backgroundColor: accent.swatchHex }}
                            >
                              {active && <Check className="h-3.5 w-3.5 stroke-[3] text-white" />}
                            </span>
                            <span
                              className={`max-w-full truncate text-[10px] font-bold ${
                                active ? 'text-accent-bright' : 'text-ink-muted'
                              }`}
                            >
                              {accent.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Ультра-плавный 120 Гц RGB-круг */}
                  <ColorWheelPicker
                    value={state.appearance.customAccentHex ?? null}
                    fallbackHex={fallbackAccentHex}
                    isLightTheme={isLightTheme}
                    onCommit={setCustomAccentHex}
                  />
                </section>

                {/* Тонкая настройка визуала */}
                <section className="space-y-3.5 rounded-[22px] bg-surface-raised/65 p-3.5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold text-ink-muted">Палитра разделов</p>
                      <span className="text-[10px] text-ink-subtle">
                        {state.appearance.colorMode === 'vivid'
                          ? 'Вода · Креатин · Сон в своих цветах'
                          : 'Всё в одном акценте'}
                      </span>
                    </div>
                    <SegmentedControl
                      options={COLOR_MODE_OPTIONS}
                      value={state.appearance.colorMode}
                      onChange={setColorMode}
                      ariaLabel="Режим цветов по разделам"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
                    <div>
                      <p className="text-[11px] font-semibold text-ink-muted">Плотность</p>
                      <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1">
                        <button
                          type="button"
                          onClick={() => setDensity('standard')}
                          className={`rounded-xl py-1.5 text-[11px] font-bold ${
                            state.appearance.density === 'standard'
                              ? 'btn-primary bg-accent text-accent-on'
                              : 'text-ink-muted'
                          }`}
                        >
                          Обычн.
                        </button>
                        <button
                          type="button"
                          onClick={() => setDensity('compact')}
                          className={`rounded-xl py-1.5 text-[11px] font-bold ${
                            state.appearance.density === 'compact'
                              ? 'btn-primary bg-accent text-accent-on'
                              : 'text-ink-muted'
                          }`}
                        >
                          Компакт
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold text-ink-muted">Шрифт</p>
                      <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1">
                        <button
                          type="button"
                          onClick={() => setFontSize('normal')}
                          className={`rounded-xl py-1.5 text-[11px] font-bold ${
                            state.appearance.fontSize === 'normal'
                              ? 'btn-primary bg-accent text-accent-on'
                              : 'text-ink-muted'
                          }`}
                        >
                          Стандарт
                        </button>
                        <button
                          type="button"
                          onClick={() => setFontSize('large')}
                          className={`rounded-xl py-1.5 text-[11px] font-bold ${
                            state.appearance.fontSize === 'large'
                              ? 'btn-primary bg-accent text-accent-on'
                              : 'text-ink-muted'
                          }`}
                        >
                          Крупнее
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-line pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Wind className="h-4 w-4 shrink-0 text-ink-muted" />
                        <p className="text-xs font-bold text-ink">Анимации и частицы</p>
                      </div>
                      <span className="text-[11px] text-ink-subtle">
                        {state.appearance.motionIntensity === 'max'
                          ? 'Частицы + физика'
                          : state.appearance.motionIntensity === 'moderate'
                            ? 'Пружины без частиц'
                            : 'Минимум движения'}
                      </span>
                    </div>
                    <SegmentedControl
                      options={MOTION_MODE_OPTIONS}
                      value={state.appearance.motionIntensity}
                      onChange={setMotionIntensity}
                      ariaLabel="Интенсивность анимаций"
                    />
                  </div>
                </section>
              </div>
            )}

            {/* ==================== 2. ТРЕНИРОВКА, ТАЙМЕР И ПРОФИЛЬ ==================== */}
            {section === 'training' && (
              <div key="training" className="animate-reveal space-y-4">
                {/* Умный таймер отдыха */}
                <section className="space-y-3 rounded-[22px] bg-surface-raised/65 p-3.5">
                  <div className="flex items-center gap-2">
                    <Timer className="h-4 w-4 text-accent-bright" />
                    <h3 className="text-xs font-extrabold text-ink">Таймер отдыха</h3>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink">Автостарт после подхода</p>
                      <p className="text-[11px] text-ink-subtle">
                        Сразу запускать отсчёт при закрытии сета
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={restCfg.autoStart}
                      onChange={() => updateRestTimerSettings({ autoStart: !restCfg.autoStart })}
                      label="Автостарт таймера отдыха"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink">Фиксированная длительность</p>
                      <p className="text-[11px] text-ink-subtle">
                        Использовать пресет ниже вместо времени упражнения
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={restCfg.overrideExerciseRest}
                      onChange={() =>
                        updateRestTimerSettings({
                          overrideExerciseRest: !restCfg.overrideExerciseRest,
                        })
                      }
                      label="Использовать свой пресет отдыха"
                    />
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                    {REST_PRESETS.map((sec) => {
                      const active = restCfg.defaultSeconds === sec;
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() =>
                            updateRestTimerSettings({
                              defaultSeconds: sec,
                              overrideExerciseRest: true,
                              autoStart: true,
                            })
                          }
                          className={`min-h-9 rounded-xl font-mono text-xs font-extrabold tabular-nums ${
                            active
                              ? 'btn-primary bg-accent text-accent-on'
                              : 'btn-subtle bg-surface text-ink-muted hover:text-ink'
                          }`}
                        >
                          {sec}с
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Режим и устройство */}
                <section className="space-y-3 rounded-[22px] bg-surface-raised/65 p-3.5">
                  <h3 className="text-xs font-extrabold text-ink">Режим и устройство</h3>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <HeartPulse className="h-4 w-4 shrink-0 text-pause-bright" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink">Режим «Болею / Пауза»</p>
                        <p className="text-[11px] text-ink-subtle">Заморозить серию без потерь</p>
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={state.sickMode.active}
                      onChange={() => toggleSickMode(true)}
                      label="Режим Болею или Пауза"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <Smartphone className="h-4 w-4 shrink-0 text-sage" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink">Не выключать экран</p>
                        <p className="text-[11px] text-ink-subtle">Во время тренировки и таймера</p>
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={state.keepScreenAwake}
                      onChange={toggleKeepScreenAwake}
                      label="Удерживать экран включённым"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <Volume2 className="h-4 w-4 shrink-0 text-ink-muted" />
                      <span className="text-xs font-bold text-ink">Звук таймера</span>
                    </div>
                    <ToggleSwitch
                      checked={state.soundEnabled}
                      onChange={toggleSound}
                      label="Звук таймера"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <Vibrate className="h-4 w-4 shrink-0 text-ink-muted" />
                      <span className="text-xs font-bold text-ink">Вибрация (Haptics)</span>
                    </div>
                    <ToggleSwitch
                      checked={state.vibrationEnabled}
                      onChange={toggleVibration}
                      label="Вибрация"
                    />
                  </div>
                </section>

                {/* Блоки и подсказки */}
                <section className="space-y-3 rounded-[22px] bg-surface-raised/65 p-3.5">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-accent-bright" />
                    <h3 className="text-xs font-extrabold text-ink">Блоки и подсказки</h3>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink">Напоминание про сон</p>
                        <p className="text-[11px] text-ink-subtle">
                          Плитка сна 22:45–6:40 на «Сегодня»
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={state.tips.showSleepHint}
                        onChange={() => toggleTip('showSleepHint')}
                        label="Показывать блок сна"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink">Подсказки прогрессии</p>
                        <p className="text-[11px] text-ink-subtle">
                          Совет усложнять после 2 успешных тренировок
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={state.tips.showProgressionHints}
                        onChange={() => toggleTip('showProgressionHints')}
                        label="Показывать подсказки прогрессии"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink">Памятка про глаза и линзы</p>
                        <p className="text-[11px] text-ink-subtle">
                          Напоминание не трогать глаза после грифа
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={state.tips.showEyeSafetyHint}
                        onChange={() => toggleTip('showEyeSafetyHint')}
                        label="Показывать напоминание про глаза"
                      />
                    </div>
                  </div>
                </section>

                {/* Редактор «Мои показатели (Точка А и цели)» */}
                <section className="rounded-[22px] bg-surface-raised/65 p-3.5">
                  <details
                    className="disclosure"
                    open={profileOpen}
                    onToggle={(e) => setProfileOpen((e.currentTarget as HTMLDetailsElement).open)}
                  >
                    <summary className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Target className="h-4 w-4 shrink-0 text-accent-bright" />
                        <div className="min-w-0">
                          <h3 className="text-xs font-extrabold text-ink">
                            Профиль тела, цель и авто-нормы
                          </h3>
                          <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                            {FITNESS_GOAL_META[profile.goal ?? 'tone'].shortLabel} · {profile.age} л
                            · {profile.heightCm} см · {currentWeightKg.toFixed(1).replace('.', ',')}{' '}
                            кг
                          </p>
                        </div>
                      </div>
                      <ChevronDown className="disclosure-chevron h-4 w-4 shrink-0 text-ink-subtle" />
                    </summary>

                    {profileOpen && (
                      <div className="mt-3 space-y-3 border-t border-line pt-3">
                        {/* Выбор главной цели (5 режимов) */}
                        <div>
                          <p className="text-[11px] font-semibold text-ink-muted">
                            Цель тренировок
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {FITNESS_GOAL_ORDER.map((goalId: FitnessGoal) => {
                              const active = (profile.goal ?? 'tone') === goalId;
                              return (
                                <button
                                  key={goalId}
                                  type="button"
                                  onClick={() => {
                                    updateProfile({
                                      goal: goalId,
                                      goalTitle: FITNESS_GOAL_META[goalId].label,
                                    });
                                    setProfileChangedHint(true);
                                  }}
                                  className={`rounded-full px-3 py-1.5 text-[11px] font-extrabold transition-transform duration-100 active:scale-[0.95] ${
                                    active
                                      ? 'bg-accent text-accent-on'
                                      : 'bg-surface text-ink-muted hover:text-ink'
                                  }`}
                                >
                                  {FITNESS_GOAL_META[goalId].label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Уровень подготовки + Тренировок в неделю */}
                        <div className="space-y-2.5">
                          <div>
                            <p className="text-[11px] font-semibold text-ink-muted">
                              Уровень подготовки
                            </p>
                            <div className="mt-1 grid grid-cols-3 gap-1.5">
                              {(['beginner', 'intermediate', 'advanced'] as ExperienceLevel[]).map(
                                (lvl) => {
                                  const active = (profile.experienceLevel ?? 'beginner') === lvl;
                                  return (
                                    <button
                                      key={lvl}
                                      type="button"
                                      onClick={() => {
                                        updateProfile({ experienceLevel: lvl });
                                        setProfileChangedHint(true);
                                      }}
                                      className={`min-h-8 rounded-xl px-2 py-1.5 text-[11px] font-extrabold ${
                                        active
                                          ? 'bg-accent text-accent-on'
                                          : 'bg-surface text-ink-muted hover:text-ink'
                                      }`}
                                    >
                                      {EXPERIENCE_LEVEL_LABELS[lvl]}
                                    </button>
                                  );
                                },
                              )}
                            </div>
                          </div>

                          <div>
                            <p className="text-[11px] font-semibold text-ink-muted">
                              Тренировок в неделю
                            </p>
                            <div className="mt-1 grid grid-cols-5 gap-1.5">
                              {[2, 3, 4, 5, 6].map((cnt) => {
                                const active = (profile.workoutsPerWeek ?? 4) === cnt;
                                return (
                                  <button
                                    key={cnt}
                                    type="button"
                                    onClick={() => {
                                      updateProfile({ workoutsPerWeek: cnt });
                                      setProfileChangedHint(true);
                                    }}
                                    className={`rounded-xl py-1.5 font-mono text-xs font-extrabold tabular-nums ${
                                      active
                                        ? 'bg-accent text-accent-on'
                                        : 'bg-surface text-ink-muted'
                                    }`}
                                  >
                                    {cnt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Текущий вес (синхронизируется с историей веса) + Возраст + Рост */}
                        <div className="grid grid-cols-3 gap-2">
                          <label className="text-[11px] font-semibold text-ink-muted">
                            Вес (кг)
                            <input
                              type="text"
                              inputMode="decimal"
                              value={weightDraft}
                              onChange={(e) => setWeightDraft(e.target.value)}
                              onBlur={() => {
                                const parsed = Number.parseFloat(weightDraft.replace(',', '.'));
                                if (
                                  Number.isFinite(parsed) &&
                                  parsed >= 30 &&
                                  parsed <= 180 &&
                                  Math.abs(parsed - currentWeightKg) >= 0.1
                                ) {
                                  addWeightEntry(parsed, todayKey, 'Из профиля');
                                  setProfileChangedHint(true);
                                } else {
                                  setWeightDraft(String(currentWeightKg));
                                }
                              }}
                              className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                            />
                          </label>
                          <label className="text-[11px] font-semibold text-ink-muted">
                            Возраст
                            <input
                              type="number"
                              min={12}
                              max={99}
                              value={profile.age}
                              onChange={(e) => {
                                updateProfile({
                                  age: Math.round(numPatch(e.target.value, profile.age)),
                                });
                                setProfileChangedHint(true);
                              }}
                              className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                            />
                          </label>
                          <label className="text-[11px] font-semibold text-ink-muted">
                            Рост (см)
                            <input
                              type="number"
                              step="0.5"
                              value={profile.heightCm}
                              onChange={(e) => {
                                updateProfile({
                                  heightCm: numPatch(e.target.value, profile.heightCm),
                                });
                                setProfileChangedHint(true);
                              }}
                              className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                            />
                          </label>
                        </div>

                        {/* Автоматические нормы (без ручного редактирования воды и креатина!) */}
                        <div className="rounded-2xl bg-surface p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-extrabold text-ink">
                              Суточные авто-нормы
                            </span>
                            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-extrabold text-accent-bright">
                              Авторасчёт
                            </span>
                          </div>
                          <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                            <div className="rounded-xl bg-surface-raised/70 p-2">
                              <span className="block font-sans text-[10px] text-ink-subtle">
                                Вода
                              </span>
                              <strong className="text-water-bright">
                                {autoNorms.waterBaseLiters.toFixed(1).replace('.', ',')}–
                                {autoNorms.waterWorkoutLiters.toFixed(1).replace('.', ',')} л
                              </strong>
                            </div>
                            <div className="rounded-xl bg-surface-raised/70 p-2">
                              <span className="block font-sans text-[10px] text-ink-subtle">
                                Креатин
                              </span>
                              <strong className="text-creatine-bright">
                                {autoNorms.creatineGrams} г/день
                              </strong>
                            </div>
                            <div className="rounded-xl bg-surface-raised/70 p-2">
                              <span className="block font-sans text-[10px] text-ink-subtle">
                                Белок
                              </span>
                              <strong className="text-accent-bright">
                                {autoNorms.proteinMin}–{autoNorms.proteinMax} г
                              </strong>
                            </div>
                          </div>
                          <p className="mt-2 text-[10.5px] leading-snug text-ink-subtle">
                            Вода (35 мл/кг + бонус в день тренировки), креатин и КБЖУ
                            пересчитываются автоматически при изменении веса, роста, возраста и
                            цели.
                          </p>
                        </div>

                        {/* Быстрые кнопки «Мой инвентарь» и «Пересчитать программу» */}
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setInventoryMounted(true);
                              setInventoryOpen(true);
                            }}
                            className="btn-subtle flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-surface px-3 text-xs font-extrabold text-ink"
                          >
                            <Dumbbell className="h-3.5 w-3.5 text-accent-bright" />
                            Инвентарь ({state.equipmentInventory.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setGeneratorMounted(true);
                              setGeneratorOpen(true);
                            }}
                            className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold ${
                              profileChangedHint
                                ? 'btn-primary bg-accent text-accent-on'
                                : 'btn-subtle bg-surface text-ink'
                            }`}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            {profileChangedHint ? 'Пересчитать план' : 'План тренировок'}
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <label className="text-[11px] font-semibold text-ink-muted">
                            Цель вес от (кг)
                            <input
                              type="number"
                              step="0.5"
                              value={profile.targetWeightMin}
                              onChange={(e) =>
                                updateProfile({
                                  targetWeightMin: numPatch(
                                    e.target.value,
                                    profile.targetWeightMin,
                                  ),
                                })
                              }
                              className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                            />
                          </label>
                          <label className="text-[11px] font-semibold text-ink-muted">
                            Цель вес до (кг)
                            <input
                              type="number"
                              step="0.5"
                              value={profile.targetWeightMax}
                              onChange={(e) =>
                                updateProfile({
                                  targetWeightMax: numPatch(
                                    e.target.value,
                                    profile.targetWeightMax,
                                  ),
                                })
                              }
                              className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <label className="text-[11px] font-semibold text-ink-muted">
                            Ккал от / до (авто)
                            <div className="mt-1 grid grid-cols-2 gap-1.5">
                              <input
                                type="number"
                                step="50"
                                value={profile.kcalMin}
                                onChange={(e) =>
                                  updateProfile({
                                    kcalMin: numPatch(e.target.value, profile.kcalMin),
                                  })
                                }
                                className="min-h-9 w-full rounded-xl bg-surface px-2 font-mono text-xs text-ink"
                              />
                              <input
                                type="number"
                                step="50"
                                value={profile.kcalMax}
                                onChange={(e) =>
                                  updateProfile({
                                    kcalMax: numPatch(e.target.value, profile.kcalMax),
                                  })
                                }
                                className="min-h-9 w-full rounded-xl bg-surface px-2 font-mono text-xs text-ink"
                              />
                            </div>
                          </label>
                          <label className="text-[11px] font-semibold text-ink-muted">
                            Белок от / до (г)
                            <div className="mt-1 grid grid-cols-2 gap-1.5">
                              <input
                                type="number"
                                step="5"
                                value={profile.proteinMin}
                                onChange={(e) =>
                                  updateProfile({
                                    proteinMin: numPatch(e.target.value, profile.proteinMin),
                                  })
                                }
                                className="min-h-9 w-full rounded-xl bg-surface px-2 font-mono text-xs text-ink"
                              />
                              <input
                                type="number"
                                step="5"
                                value={profile.proteinMax}
                                onChange={(e) =>
                                  updateProfile({
                                    proteinMax: numPatch(e.target.value, profile.proteinMax),
                                  })
                                }
                                className="min-h-9 w-full rounded-xl bg-surface px-2 font-mono text-xs text-ink"
                              />
                            </div>
                          </label>
                        </div>

                        <button
                          type="button"
                          onClick={resetProfile}
                          className="btn-subtle inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1.5 text-[11px] font-semibold text-ink-muted hover:text-ink"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Вернуть стартовые показатели
                        </button>
                      </div>
                    )}
                  </details>
                </section>

                <section className="rounded-[22px] bg-surface-raised/65 p-3.5">
                  <DislikesEditor compact />
                </section>
              </div>
            )}

            {/* ==================== 3. ОБНОВЛЕНИЯ И ДАННЫЕ ==================== */}
            {section === 'data' && (
              <div key="data" className="animate-reveal space-y-4">
                <section className="rounded-[22px] bg-surface-raised/65 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-bright">
                        <Sparkles className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-ink">
                          {availableUpdate
                            ? `Доступна v${availableUpdate.version}`
                            : `Версия v${runningVersion}`}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {isNativeApp()
                            ? 'Прямые OTA-обновления с проверкой SHA-256'
                            : 'Проверка новых релизов'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={checkingUpdate}
                      onClick={() => void handleCheckUpdates()}
                      className="btn-subtle flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-surface px-3 text-xs font-bold text-ink disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`}
                      />
                      {availableUpdate ? 'Обновить' : 'Проверить'}
                    </button>
                  </div>
                  {updateNote && (
                    <p className="mt-2.5 rounded-xl bg-surface px-3 py-2 text-[11px] font-semibold text-ink-muted">
                      {updateNote}
                    </p>
                  )}
                </section>

                <section className="space-y-2.5 rounded-[22px] bg-surface-raised/65 p-3.5">
                  <h3 className="text-xs font-extrabold text-ink">Резервная копия</h3>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleExport}
                      className="btn-subtle flex min-h-10 items-center justify-center gap-1.5 rounded-2xl bg-surface px-3 text-xs font-bold text-ink"
                    >
                      <Download className="h-3.5 w-3.5 text-accent-bright" />
                      Экспорт JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-subtle flex min-h-10 items-center justify-center gap-1.5 rounded-2xl bg-surface px-3 text-xs font-bold text-ink"
                    >
                      <Upload className="h-3.5 w-3.5 text-sage" />
                      Импорт JSON
                    </button>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  {statusMsg && (
                    <p
                      className={`rounded-2xl px-3.5 py-2.5 text-xs font-bold ${
                        statusMsg.kind === 'ok'
                          ? 'bg-sage-soft text-sage'
                          : 'bg-terracotta-soft text-terracotta'
                      }`}
                    >
                      {statusMsg.text}
                    </p>
                  )}

                  {!isNativeApp() && canInstallPwa && (
                    <button
                      type="button"
                      onClick={onInstallPwa}
                      className="btn-primary flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-accent px-3 text-xs font-extrabold text-accent-on"
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      Установить PWA на экран телефона
                    </button>
                  )}
                </section>

                <section className="pt-1">
                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="btn-subtle flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-terracotta-soft px-3 text-xs font-bold text-terracotta"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Сбросить все данные
                    </button>
                  ) : (
                    <div className="animate-reveal space-y-2 rounded-[22px] bg-terracotta-soft p-3.5">
                      <p className="text-xs font-bold text-ink">
                        Удалить историю тренировок, замеров и настроек?
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="btn-subtle min-h-9 rounded-xl bg-surface text-xs font-bold text-ink"
                        >
                          Отмена
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            resetAllData();
                            setConfirmReset(false);
                            setStatusMsg({ kind: 'ok', text: 'Данные сброшены.' });
                          }}
                          className="btn-primary min-h-9 rounded-xl bg-terracotta text-xs font-extrabold text-white"
                        >
                          Сбросить
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </ModalDialog>
      {inventoryMounted && (
        <EquipmentInventorySheet
          open={inventoryOpen}
          onClose={() => setInventoryOpen(false)}
          onOpenProgramGenerator={() => {
            setInventoryOpen(false);
            setGeneratorMounted(true);
            setGeneratorOpen(true);
          }}
        />
      )}
      {generatorMounted && (
        <ProgramGeneratorSheet open={generatorOpen} onClose={() => setGeneratorOpen(false)} />
      )}
    </>
  );
});
