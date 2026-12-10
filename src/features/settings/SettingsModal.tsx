import {
  Check,
  Download,
  HeartPulse,
  Palette,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Upload,
  Vibrate,
  Volume2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import { ACCENTS, THEMES } from '../../design-system/themes';
import { isNativeApp } from '../../storage/native';
import { parseBackupJson } from '../../storage/storage';
import { toDateKey } from '../../utils/dates';
import { DislikesEditor } from '../nutrition/DislikesEditor';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

export function SettingsModal({ open, onClose, canInstallPwa, onInstallPwa }: SettingsModalProps) {
  const {
    state,
    setTheme,
    setAccent,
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
      subtitle="Форма v2.0.0 · 100% офлайн"
    >
      <div className="space-y-4">
        {/* 1. Темы и акцент */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface-raised/55 p-3.5">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-accent-bright" />
            <h3 className="text-xs font-bold tracking-wider text-ink-subtle uppercase">
              Тема оформления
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
                  className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-transform duration-100 active:scale-[0.98] ${
                    active
                      ? 'border-accent bg-accent-soft'
                      : 'border-line bg-surface hover:border-line-strong'
                  }`}
                >
                  <span
                    className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line-strong"
                    style={{ backgroundColor: theme.swatchBg }}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-sm"
                      style={{ backgroundColor: theme.swatchSurface }}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold text-ink">{theme.name}</span>
                    <span className="block truncate text-[10px] text-ink-muted">
                      {theme.shortDesc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Акцентный цвет */}
          <div className="pt-1">
            <p className="text-[11px] font-semibold text-ink-muted">Акцентный цвет</p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {ACCENTS.map((accent) => {
                const active = state.appearance.accent === accent.id;
                return (
                  <button
                    key={accent.id}
                    type="button"
                    onClick={() => setAccent(accent.id)}
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-transform duration-100 active:scale-[0.97] ${
                      active
                        ? 'border-accent bg-accent-soft text-accent-bright'
                        : 'border-line bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    <span
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                      style={{ backgroundColor: accent.swatchHex }}
                    >
                      {active && <Check className="h-2.5 w-2.5 stroke-[3] text-white" />}
                    </span>
                    <span className="truncate">{accent.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Плотность и размер шрифта */}
          <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
            <div>
              <p className="text-[11px] font-semibold text-ink-muted">Плотность</p>
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
                <button
                  type="button"
                  onClick={() => setDensity('standard')}
                  className={`rounded-lg py-1.5 text-[11px] font-semibold ${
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
                  className={`rounded-lg py-1.5 text-[11px] font-semibold ${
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
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
                <button
                  type="button"
                  onClick={() => setFontSize('normal')}
                  className={`rounded-lg py-1.5 text-[11px] font-semibold ${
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
                  className={`rounded-lg py-1.5 text-[11px] font-semibold ${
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
        </section>

        {/* 2. Управление блоками и подсказками */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface-raised/55 p-3.5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-accent-bright" />
            <h3 className="text-xs font-bold tracking-wider text-ink-subtle uppercase">
              Блоки и подсказки
            </h3>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">Памятка про столовую</p>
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
                <p className="text-xs font-semibold text-ink">Напоминание про сон</p>
                <p className="text-[11px] text-ink-subtle">Блок отбоя 22:45–23:00 на «Сегодня»</p>
              </div>
              <ToggleSwitch
                checked={state.tips.showSleepHint}
                onChange={() => toggleTip('showSleepHint')}
                label="Показывать блок сна"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">Подсказки прогрессии</p>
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
                <p className="text-xs font-semibold text-ink">Памятка про глаза и линзы</p>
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

        {/* 3. Нелюбимые продукты */}
        <section className="rounded-2xl border border-line bg-surface-raised/55 p-3.5">
          <DislikesEditor compact />
        </section>

        {/* 4. Режим и системные опции */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface-raised/55 p-3.5">
          <h3 className="text-xs font-bold tracking-wider text-ink-subtle uppercase">
            Режим и устройство
          </h3>

          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <HeartPulse className="h-4 w-4 shrink-0 text-steel" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">Режим «Болею / Пауза»</p>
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
                <p className="text-xs font-semibold text-ink">Не выключать экран</p>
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
              <span className="text-xs font-semibold text-ink">Звук таймера</span>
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
              <span className="text-xs font-semibold text-ink">Вибрация (Haptics)</span>
            </div>
            <ToggleSwitch
              checked={state.vibrationEnabled}
              onChange={toggleVibration}
              label="Вибрация"
            />
          </div>
        </section>

        {/* 5. Бэкап и перенос данных */}
        <section className="space-y-2.5 rounded-2xl border border-line bg-surface-raised/55 p-3.5">
          <h3 className="text-xs font-bold tracking-wider text-ink-subtle uppercase">
            Данные и бэкап (JSON)
          </h3>
          <p className="text-[11px] leading-snug text-ink-muted">
            Все данные хранятся локально на телефоне. Старые бэкапы v1/v2 импортируются без потерь.
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3 text-xs font-semibold text-ink active:scale-[0.97]"
            >
              <Download className="h-3.5 w-3.5 text-accent-bright" />
              Экспорт JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3 text-xs font-semibold text-ink active:scale-[0.97]"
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
              className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                statusMsg.kind === 'ok'
                  ? 'border border-sage/35 bg-sage-soft text-sage'
                  : 'border border-terracotta/35 bg-terracotta-soft text-terracotta'
              }`}
            >
              {statusMsg.text}
            </p>
          )}

          {!isNativeApp() && canInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-bold text-accent-on active:scale-[0.98]"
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
              className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-terracotta/35 bg-surface px-3 text-xs font-semibold text-terracotta active:scale-[0.98]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Сбросить все данные
            </button>
          ) : (
            <div className="space-y-2 rounded-2xl border border-terracotta/50 bg-terracotta-soft p-3">
              <p className="text-xs font-semibold text-ink">
                Точно удалить всю историю тренировок и замеров? Перед этим лучше сделать Экспорт
                JSON.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-9 rounded-xl border border-line-strong bg-surface text-xs font-semibold text-ink"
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
                  className="min-h-9 rounded-xl bg-terracotta text-xs font-bold text-white"
                >
                  Да, сбросить
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </ModalDialog>
  );
}
