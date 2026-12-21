import { ArrowUpCircle, ChevronDown, Download, ExternalLink, RefreshCw } from 'lucide-react';
import { useRef, useState } from 'react';
import { ModalDialog } from '../../design-system/ModalDialog';
import { isNativeApp } from '../../storage/native';
import { type AppUpdateInfo, installOtaUpdate, type OtaInstallStage } from '../../storage/updater';

interface UpdateSheetProps {
  update: AppUpdateInfo | null;
  currentVersion: string;
  onClose: () => void;
}

const STAGE_LABELS: Record<OtaInstallStage, string> = {
  downloading: 'Скачивание пакета...',
  extracting: 'Проверка SHA-256 и распаковка...',
  applying: 'Применение и перезапуск...',
};

export function UpdateSheet({ update, currentVersion, onClose }: UpdateSheetProps) {
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<OtaInstallStage>('downloading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);

  const lastUpdateRef = useRef<AppUpdateInfo | null>(update);
  if (update) lastUpdateRef.current = update;
  const shownUpdate = update ?? lastUpdateRef.current;

  const canOta = Boolean(isNativeApp() && shownUpdate?.otaZipUrl && shownUpdate?.otaSha256);

  const handleInstallOta = async () => {
    if (!shownUpdate) return;
    setInstalling(true);
    setProgress(4);
    setStage('downloading');
    setErrorMsg(null);
    setErrorDetails(null);
    const res = await installOtaUpdate(shownUpdate, (pct, nextStage) => {
      setProgress(pct);
      setStage(nextStage);
    });
    if (!res.ok) {
      setInstalling(false);
      setErrorMsg(res.error ?? 'Ошибка установки обновления.');
      setErrorDetails(res.technicalDetails ?? null);
    }
  };

  return (
    <ModalDialog
      open={update !== null}
      onClose={() => {
        if (!installing) onClose();
      }}
      title={shownUpdate ? `Обновление v${shownUpdate.version}` : 'Обновление'}
      subtitle={`Установлена v${currentVersion}`}
    >
      {shownUpdate && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl bg-accent-soft p-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-on">
              <ArrowUpCircle className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{shownUpdate.title}</p>
              <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-ink-muted">
                {shownUpdate.notes}
              </p>
            </div>
          </div>

          {installing && (
            <div className="animate-reveal space-y-2 rounded-2xl bg-surface-raised p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-ink">
                <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                  <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-accent-bright" />
                  <span className="truncate">{STAGE_LABELS[stage]}</span>
                </span>
                <span className="shrink-0 metric-inline">{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                <div
                  className="bar-scale-smooth h-full w-full rounded-full bg-accent"
                  style={{ transform: `scaleX(${Math.max(0.04, progress / 100)})` }}
                />
              </div>
              <div className="flex justify-between metric-inline text-[10px] text-ink-subtle">
                <span className={stage === 'downloading' ? 'font-bold text-accent-bright' : ''}>
                  1. Загрузка
                </span>
                <span className={stage === 'extracting' ? 'font-bold text-accent-bright' : ''}>
                  2. Распаковка
                </span>
                <span className={stage === 'applying' ? 'font-bold text-accent-bright' : ''}>
                  3. Запуск
                </span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="animate-reveal space-y-2 rounded-2xl bg-terracotta-soft px-3.5 py-2.5 text-xs">
              <p className="font-bold text-terracotta">{errorMsg}</p>
              {errorDetails && (
                <details className="disclosure">
                  <summary className="flex items-center justify-between gap-2 text-[11px] font-semibold text-ink-muted">
                    <span>Техническая причина</span>
                    <ChevronDown className="disclosure-chevron h-3.5 w-3.5" />
                  </summary>
                  <pre className="mt-1.5 overflow-x-auto rounded-xl bg-surface/80 p-2 font-mono text-[10px] leading-snug whitespace-pre-wrap text-ink-muted">
                    {errorDetails}
                  </pre>
                </details>
              )}
            </div>
          )}

          <div className="space-y-2">
            {canOta && (
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleInstallOta()}
                className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 py-3 text-sm font-semibold text-accent-on disabled:opacity-60"
              >
                <RefreshCw className="h-4 w-4" />
                {installing ? 'Обновляю...' : 'Обновить мгновенно (без APK)'}
              </button>
            )}

            {shownUpdate.apkUrl && (
              <a
                href={shownUpdate.apkUrl}
                target="_blank"
                rel="noreferrer"
                className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold ${
                  canOta
                    ? 'btn-subtle bg-surface-raised text-ink'
                    : 'btn-primary bg-accent text-accent-on'
                }`}
              >
                <Download className="h-4 w-4" />
                Скачать Forma-v{shownUpdate.version}.apk
              </a>
            )}

            <a
              href={shownUpdate.releaseUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-subtle flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-surface-raised/60 px-3 text-xs font-semibold text-ink-muted hover:text-ink"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Открыть релиз на GitHub
            </a>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
