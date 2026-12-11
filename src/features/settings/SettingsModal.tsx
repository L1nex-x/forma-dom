import {
  Check,
  ChevronDown,
  Download,
  HeartPulse,
  Palette,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Target,
  Trash2,
  Upload,
  Vibrate,
  Volume2,
  Wind,
} from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { SegmentedControl } from '../../design-system/SegmentedControl';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import { ACCENTS, THEMES } from '../../design-system/themes';
import { isNativeApp } from '../../storage/native';
import { parseBackupJson } from '../../storage/storage';
import { type AppUpdateInfo, checkForAppUpdate } from '../../storage/updater';
import type { ColorMode, MotionIntensity } from '../../types/app';
import { toDateKey } from '../../utils/dates';
import { DislikesEditor } from '../nutrition/DislikesEditor';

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

const COLOR_MODE_OPTIONS: { id: ColorMode; label: string }[] = [
  { id: 'vivid', label: 'Живые цвета' },
  { id: 'uniform', label: 'Строгий акцент' },
];

const MOTION_MODE_OPTIONS: { id: MotionIntensity; label: string }[] = [
  { id: 'max', label: 'Максимум' },
  { id: 'moderate', label: 'Умеренные' },
  { id: 'calm', label: 'Спокойные' },
];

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
    updateProfile,
    resetProfile,
    setTheme,
    setAccent,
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
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [profileOpen, setProfileOpen] = useState(initialExpandProfile);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateNote, setUpdateNote] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setProfileOpen(initialExpandProfile);
      setUpdateNote(null);
    }
  }, [open, initialExpandProfile]);

  const profile = state.profile;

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
    setStatusMsg({ kind: 'ok', text: 'Бэкап JSON сохранён на устройство.' });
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
    <ModalDialog
      open={open}
      onClose={() => {
        setConfirmReset(false);
        onClose();
      }}
      title="Настройки и оформление"
      subtitle={`Форма v${runningVersion} · 100% офлайн`}
    >
      {!open ? null : (
        <div className="space-y-4">
          {/* 1. Обновления приложения (OTA + GitHub Releases) */}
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
                      ? 'Встроенные OTA-обновления без APK'
                      : 'Проверка новых версий через GitHub'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={checkingUpdate}
                onClick={() => void handleCheckUpdates()}
                className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-surface px-3 text-xs font-bold text-ink active:scale-[0.95] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                {availableUpdate ? 'Обновить' : 'Проверить'}
              </button>
            </div>
            {updateNote && (
              <p className="mt-2.5 rounded-xl bg-surface px-3 py-2 text-[11px] font-semibold text-ink-muted">
                {updateNote}
              </p>
            )}
          </section>

          {/* 2. Темы (8 шт.), Акценты (12 шт.) и Режим живых цветов */}
          <section className="space-y-3.5 rounded-[22px] bg-surface-raised/65 p-3.5">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-accent-bright" />
              <h3 className="text-xs font-extrabold tracking-wide text-ink-subtle uppercase">
                Тема оформления ({THEMES.length})
              </h3>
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

            {/* 12 акцентных цветов — круглые свотчи */}
            <div className="pt-1">
              <p className="text-[11px] font-bold text-ink-muted">
                Акцентный цвет ({ACCENTS.length})
              </p>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {ACCENTS.map((accent) => {
                  const active = state.appearance.accent === accent.id;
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

            {/* Режим живых цветов по разделам vs строгий единый акцент */}
            <div className="space-y-2 border-t border-line pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-ink-muted">Палитра разделов</p>
                <span className="text-[10px] text-ink-subtle">
                  {state.appearance.colorMode === 'vivid'
                    ? 'Креатин · Вода · Сон в своих цветах'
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

            {/* Плотность и шрифт */}
            <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
              <div>
                <p className="text-[11px] font-semibold text-ink-muted">Плотность</p>
                <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1">
                  <button
                    type="button"
                    onClick={() => setDensity('standard')}
                    className={`rounded-xl py-1.5 text-[11px] font-bold ${
                      state.appearance.density === 'standard'
                        ? 'bg-accent text-accent-on'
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
                        ? 'bg-accent text-accent-on'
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
                        ? 'bg-accent text-accent-on'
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
                        ? 'bg-accent text-accent-on'
                        : 'text-ink-muted'
                    }`}
                  >
                    Крупнее
                  </button>
                </div>
              </div>
            </div>

            {/* Режим интенсивности анимаций и частиц (3 уровня) */}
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

          {/* 3. Редактор «Мои показатели (Точка А и цели)» */}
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
                    <h3 className="text-xs font-extrabold tracking-wide text-ink uppercase">
                      Мои показатели и цели
                    </h3>
                    <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                      {profile.age} лет · {profile.heightCm} см · {profile.startWeightKg} →{' '}
                      {profile.targetWeightMin}–{profile.targetWeightMax} кг
                    </p>
                  </div>
                </div>
                <ChevronDown className="disclosure-chevron h-4 w-4 shrink-0 text-ink-subtle" />
              </summary>

              {profileOpen && (
                <div className="mt-3 space-y-3 border-t border-line pt-3">
                  <label className="block text-[11px] font-semibold text-ink-muted">
                    Главная цель
                    <input
                      type="text"
                      value={profile.goalTitle}
                      onChange={(e) => updateProfile({ goalTitle: e.target.value })}
                      className="mt-1 min-h-9 w-full rounded-xl bg-surface px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                    />
                  </label>

                  <div className="grid grid-cols-3 gap-2">
                    <label className="text-[11px] font-semibold text-ink-muted">
                      Возраст
                      <input
                        type="number"
                        min={12}
                        max={99}
                        value={profile.age}
                        onChange={(e) =>
                          updateProfile({ age: Math.round(numPatch(e.target.value, profile.age)) })
                        }
                        className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-ink-muted">
                      Рост (см)
                      <input
                        type="number"
                        step="0.5"
                        value={profile.heightCm}
                        onChange={(e) =>
                          updateProfile({ heightCm: numPatch(e.target.value, profile.heightCm) })
                        }
                        className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-ink-muted">
                      Старт (кг)
                      <input
                        type="number"
                        step="0.1"
                        value={profile.startWeightKg}
                        onChange={(e) =>
                          updateProfile({
                            startWeightKg: numPatch(e.target.value, profile.startWeightKg),
                          })
                        }
                        className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                      />
                    </label>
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
                            targetWeightMin: numPatch(e.target.value, profile.targetWeightMin),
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
                            targetWeightMax: numPatch(e.target.value, profile.targetWeightMax),
                          })
                        }
                        className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] font-semibold text-ink-muted">
                      Ккал от / до
                      <div className="mt-1 grid grid-cols-2 gap-1.5">
                        <input
                          type="number"
                          step="50"
                          value={profile.kcalMin}
                          onChange={(e) =>
                            updateProfile({ kcalMin: numPatch(e.target.value, profile.kcalMin) })
                          }
                          className="min-h-9 w-full rounded-xl bg-surface px-2 font-mono text-xs text-ink"
                        />
                        <input
                          type="number"
                          step="50"
                          value={profile.kcalMax}
                          onChange={(e) =>
                            updateProfile({ kcalMax: numPatch(e.target.value, profile.kcalMax) })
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

                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] font-semibold text-ink-muted">
                      Жиры от / до (г)
                      <div className="mt-1 grid grid-cols-2 gap-1.5">
                        <input
                          type="number"
                          step="5"
                          value={profile.fatMin}
                          onChange={(e) =>
                            updateProfile({ fatMin: numPatch(e.target.value, profile.fatMin) })
                          }
                          className="min-h-9 w-full rounded-xl bg-surface px-2 font-mono text-xs text-ink"
                        />
                        <input
                          type="number"
                          step="5"
                          value={profile.fatMax}
                          onChange={(e) =>
                            updateProfile({ fatMax: numPatch(e.target.value, profile.fatMax) })
                          }
                          className="min-h-9 w-full rounded-xl bg-surface px-2 font-mono text-xs text-ink"
                        />
                      </div>
                    </label>
                    <label className="text-[11px] font-semibold text-ink-muted">
                      Углеводы от / до (г)
                      <div className="mt-1 grid grid-cols-2 gap-1.5">
                        <input
                          type="number"
                          step="10"
                          value={profile.carbsMin}
                          onChange={(e) =>
                            updateProfile({ carbsMin: numPatch(e.target.value, profile.carbsMin) })
                          }
                          className="min-h-9 w-full rounded-xl bg-surface px-2 font-mono text-xs text-ink"
                        />
                        <input
                          type="number"
                          step="10"
                          value={profile.carbsMax}
                          onChange={(e) =>
                            updateProfile({ carbsMax: numPatch(e.target.value, profile.carbsMax) })
                          }
                          className="min-h-9 w-full rounded-xl bg-surface px-2 font-mono text-xs text-ink"
                        />
                      </div>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] font-semibold text-ink-muted">
                      Вода (л / день)
                      <input
                        type="number"
                        step="0.1"
                        value={profile.waterLiters}
                        onChange={(e) =>
                          updateProfile({
                            waterLiters: numPatch(e.target.value, profile.waterLiters),
                          })
                        }
                        className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-ink-muted">
                      Креатин (г / день)
                      <input
                        type="number"
                        step="1"
                        value={profile.creatineGrams}
                        onChange={(e) =>
                          updateProfile({
                            creatineGrams: numPatch(e.target.value, profile.creatineGrams),
                          })
                        }
                        className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={resetProfile}
                    className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1.5 text-[11px] font-semibold text-ink-muted hover:text-ink"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Вернуть стартовые показатели
                  </button>
                </div>
              )}
            </details>
          </section>

          {/* 4. Блоки и подсказки */}
          <section className="space-y-3 rounded-[22px] bg-surface-raised/65 p-3.5">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-accent-bright" />
              <h3 className="text-xs font-extrabold tracking-wide text-ink-subtle uppercase">
                Блоки и подсказки
              </h3>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ink">Памятка про столовую</p>
                  <p className="text-[11px] text-ink-subtle">
                    «Что делать, если дали рыбу, сосиски или нелюбимое мясо»
                  </p>
                </div>
                <ToggleSwitch
                  checked={state.tips.showCafeteriaWarning}
                  onChange={() => toggleTip('showCafeteriaWarning')}
                  label="Показывать памятку про столовую"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ink">Напоминание про сон</p>
                  <p className="text-[11px] text-ink-subtle">Плитка сна 22:45–6:40 на «Сегодня»</p>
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
                    Совет усложнять упражнение после 2 успешных тренировок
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
                    Напоминание не трогать глаза после грифа в технике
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

          {/* 5. Нелюбимые продукты */}
          <section className="rounded-[22px] bg-surface-raised/65 p-3.5">
            <DislikesEditor compact />
          </section>

          {/* 6. Режим и устройство */}
          <section className="space-y-3 rounded-[22px] bg-surface-raised/65 p-3.5">
            <h3 className="text-xs font-extrabold tracking-wide text-ink-subtle uppercase">
              Режим и устройство
            </h3>

            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <HeartPulse className="h-4 w-4 shrink-0 text-steel" />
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
                  <p className="text-[11px] text-ink-subtle">
                    Во время активной тренировки и таймера
                  </p>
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

          {/* 7. Бэкап данных */}
          <section className="space-y-2.5 rounded-[22px] bg-surface-raised/65 p-3.5">
            <h3 className="text-xs font-extrabold tracking-wide text-ink-subtle uppercase">
              Данные и бэкап (JSON)
            </h3>
            <p className="text-[11px] leading-snug text-ink-muted">
              Все данные хранятся локально. Старые бэкапы импортируются без потерь.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-2xl bg-surface px-3 text-xs font-bold text-ink active:scale-[0.96]"
              >
                <Download className="h-3.5 w-3.5 text-accent-bright" />
                Экспорт JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-2xl bg-surface px-3 text-xs font-bold text-ink active:scale-[0.96]"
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
                className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-accent px-3 text-xs font-extrabold text-accent-on active:scale-[0.98]"
              >
                <Smartphone className="h-3.5 w-3.5" />
                Установить PWA на экран телефона
              </button>
            )}
          </section>

          {/* Сброс данных */}
          <section className="pt-1">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-terracotta-soft px-3 text-xs font-bold text-terracotta active:scale-[0.98]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Сбросить все данные
              </button>
            ) : (
              <div className="space-y-2 rounded-[22px] bg-terracotta-soft p-3.5">
                <p className="text-xs font-bold text-ink">
                  Точно удалить всю историю тренировок, замеров и настроек?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-9 rounded-xl bg-surface text-xs font-bold text-ink"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetAllData();
                      setConfirmReset(false);
                      setStatusMsg({ kind: 'ok', text: 'Данные сброшены к начальному состоянию.' });
                    }}
                    className="min-h-9 rounded-xl bg-terracotta text-xs font-extrabold text-white"
                  >
                    Да, сбросить
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </ModalDialog>
  );
});
