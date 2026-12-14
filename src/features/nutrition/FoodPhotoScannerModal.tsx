import {
  AlertCircle,
  Ban,
  Camera,
  FileText,
  Flashlight,
  FlashlightOff,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  SwitchCamera,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import {
  analyzeFoodPhoto,
  type CompressedPhoto,
  captureVideoFrameForVision,
  compressImageForVision,
  type FoodPhotoAnalysisResult,
} from '../../utils/foodVision';

interface FoodPhotoScannerModalProps {
  open: boolean;
  initialFile: File | null;
  onClose: () => void;
  onSaved?: () => void;
}

const PORTION_MULTIPLIERS = [0.5, 0.75, 1, 1.25, 1.5];

const CONFIDENCE_LABELS: Record<'high' | 'medium' | 'low', { text: string; cls: string }> = {
  high: { text: 'Высокая точность', cls: 'bg-sage-soft text-sage' },
  medium: { text: 'Средняя точность', cls: 'bg-accent-soft text-accent-bright' },
  low: { text: 'Ориентировочно', cls: 'bg-terracotta-soft text-terracotta' },
};

type CameraState = 'starting' | 'live' | 'unavailable';

/**
 * Встроенная камера и ИИ-сканер блюд «Формы» (v4.2):
 * — живой видоискатель прямо внутри приложения (getUserMedia, вспышка, переключение камеры);
 * — мгновенное освобождение MediaStream после снимка или закрытия;
 * — жёсткая блокировка несъедобных предметов (isEdible === false → кнопка добавления скрыта);
 * — связка «Фото + состав блюда» до и после съёмки + пересчёт;
 * — точный ручной ввод граммовки (inputMode="numeric") с мгновенным пересчётом КБЖУ.
 */
export function FoodPhotoScannerModal({
  open,
  initialFile,
  onClose,
  onSaved,
}: FoodPhotoScannerModalProps) {
  const { addFreeFoodEntries } = useApp();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackCameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const compositionInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<CameraState>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);

  const [compositionOpen, setCompositionOpen] = useState(false);
  const [compositionText, setCompositionText] = useState('');

  const [photo, setPhoto] = useState<CompressedPhoto | null>(null);
  const [status, setStatus] = useState<'camera' | 'compressing' | 'analyzing' | 'ready' | 'error'>(
    'camera',
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<FoodPhotoAnalysisResult | null>(null);
  const [dishName, setDishName] = useState('');
  const [scale, setScale] = useState(1);
  const [gramsText, setGramsText] = useState('');
  const [gramsOverride, setGramsOverride] = useState<number | null>(null);

  const stopCameraStream = useCallback(() => {
    const activeStream = streamRef.current;
    if (activeStream) {
      for (const track of activeStream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const startCameraStream = useCallback(
    async (targetFacing: 'environment' | 'user' = facingMode) => {
      stopCameraStream();
      setCameraError(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraState('unavailable');
        setCameraError('Встроенная камера не поддерживается в этом браузере.');
        return;
      }

      setCameraState('starting');
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
        } catch {
          // Фолбэк на любую доступную камеру, если конкретный facingMode недоступен
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
          };
          setTorchSupported(Boolean(caps.torch));
        } else {
          setTorchSupported(false);
        }

        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          // Не блокируем интерфейс на медленных Android WebView: запускаем play с таймаутом
          await Promise.race([
            videoEl.play().catch(() => {}),
            new Promise((resolve) => window.setTimeout(resolve, 450)),
          ]);
        }
        setCameraState('live');
      } catch (err) {
        stopCameraStream();
        setCameraState('unavailable');
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setCameraError('Доступ к камере запрещён — разреши его или выбери фото из галереи.');
        } else {
          setCameraError('Камера недоступна — можно выбрать снимок из галереи.');
        }
      }
    },
    [facingMode, stopCameraStream],
  );

  const runPhotoAnalysis = useCallback(async (compressed: CompressedPhoto, hint?: string) => {
    setErrorMsg(null);
    setResult(null);
    setScale(1);
    setGramsOverride(null);
    setGramsText('');
    setPhoto(compressed);
    setStatus('analyzing');
    try {
      const analyzed = await analyzeFoodPhoto(compressed, hint);
      setResult(analyzed);
      if (analyzed.isEdible) {
        setDishName(analyzed.dishName);
        setGramsText(String(analyzed.grams));
      }
      setStatus('ready');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось распознать блюдо.');
    }
  }, []);

  const runFileAnalysis = useCallback(
    async (targetFile: File, hint?: string) => {
      stopCameraStream();
      setErrorMsg(null);
      setResult(null);
      setStatus('compressing');
      try {
        const compressed = await compressImageForVision(targetFile);
        await runPhotoAnalysis(compressed, hint);
      } catch (err) {
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : 'Не удалось обработать фото.');
      }
    },
    [runPhotoAnalysis, stopCameraStream],
  );

  // Открытие / закрытие модалки: запуск камеры или анализ переданного файла
  useEffect(() => {
    if (!open) {
      stopCameraStream();
      return;
    }

    if (initialFile) {
      void runFileAnalysis(initialFile, compositionText);
    } else if (!photo || status === 'camera') {
      setStatus('camera');
      setErrorMsg(null);
      const timer = window.setTimeout(() => {
        void startCameraStream(facingMode);
      }, 90);
      return () => window.clearTimeout(timer);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFile]);

  // Гарантированно освобождаем камеру при размонтировании
  useEffect(() => () => stopCameraStream(), [stopCameraStream]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleSwitchFacing = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    void startCameraStream(next);
  };

  const handleCaptureShutter = () => {
    const video = videoRef.current;
    if (!video || cameraState !== 'live') return;
    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 140);
    try {
      const captured = captureVideoFrameForVision(video);
      stopCameraStream();
      void runPhotoAnalysis(captured, compositionText);
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось сделать снимок.');
    }
  };

  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void runFileAnalysis(file, compositionText);
  };

  const handleRetake = () => {
    setPhoto(null);
    setResult(null);
    setErrorMsg(null);
    setScale(1);
    setGramsOverride(null);
    setGramsText('');
    setStatus('camera');
    window.setTimeout(() => {
      void startCameraStream(facingMode);
    }, 60);
  };

  const handleRecalculateWithComposition = () => {
    if (!photo) return;
    void runPhotoAnalysis(photo, compositionText);
  };

  const baseGrams = result?.isEdible ? Math.max(10, result.grams) : 0;
  const adjustedGrams = result?.isEdible
    ? Math.max(
        5,
        Math.min(3000, Math.round(gramsOverride !== null ? gramsOverride : baseGrams * scale)),
      )
    : 0;
  const effectiveRatio = baseGrams > 0 ? adjustedGrams / baseGrams : 1;
  const adjustedKcal = result?.isEdible ? Math.round(result.kcal * effectiveRatio) : 0;
  const adjustedProtein = result?.isEdible ? Math.round(result.protein * effectiveRatio) : 0;
  const adjustedFat = result?.isEdible ? Math.round(result.fat * effectiveRatio) : 0;
  const adjustedCarbs = result?.isEdible ? Math.round(result.carbs * effectiveRatio) : 0;

  const applyManualGramsValue = (rawStr: string) => {
    const digits = rawStr.replace(/[^\d]/g, '').slice(0, 4);
    setGramsText(digits);
    if (!digits) return;
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      setGramsOverride(Math.max(5, Math.min(3000, parsed)));
    }
  };

  const nudgeGrams = (delta: number) => {
    const next = Math.max(5, Math.min(3000, adjustedGrams + delta));
    setGramsOverride(next);
    setGramsText(String(next));
  };

  const handleSelectMultiplier = (m: number) => {
    setGramsOverride(null);
    setScale(m);
    if (baseGrams > 0) {
      setGramsText(String(Math.max(5, Math.round(baseGrams * m))));
    }
  };

  const handleConfirmAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!result?.isEdible) return;
    addFreeFoodEntries([
      {
        name: dishName.trim() || result.dishName,
        grams: adjustedGrams,
        unitSummary: `${adjustedGrams} г`,
        kcal: adjustedKcal,
        protein: adjustedProtein,
        fat: adjustedFat,
        carbs: adjustedCarbs,
        source: 'photo',
        components: result.components,
        confidence: result.confidence,
      },
    ]);
    emitParticlesFromEvent(e, 'meal');
    stopCameraStream();
    setPhoto(null);
    setResult(null);
    setCompositionText('');
    setCompositionOpen(false);
    setStatus('camera');
    onSaved?.();
    onClose();
  };

  const handleCloseClean = () => {
    if (status === 'analyzing' || status === 'compressing') return;
    stopCameraStream();
    setErrorMsg(null);
    setPhoto(null);
    setResult(null);
    setStatus('camera');
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={handleCloseClean}
      title={status === 'camera' ? 'Камера блюда' : 'Разбор блюда'}
      subtitle={
        status === 'camera'
          ? 'Наведи на тарелку и сними'
          : photo
            ? `Снимок ${photo.sizeKb} КБ · ${photo.width}×${photo.height}`
            : 'Оценка КБЖУ'
      }
    >
      {() => (
        <div className="space-y-3.5 pb-1">
          {/* Скрытые системные пикеры (галерея и аппаратный fallback камеры) */}
          <input
            ref={fallbackCameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePickFile}
            className="hidden"
            aria-label="Системная камера"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handlePickFile}
            className="hidden"
            aria-label="Выбрать фото из галереи"
          />

          {/* ==================== 1. ЖИВОЙ ВИДОИСКАТЕЛЬ ВСТРОЕННОЙ КАМЕРЫ ==================== */}
          {status === 'camera' && (
            <div className="animate-reveal space-y-3">
              <div className="relative aspect-[3/4] max-h-[54dvh] w-full overflow-hidden rounded-[26px] bg-black">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`h-full w-full object-cover ${
                    cameraState === 'live' ? 'opacity-100' : 'opacity-0'
                  }`}
                />

                {/* Рамка кадрирования при живой камере (ниже верхней панели кнопок) */}
                {cameraState === 'live' && (
                  <div
                    className="pointer-events-none absolute inset-x-6 top-14 bottom-6"
                    aria-hidden="true"
                  >
                    <span className="absolute top-0 left-0 h-6 w-6 rounded-tl-xl border-t-2 border-l-2 border-white/80" />
                    <span className="absolute top-0 right-0 h-6 w-6 rounded-tr-xl border-t-2 border-r-2 border-white/80" />
                    <span className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-xl border-b-2 border-l-2 border-white/80" />
                    <span className="absolute right-0 bottom-0 h-6 w-6 rounded-br-xl border-r-2 border-b-2 border-white/80" />
                  </div>
                )}

                {/* Мягкая вспышка затвора (120 Гц, только opacity) */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-150 ${
                    shutterFlash ? 'opacity-70' : 'opacity-0'
                  }`}
                />

                {/* Верхние кнопки на видоискателе (вспышка + поворот камеры) */}
                {cameraState === 'live' && (
                  <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-black/60 px-3 py-1 text-[11px] font-bold text-white/90">
                      Наведи на блюдо
                    </span>
                    <div className="flex items-center gap-1.5">
                      {torchSupported && (
                        <button
                          type="button"
                          onClick={() => void handleToggleTorch()}
                          className={`flex h-9 w-9 items-center justify-center rounded-full transition-transform duration-100 active:scale-90 ${
                            torchOn
                              ? 'bg-accent text-accent-on'
                              : 'bg-black/60 text-white hover:bg-black/75'
                          }`}
                          aria-label={torchOn ? 'Выключить фонарик' : 'Включить фонарик'}
                        >
                          {torchOn ? (
                            <Flashlight className="h-4 w-4" />
                          ) : (
                            <FlashlightOff className="h-4 w-4" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleSwitchFacing}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white transition-transform duration-100 active:scale-90"
                        aria-label="Переключить камеру"
                      >
                        <SwitchCamera className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Состояние загрузки камеры */}
                {cameraState === 'starting' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-raised text-ink-muted">
                    <RefreshCw className="h-5 w-5 animate-spin text-accent-bright" />
                    <p className="text-xs font-bold">Запускаю камеру…</p>
                  </div>
                )}

                {/* Фолбэк, если камера аппаратно недоступна / отказано в доступе */}
                {cameraState === 'unavailable' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface-raised p-5 text-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-accent-bright">
                      <Camera className="h-5 w-5" />
                    </span>
                    <div className="space-y-1">
                      <p className="text-sm font-extrabold text-ink">Камера не открылась</p>
                      <p className="text-xs text-ink-muted">
                        {cameraError ?? 'Выбери фото из галереи или открой системную камеру.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void startCameraStream(facingMode)}
                        className="btn-subtle inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-surface px-3.5 text-xs font-bold text-ink"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Повторить
                      </button>
                      <button
                        type="button"
                        onClick={() => fallbackCameraInputRef.current?.click()}
                        className="btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-extrabold text-accent-on"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Системная камера
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Поле уточнения состава прямо на экране камеры */}
              {(compositionOpen || compositionText.trim().length > 0) && (
                <div className="animate-reveal relative">
                  <input
                    ref={compositionInputRef}
                    type="text"
                    value={compositionText}
                    onChange={(e) => setCompositionText(e.target.value)}
                    placeholder="Состав: напр. макароны с курицей на масле и сыр"
                    aria-label="Уточнить состав блюда"
                    className="min-h-11 w-full rounded-2xl bg-surface-raised py-2 pr-9 pl-3.5 text-xs font-medium text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                  {compositionText && (
                    <button
                      type="button"
                      onClick={() => setCompositionText('')}
                      className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-ink-muted hover:text-ink"
                      aria-label="Очистить состав"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Нижняя эргономичная панель камеры (в зоне большого пальца) */}
              <div className="flex items-center justify-between gap-3 px-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="btn-subtle flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl bg-surface-raised px-2 py-1.5 text-ink"
                >
                  <ImagePlus className="h-4.5 w-4.5 text-accent-bright" />
                  <span className="text-[10.5px] font-bold">Галерея</span>
                </button>

                <button
                  type="button"
                  onClick={handleCaptureShutter}
                  disabled={cameraState !== 'live'}
                  aria-label="Снять фото блюда"
                  className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full border-[3px] border-accent bg-surface-raised p-1 transition-transform duration-100 active:scale-[0.91] disabled:opacity-40"
                >
                  <span className="h-full w-full rounded-full bg-accent" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCompositionOpen((v) => !v);
                    window.setTimeout(() => compositionInputRef.current?.focus(), 60);
                  }}
                  className={`btn-subtle relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1.5 ${
                    compositionText.trim()
                      ? 'bg-accent-soft text-accent-bright'
                      : 'bg-surface-raised text-ink'
                  }`}
                >
                  <FileText className="h-4.5 w-4.5" />
                  <span className="text-[10.5px] font-bold">Состав</span>
                  {compositionText.trim() && (
                    <span
                      className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-accent"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* ==================== 2. МИНИАТЮРА ФОТО + ПРОГРЕСС АНАЛИЗА ==================== */}
          {status !== 'camera' && photo && (
            <div className="relative overflow-hidden rounded-[22px] bg-surface-raised">
              <img
                src={photo.previewDataUrl}
                alt="Снимок блюда"
                className="max-h-52 w-full object-cover"
              />
              {(status === 'analyzing' || status === 'compressing') && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60">
                  <div className="scan-beam absolute inset-x-4 top-0 h-0.5 bg-accent" />
                  <div className="inline-flex items-center gap-2 rounded-full bg-surface/95 px-4 py-2 text-xs font-extrabold text-ink">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-accent-bright" />
                    {status === 'compressing' ? 'Подготавливаю фото…' : 'Анализирую блюдо и КБЖУ…'}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== 3. ОШИБКА СЕТИ / АНАЛИЗА ==================== */}
          {status === 'error' && errorMsg && (
            <div className="animate-reveal space-y-3 rounded-2xl bg-terracotta-soft p-4">
              <div className="flex items-start gap-2.5 text-xs text-terracotta">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="leading-snug font-bold">{errorMsg}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleRetake}
                  className="btn-subtle flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-surface text-xs font-bold text-ink"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Переснять
                </button>
                {photo && (
                  <button
                    type="button"
                    onClick={handleRecalculateWithComposition}
                    className="btn-primary flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-accent text-xs font-extrabold text-accent-on"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Повторить
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ==================== 4. ЖЁСТКАЯ БЛОКИРОВКА НЕСЪЕДОБНОГО (isEdible === false) ==================== */}
          {status === 'ready' && result && !result.isEdible && (
            <div className="animate-reveal space-y-3.5">
              <div className="rounded-[22px] bg-terracotta-soft p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-surface text-terracotta">
                    <Ban className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-ink">Это не похоже на еду</p>
                    <p className="mt-1 text-xs leading-relaxed font-semibold text-terracotta">
                      {result.rejectionReason ?? 'В кадре не найдено съедобного блюда или напитка.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Если блюдо в контейнере или плохо видно — можно дописать состав и перепроверить */}
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={compositionText}
                  onChange={(e) => setCompositionText(e.target.value)}
                  placeholder="Если это еда в контейнере — напиши состав…"
                  aria-label="Уточнить состав блюда"
                  className="min-h-10 min-w-0 flex-1 rounded-xl bg-surface-raised px-3 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <button
                  type="button"
                  disabled={!compositionText.trim()}
                  onClick={handleRecalculateWithComposition}
                  className="btn-subtle shrink-0 rounded-xl bg-surface-raised px-3 text-xs font-bold text-ink disabled:opacity-40"
                >
                  Уточнить
                </button>
              </div>

              {/* Кнопка «Добавить в день» намеренно отсутствует! */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleRetake}
                  className="btn-primary flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-xs font-extrabold text-accent-on"
                >
                  <Camera className="h-4 w-4" />
                  Переснять
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="btn-subtle flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-surface-raised px-4 text-xs font-extrabold text-ink"
                >
                  <ImagePlus className="h-4 w-4 text-accent-bright" />
                  Из галереи
                </button>
              </div>
            </div>
          )}

          {/* ==================== 5. РЕЗУЛЬТАТ СЪЕДОБНОГО БЛЮДА ==================== */}
          {status === 'ready' && result && result.isEdible && (
            <div className="animate-reveal space-y-3.5">
              {/* Статус точности + пересъёмка + редактируемое название */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                      CONFIDENCE_LABELS[result.confidence].cls
                    }`}
                  >
                    {CONFIDENCE_LABELS[result.confidence].text}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleRetake}
                      className="text-[11px] font-bold text-ink-muted hover:text-ink"
                    >
                      Переснять
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="text-[11px] font-bold text-ink-muted hover:text-ink"
                    >
                      Галерея
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  aria-label="Название распознанного блюда"
                  className="font-display min-h-11 w-full rounded-2xl bg-surface-raised px-3.5 text-base font-extrabold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>

              {/* Крупный итог КБЖУ */}
              <div className="grid grid-cols-4 divide-x divide-line rounded-[22px] bg-surface-raised/70 py-3 text-center font-mono tabular-nums">
                <div>
                  <p className="text-lg font-extrabold text-accent-bright">{adjustedKcal}</p>
                  <p className="text-[10px] text-ink-subtle">ккал</p>
                </div>
                <div>
                  <p className="text-base font-extrabold text-ink">{adjustedProtein} г</p>
                  <p className="text-[10px] text-ink-subtle">белки</p>
                </div>
                <div>
                  <p className="text-base font-extrabold text-ink">{adjustedFat} г</p>
                  <p className="text-[10px] text-ink-subtle">жиры</p>
                </div>
                <div>
                  <p className="text-base font-extrabold text-ink">{adjustedCarbs} г</p>
                  <p className="text-[10px] text-ink-subtle">углев.</p>
                </div>
              </div>

              {/* Распознанные компоненты */}
              {result.components.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {result.components.map((comp) => (
                    <span
                      key={comp}
                      className="rounded-full bg-surface-raised px-2.5 py-1 text-[11px] font-semibold text-ink-muted"
                    >
                      {comp}
                    </span>
                  ))}
                </div>
              )}

              {result.note && <p className="text-[11px] text-ink-subtle">{result.note}</p>}

              {/* Связка «Фото + состав»: уточнение скрытых соусов, масла и пересчёт */}
              <div className="space-y-2 rounded-2xl bg-surface-raised/55 p-3">
                <label className="block text-[11px] font-bold text-ink-muted">
                  Уточнить состав (масло, соус, начинка)
                  <input
                    type="text"
                    value={compositionText}
                    onChange={(e) => setCompositionText(e.target.value)}
                    placeholder="Напр.: жарилось на масле, сверху сыр и сметана"
                    className="mt-1.5 min-h-10 w-full rounded-xl bg-surface px-3 text-xs font-medium text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </label>
                <button
                  type="button"
                  disabled={!compositionText.trim()}
                  onClick={handleRecalculateWithComposition}
                  className="btn-subtle flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-surface text-xs font-bold text-ink disabled:opacity-45"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-accent-bright" />
                  Пересчитать с составом
                </button>
              </div>

              {/* Точный ручной ввод граммовки (inputMode="numeric") + шаги ±25/±50 + множители */}
              <div className="space-y-2.5 rounded-2xl bg-surface-raised/55 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">Вес порции (г)</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => nudgeGrams(-50)}
                      className="btn-subtle h-8 rounded-full bg-surface px-2 font-mono text-[11px] font-bold text-ink-muted hover:text-ink tabular-nums"
                    >
                      -50
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeGrams(-25)}
                      className="btn-subtle h-8 rounded-full bg-surface px-2 font-mono text-[11px] font-bold text-ink-muted hover:text-ink tabular-nums"
                    >
                      -25
                    </button>
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={gramsText}
                        onChange={(e) => applyManualGramsValue(e.target.value)}
                        onBlur={() => setGramsText(String(adjustedGrams))}
                        aria-label="Точный вес порции в граммах"
                        className="h-9 w-[4.4rem] rounded-xl bg-surface px-2 text-center font-mono text-xs font-extrabold text-ink tabular-nums focus:outline-none focus:ring-1 focus:ring-accent"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => nudgeGrams(25)}
                      className="btn-subtle h-8 rounded-full bg-surface px-2 font-mono text-[11px] font-bold text-ink-muted hover:text-ink tabular-nums"
                    >
                      +25
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeGrams(50)}
                      className="btn-subtle h-8 rounded-full bg-surface px-2 font-mono text-[11px] font-bold text-ink-muted hover:text-ink tabular-nums"
                    >
                      +50
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {PORTION_MULTIPLIERS.map((m) => {
                    const active = gramsOverride === null && scale === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleSelectMultiplier(m)}
                        className={`rounded-xl py-1.5 font-mono text-xs font-extrabold tabular-nums transition-transform duration-100 active:scale-[0.94] ${
                          active
                            ? 'bg-accent text-accent-on'
                            : 'bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        ×{String(m).replace('.', ',')}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={handleConfirmAdd}
                className="btn-primary flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-5 text-sm font-extrabold text-accent-on"
              >
                <Sparkles className="h-4 w-4" />
                Добавить в день · +{adjustedKcal} ккал
              </button>
            </div>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
