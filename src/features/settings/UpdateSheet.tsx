import { Download, ExternalLink, RefreshCw, Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import { ModalDialog } from '../../design-system/ModalDialog';
import { isNativeApp } from '../../storage/native';
import { type AppUpdateInfo, installOtaUpdate } from '../../storage/updater';

interface UpdateSheetProps {
  update: AppUpdateInfo | null;
  currentVersion: string;
  onClose: () => void;
}

export function UpdateSheet({ update, currentVersion, onClose }: UpdateSheetProps) {
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const lastUpdateRef = useRef<AppUpdateInfo | null>(update);
  if (update) lastUpdateRef.current = update;
  const shownUpdate = update ?? lastUpdateRef.current;

  const canOta = Boolean(isNativeApp() && shownUpdate?.otaZipUrl);

  const handleInstallOta = async () => {
    if (!shownUpdate) return;
    setInstalling(true);
    setProgress(5);
    setErrorMsg(null);
    const res = await installOtaUpdate(shownUpdate, (pct) => setProgress(pct));
    if (!res.ok) {
      setInstalling(false);
      setErrorMsg(res.error ?? 'Ошибка установки обновления.');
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
              <Sparkles className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-ink">{shownUpdate.title}</p>
              <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-ink-muted">
                {shownUpdate.notes}
              </p>
            </div>
          </div>

          {installing && (
            <div className="space-y-1.5 rounded-2xl bg-surface-raised p-3.5">
              <div className="flex items-center justify-between text-xs font-bold text-ink">
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-accent-bright" />
                  Загружаю обновление...
                </span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                <div
                  className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-150"
                  style={{ transform: `scaleX(${Math.max(0.05, progress / 100)})` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="rounded-2xl bg-terracotta-soft px-3.5 py-2.5 text-xs font-bold text-terracotta">
              {errorMsg}
            </p>
          )}

          <div className="space-y-2">
            {canOta && (
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleInstallOta()}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 py-3 text-sm font-extrabold text-accent-on transition-transform duration-100 active:scale-[0.98] disabled:opacity-60"
              >
                <RefreshCw className="h-4 w-4" />
                {installing ? 'Применяю...' : 'Обновить мгновенно (без APK)'}
              </button>
            )}

            {shownUpdate.apkUrl && (
              <a
                href={shownUpdate.apkUrl}
                target="_blank"
                rel="noreferrer"
                className={`btn-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold ${
                  canOta ? 'bg-surface-raised text-ink' : 'bg-accent text-accent-on'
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
              className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-surface-raised/60 px-3 text-xs font-semibold text-ink-muted hover:text-ink"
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
