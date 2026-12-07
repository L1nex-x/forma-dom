import {
  Check,
  Copy,
  Download,
  Smartphone,
  Trash2,
  Upload,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { type ChangeEvent, memo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useTimerActions } from '../context/TimerContext';
import { toDateKey } from '../utils/dates';
import { playTimerDoneFeedback } from '../utils/feedback';
import { ModalDialog } from './ModalDialog';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export const SettingsModal = memo(function SettingsModal({ open, onClose }: SettingsModalProps) {
  const {
    state,
    toggleSound,
    toggleVibration,
    exportBackupJson,
    importBackupJson,
    resetAllData,
    canInstallPwa,
    promptInstallPwa,
  } = useApp();
  const { stopTimer } = useTimerActions();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleDownloadBackup = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `forma-backup-${toDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg({ type: 'ok', text: 'Бэкап сохранён на устройство в формате JSON.' });
  };

  const handleCopyBackup = async () => {
    try {
      await navigator.clipboard.writeText(exportBackupJson());
      setCopied(true);
      setStatusMsg({ type: 'ok', text: 'JSON-бэкап скопирован в буфер обмена.' });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatusMsg({ type: 'err', text: 'Не удалось скопировать — скачай файл кнопкой выше.' });
    }
  };

  const handleFileImport = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = importBackupJson(text);
      if (result.ok) {
        setStatusMsg({ type: 'ok', text: 'Данные успешно восстановлены из бэкапа.' });
      } else {
        setStatusMsg({ type: 'err', text: result.error ?? 'Ошибка импорта файла.' });
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        setConfirmReset(false);
        setStatusMsg(null);
        onClose();
      }}
      title="Настройки и бэкап"
      subtitle="Все данные хранятся локально на телефоне · работает офлайн"
    >
      <div className="space-y-5">
        {/* Звук и вибрация таймера */}
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Сигналы таймера
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={toggleSound}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-transform duration-100 active:scale-95 ${
                state.soundEnabled
                  ? 'border-amber/40 bg-amber-soft text-amber-bright'
                  : 'border-white/10 bg-surface-raised text-ink-muted'
              }`}
            >
              {state.soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              <span>Звук {state.soundEnabled ? 'вкл' : 'выкл'}</span>
            </button>

            <button
              type="button"
              onClick={toggleVibration}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-transform duration-100 active:scale-95 ${
                state.vibrationEnabled
                  ? 'border-amber/40 bg-amber-soft text-amber-bright'
                  : 'border-white/10 bg-surface-raised text-ink-muted'
              }`}
            >
              <Vibrate className="h-4 w-4" />
              <span>Вибро {state.vibrationEnabled ? 'вкл' : 'выкл'}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => playTimerDoneFeedback(state.soundEnabled, state.vibrationEnabled)}
            className="w-full rounded-xl border border-white/10 bg-surface-raised py-2.5 text-xs font-semibold text-ink-muted transition-transform duration-100 active:scale-[0.99]"
          >
            Проверить сигнал таймера
          </button>
        </section>

        {/* Бэкап JSON */}
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Резервная копия (JSON)
          </h2>
          <p className="text-xs leading-relaxed text-ink-muted">
            Раз в пару недель сохраняй копию прогресса, чтобы не потерять историю тренировок и веса
            при очистке браузера или смене телефона.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-amber px-4 text-sm font-bold text-[#14120E] transition-transform duration-100 active:scale-95"
            >
              <Download className="h-4 w-4" />
              <span>Экспорт JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-surface-raised px-4 text-sm font-semibold text-ink transition-transform duration-100 active:scale-95"
            >
              <Upload className="h-4 w-4" />
              <span>Импорт JSON</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyBackup()}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-surface px-3 text-xs font-semibold text-ink-muted transition-transform duration-100 active:scale-[0.99]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-sage" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? 'Скопировано в буфер' : 'Скопировать бэкап текстом'}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileImport}
            className="hidden"
          />

          {statusMsg ? (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                statusMsg.type === 'ok'
                  ? 'border-sage/35 bg-sage-soft text-sage'
                  : 'border-terracotta/40 bg-terracotta-soft text-terracotta'
              }`}
            >
              {statusMsg.text}
            </div>
          ) : null}
        </section>

        {/* Установка PWA */}
        <section className="space-y-2.5 rounded-2xl border border-white/10 bg-surface-raised p-3.5">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-amber-bright" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
              Установка на телефон (Android)
            </h2>
          </div>
          {canInstallPwa ? (
            <button
              type="button"
              onClick={() => void promptInstallPwa()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sage px-4 text-sm font-bold text-[#0F1612] transition-transform duration-100 active:scale-95"
            >
              Установить приложение «Форма»
            </button>
          ) : (
            <p className="text-xs leading-relaxed text-ink-muted">
              Открой сайт в Chrome на Android → нажми меню <strong className="text-ink">⋮</strong>{' '}
              справа сверху → <strong className="text-ink">«Установить приложение»</strong> (или
              «Добавить на главный экран»). После установки всё работает полностью без интернета.
            </p>
          )}
        </section>

        {/* Сброс данных */}
        <section className="border-t border-white/10 pt-4">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-terracotta/30 bg-terracotta-soft/60 text-xs font-semibold text-terracotta transition-transform duration-100 active:scale-[0.99]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Сбросить все локальные данные</span>
            </button>
          ) : (
            <div className="space-y-2 rounded-xl border border-terracotta/40 bg-terracotta-soft p-3">
              <p className="text-xs font-medium text-ink">
                Точно удалить историю тренировок, вес и галочки? Сначала лучше сделать экспорт JSON.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-white/15 bg-surface py-2 text-xs font-semibold text-ink"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetAllData();
                    stopTimer();
                    setConfirmReset(false);
                    setStatusMsg({ type: 'ok', text: 'Все данные сброшены к стартовым.' });
                  }}
                  className="rounded-lg bg-terracotta py-2 text-xs font-bold text-white"
                >
                  Да, очистить
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </ModalDialog>
  );
});
