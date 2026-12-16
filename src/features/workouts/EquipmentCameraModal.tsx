import {
  Ban,
  Camera,
  Check,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  SwitchCamera,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import type { EquipmentCategory } from '../../types/app';
import { analyzeEquipmentPhoto, type EquipmentPhotoResult } from '../../utils/aiProgramCoach';
import {
  type CompressedPhoto,
  captureVideoFrameForVision,
  compressImageForVision,
} from '../../utils/foodVision';
import { EQUIPMENT_CATEGORY_LABELS, EQUIPMENT_CATEGORY_ORDER } from '../../utils/programBuilder';

interface EquipmentCameraModalProps {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

/**
 * Умная камера распознавания домашнего инвентаря и его веса (v5.0):
 * — живой getUserMedia видоискатель + «Из галереи» + мгновенный track.stop();
 * — анализ через системный gemini-3.5-flash-lite;
 * — полностью редактируемая карточка подтверждения (название, вес, разборность, 1/2 шт);
 * — спокойный отказ без кнопки сохранения, если в кадре не спортивный снаряд.
 */
export function EquipmentCameraModal({ open, onClose, onSaved }: EquipmentCameraModalProps) {
  const { addEquipmentItem } = useApp();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'live' | 'unavailable'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [photo, setPhoto] = useState<CompressedPhoto | null>(null);
  const [status, setStatus] = useState<'camera' | 'analyzing' | 'ready' | 'error'>('camera');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<EquipmentPhotoResult | null>(null);

  // Редактируемые поля подтверждения
  const [name, setName] = useState('');
  const [category, setCategory] = useState<EquipmentCategory>('dumbbell');
  const [weightText, setWeightText] = useState('');
  const [isAdjustable, setIsAdjustable] = useState(false);
  const [maxWeightText, setMaxWeightText] = useState('');
  const [quantity, setQuantity] = useState<1 | 2>(1);
  const [notes, setNotes] = useState('');

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (facing: 'environment' | 'user' = facingMode) => {
      stopCamera();
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState('unavailable');
        setCameraError('Камера недоступна — выбери снимок из галереи.');
        return;
      }
      setCameraState('starting');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('live');
      } catch {
        stopCamera();
        setCameraState('unavailable');
        setCameraError('Нет доступа к камере — можно выбрать фото из галереи.');
      }
    },
    [facingMode, stopCamera],
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    setPhoto(null);
    setResult(null);
    setErrorMsg(null);
    setStatus('camera');
    const t = window.setTimeout(() => void startCamera(facingMode), 80);
    return () => {
      window.clearTimeout(t);
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const runAnalysis = async (compressed: CompressedPhoto) => {
    setPhoto(compressed);
    setStatus('analyzing');
    setErrorMsg(null);
    setResult(null);
    try {
      const analyzed = await analyzeEquipmentPhoto(compressed);
      setResult(analyzed);
      if (analyzed.isEquipment) {
        setName(analyzed.name);
        setCategory(analyzed.category);
        setWeightText(analyzed.estimatedWeightKg ? String(analyzed.estimatedWeightKg) : '');
        setIsAdjustable(analyzed.isAdjustable);
        setMaxWeightText(analyzed.maxWeightKg ? String(analyzed.maxWeightKg) : '');
        setQuantity(analyzed.quantity);
        setNotes(analyzed.notes ?? '');
      }
      setStatus('ready');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось распознать снаряд.');
    }
  };

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || cameraState !== 'live') return;
    try {
      const captured = captureVideoFrameForVision(video);
      stopCamera();
      void runAnalysis(captured);
    } catch {
      setStatus('error');
      setErrorMsg('Не удалось сделать снимок.');
    }
  };

  const handlePickFile = async (file: File | undefined) => {
    if (!file) return;
    stopCamera();
    setStatus('analyzing');
    try {
      const compressed = await compressImageForVision(file);
      await runAnalysis(compressed);
    } catch {
      setStatus('error');
      setErrorMsg('Не удалось обработать фото.');
    }
  };

  const handleRetake = () => {
    setPhoto(null);
    setResult(null);
    setErrorMsg(null);
    setStatus('camera');
    window.setTimeout(() => void startCamera(facingMode), 60);
  };

  const parseKg = (raw: string): number | undefined => {
    const v = Number.parseFloat(raw.replace(',', '.'));
    return Number.isFinite(v) && v >= 0.5 && v <= 300 ? Math.round(v * 2) / 2 : undefined;
  };

  const handleConfirmSave = () => {
    if (!result?.isEquipment || !name.trim()) return;
    const w = parseKg(weightText);
    const maxW = isAdjustable ? (parseKg(maxWeightText) ?? w) : undefined;
    const minW = isAdjustable && maxW ? Math.max(1, Math.round(maxW * 0.4 * 2) / 2) : undefined;
    addEquipmentItem({
      name: name.trim(),
      category,
      weightKg: w,
      isAdjustable,
      minWeightKg: minW,
      maxWeightKg: maxW,
      quantity,
      notes: notes.trim() || undefined,
    });
    onSaved?.();
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Камера инвентаря"
      subtitle="Сфотографируй гантель, штангу, гирю, турник или резинку"
    >
      <div className="space-y-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            void handlePickFile(f);
          }}
        />

        {status === 'camera' && (
          <div className="space-y-3">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-canvas">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="h-full w-full object-cover"
              />
              {cameraState === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-canvas/80 text-xs font-bold text-ink-muted">
                  <RefreshCw className="h-5 w-5 animate-spin text-accent-bright" />
                  Запускаю камеру...
                </div>
              )}
              {cameraState === 'unavailable' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-canvas/90 px-5 text-center">
                  <p className="text-xs font-semibold text-ink-muted">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-accent px-4 text-xs font-semibold text-accent-on"
                  >
                    <ImagePlus className="h-4 w-4" />
                    Выбрать из галереи
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'environment' ? 'user' : 'environment';
                  setFacingMode(next);
                  void startCamera(next);
                }}
                aria-label="Переключить камеру"
                className="absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-canvas/85 text-ink"
              >
                <SwitchCamera className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-subtle flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-surface-raised px-3 text-xs font-bold text-ink"
              >
                <ImagePlus className="h-4 w-4 text-accent-bright" />
                Галерея
              </button>

              <button
                type="button"
                disabled={cameraState !== 'live'}
                onClick={handleCapture}
                aria-label="Снять снаряд"
                className="flex h-15 w-15 items-center justify-center rounded-full border-4 border-accent bg-accent/25 active:scale-90 disabled:opacity-40"
              >
                <Camera className="h-6 w-6 text-accent-bright" />
              </button>

              <button
                type="button"
                onClick={onClose}
                className="btn-subtle flex min-h-11 items-center justify-center rounded-2xl bg-surface-raised px-3 text-xs font-bold text-ink-muted"
              >
                Отмена
              </button>
            </div>
          </div>
        )}

        {status === 'analyzing' && (
          <div className="flex flex-col items-center rounded-3xl bg-surface-raised/70 px-4 py-10 text-center">
            <Sparkles className="h-7 w-7 animate-pulse text-accent-bright" />
            <p className="mt-3 text-sm font-semibold text-ink">Определяю снаряд и вес...</p>
            <p className="mt-1 text-xs text-ink-muted">Ищу маркировку кг и тип инвентаря</p>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-3 rounded-3xl bg-terracotta-soft p-4 text-center">
            <p className="text-xs font-bold text-terracotta">{errorMsg}</p>
            <button
              type="button"
              onClick={handleRetake}
              className="btn-subtle inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-surface px-4 text-xs font-semibold text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Попробовать ещё раз
            </button>
          </div>
        )}

        {status === 'ready' && result && (
          <div className="space-y-3.5">
            {photo && (
              <img
                src={photo.previewDataUrl}
                alt="Снимок инвентаря"
                className="max-h-44 w-full rounded-2xl object-cover"
              />
            )}

            {!result.isEquipment ? (
              <div className="space-y-3 rounded-3xl bg-surface-raised/80 p-4 text-center">
                <Ban className="mx-auto h-7 w-7 text-terracotta" />
                <div>
                  <p className="text-sm font-semibold text-ink">Это не спортивный инвентарь</p>
                  <p className="mt-1 text-xs text-ink-muted">{result.rejectionReason}</p>
                </div>
                <button
                  type="button"
                  onClick={handleRetake}
                  className="btn-primary inline-flex min-h-11 items-center gap-1.5 rounded-2xl bg-accent px-4 text-xs font-semibold text-accent-on"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Переснять
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block text-[11px] font-bold text-ink-muted">
                  Название снаряда
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 min-h-10 w-full rounded-xl bg-surface-raised px-3 text-xs font-bold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] font-bold text-ink-muted">
                    Категория
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as EquipmentCategory)}
                      className="mt-1 min-h-10 w-full rounded-xl bg-surface-raised px-2.5 text-xs font-bold text-ink"
                    >
                      {EQUIPMENT_CATEGORY_ORDER.map((c) => (
                        <option key={c} value={c}>
                          {EQUIPMENT_CATEGORY_LABELS[c]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-[11px] font-bold text-ink-muted">
                    Вес (кг)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={weightText}
                      onChange={(e) => setWeightText(e.target.value)}
                      placeholder="напр. 6"
                      className="mt-1 min-h-10 w-full rounded-xl bg-surface-raised px-3 metric-inline text-xs font-bold text-ink"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-ink-muted">Количество</span>
                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-raised p-1">
                      {([1, 2] as const).map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => setQuantity(q)}
                          className={`rounded-lg py-1.5 text-xs font-semibold ${
                            quantity === q ? 'bg-accent text-accent-on' : 'text-ink-muted'
                          }`}
                        >
                          {q === 1 ? '1 шт' : 'Пара (2)'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-ink-muted">Разборный?</span>
                    <button
                      type="button"
                      onClick={() => setIsAdjustable((v) => !v)}
                      className={`flex min-h-10 w-full items-center justify-center rounded-xl text-xs font-semibold ${
                        isAdjustable
                          ? 'bg-accent-soft text-accent-bright'
                          : 'bg-surface-raised text-ink-muted'
                      }`}
                    >
                      {isAdjustable ? 'Да, разборный' : 'Фиксированный'}
                    </button>
                  </div>
                </div>

                {isAdjustable && (
                  <label className="block text-[11px] font-bold text-ink-muted">
                    Макс. вес с блинами (кг)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={maxWeightText}
                      onChange={(e) => setMaxWeightText(e.target.value)}
                      placeholder="напр. 14"
                      className="mt-1 min-h-10 w-full rounded-xl bg-surface-raised px-3 metric-inline text-xs font-bold text-ink"
                    />
                  </label>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="btn-subtle flex min-h-11 items-center justify-center gap-1 rounded-2xl bg-surface-raised px-3.5 text-xs font-bold text-ink-muted"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Ещё
                  </button>
                  <button
                    type="button"
                    disabled={!name.trim()}
                    onClick={handleConfirmSave}
                    className="btn-primary flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-accent px-4 text-xs font-semibold text-accent-on disabled:opacity-45"
                  >
                    <Check className="h-4 w-4 stroke-[2.75]" />
                    Сохранить в инвентарь
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
