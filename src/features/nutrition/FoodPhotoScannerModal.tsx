import {
  AlertCircle,
  Ban,
  Camera,
  FileText,
  Flashlight,
  FlashlightOff,
  ImagePlus,
  Keyboard,
  RefreshCw,
  RotateCcw,
  ScanBarcode,
  Sparkles,
  SwitchCamera,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import {
  analyzeFoodPhoto,
  type CompressedPhoto,
  captureVideoFrameForVision,
  compressImageForVision,
  extractBarcodeFromPhoto,
  type FoodPhotoAnalysisResult,
} from '../../utils/foodVision';
import {
  buildProductPresets,
  computeOnlineProductMacros,
  lookupProductByBarcode,
  type OnlineFoodProduct,
  saveProductsToCache,
} from '../../utils/onlineFoodSearch';

interface FoodPhotoScannerModalProps {
  open: boolean;
  initialFile: File | null;
  onClose: () => void;
  onSaved?: () => void;
}

interface NativeBarcodeResult {
  rawValue?: string;
}

interface NativeBarcodeDetector {
  detect: (source: ImageBitmapSource) => Promise<NativeBarcodeResult[]>;
}

type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => NativeBarcodeDetector;

type WindowWithBarcode = Window & {
  BarcodeDetector?: BarcodeDetectorCtor;
};

type ScannerMode = 'dish' | 'barcode';
type CameraState = 'starting' | 'live' | 'unavailable';
type ModalStatus =
  | 'camera'
  | 'compressing'
  | 'analyzing'
  | 'ready'
  | 'barcode-ready'
  | 'barcode-not-found'
  | 'error';

const PORTION_MULTIPLIERS = [0.5, 0.75, 1, 1.25, 1.5];

const CONFIDENCE_LABELS: Record<'high' | 'medium' | 'low', { text: string; cls: string }> = {
  high: { text: 'Высокая точность', cls: 'bg-sage-soft text-sage' },
  medium: { text: 'Средняя точность', cls: 'bg-accent-soft text-accent-bright' },
  low: { text: 'Ориентировочно', cls: 'bg-terracotta-soft text-terracotta' },
};

/**
 * Встроенная камера «Формы» v4.3 — два режима на одном MediaStream:
 * 1) «Блюдо»: съёмка тарелки + уточнение состава + жёсткая блокировка несъедобного;
 * 2) «Штрихкод»: живое чтение EAN-13/EAN-8/UPC через BarcodeDetector (280 мс, 0 нагрузки на 120 Гц)
 *    + фолбэк чтения штрихкода по снимку и ручной ввод цифр → карточка точного товара с пресетами упаковки.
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
  const manualBarcodeInputRef = useRef<HTMLInputElement | null>(null);
  const barcodeDetectingRef = useRef(false);
  const lookupAbortRef = useRef<AbortController | null>(null);

  const [scannerMode, setScannerMode] = useState<ScannerMode>('dish');
  const [cameraState, setCameraState] = useState<CameraState>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);

  const [compositionOpen, setCompositionOpen] = useState(false);
  const [compositionText, setCompositionText] = useState('');
  const [manualBarcodeOpen, setManualBarcodeOpen] = useState(false);
  const [manualBarcodeText, setManualBarcodeText] = useState('');

  const [photo, setPhoto] = useState<CompressedPhoto | null>(null);
  const [status, setStatus] = useState<ModalStatus>('camera');
  const [analyzingLabel, setAnalyzingLabel] = useState('Анализирую блюдо и КБЖУ…');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Состояние режима «Блюдо»
  const [result, setResult] = useState<FoodPhotoAnalysisResult | null>(null);
  const [dishName, setDishName] = useState('');
  const [scale, setScale] = useState(1);
  const [gramsText, setGramsText] = useState('');
  const [gramsOverride, setGramsOverride] = useState<number | null>(null);

  // Состояние режима «Штрихкод»
  const [scannedBarcode, setScannedBarcode] = useState('');
  const [barcodeProduct, setBarcodeProduct] = useState<OnlineFoodProduct | null>(null);
  const [barcodeAmount, setBarcodeAmount] = useState(250);
  const [barcodeAmountText, setBarcodeAmountText] = useState('250');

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
          setCameraError('Камера недоступна — можно выбрать снимок или ввести штрихкод вручную.');
        }
      }
    },
    [facingMode, stopCameraStream],
  );

  const runBarcodeLookup = useCallback(
    async (rawCode: string) => {
      const clean = rawCode.replace(/[^\d]/g, '').trim();
      if (clean.length < 8 || clean.length > 14) {
        setStatus('error');
        setErrorMsg('Штрихкод должен содержать 8–14 цифр.');
        return;
      }

      stopCameraStream();
      lookupAbortRef.current?.abort();
      const controller = new AbortController();
      lookupAbortRef.current = controller;

      setScannedBarcode(clean);
      setBarcodeProduct(null);
      setErrorMsg(null);
      setAnalyzingLabel(`Ищу штрихкод ${clean}…`);
      setStatus('analyzing');

      try {
        const res = await lookupProductByBarcode(clean, controller.signal);
        if (controller.signal.aborted) return;

        if (!res.product) {
          setStatus('barcode-not-found');
          setErrorMsg(
            res.offline
              ? 'Нет сети и этого штрихкода ещё нет в локальном кэше.'
              : 'Товар с таким штрихкодом не найден в базах.',
          );
          return;
        }

        const initialAmt =
          res.product.packageAmount && res.product.packageAmount <= 450
            ? res.product.packageAmount
            : res.product.servingAmount;
        setBarcodeProduct(res.product);
        setBarcodeAmount(initialAmt);
        setBarcodeAmountText(String(initialAmt));
        setStatus('barcode-ready');
      } catch {
        if (!controller.signal.aborted) {
          setStatus('error');
          setErrorMsg('Не удалось проверить штрихкод. Попробуй ещё раз.');
        }
      }
    },
    [stopCameraStream],
  );

  const runPhotoAnalysis = useCallback(async (compressed: CompressedPhoto, hint?: string) => {
    setErrorMsg(null);
    setResult(null);
    setScale(1);
    setGramsOverride(null);
    setGramsText('');
    setPhoto(compressed);
    setAnalyzingLabel('Анализирую блюдо и КБЖУ…');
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

  const runBarcodePhotoFallback = useCallback(
    async (compressed: CompressedPhoto) => {
      setErrorMsg(null);
      setPhoto(compressed);
      setAnalyzingLabel('Считываю цифры штрихкода…');
      setStatus('analyzing');
      try {
        const extracted = await extractBarcodeFromPhoto(compressed);
        if (!extracted.barcode) {
          setStatus('barcode-not-found');
          setScannedBarcode('');
          setErrorMsg(
            extracted.productHint
              ? `Штрихкод не виден (похоже на «${extracted.productHint}») — поднеси ближе или найди в строке поиска.`
              : 'Не удалось прочитать штрихкод на фото — поднеси ближе или введи цифры.',
          );
          return;
        }
        await runBarcodeLookup(extracted.barcode);
      } catch (err) {
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : 'Не удалось прочитать штрихкод.');
      }
    },
    [runBarcodeLookup],
  );

  const runFileAnalysis = useCallback(
    async (targetFile: File, hint?: string) => {
      stopCameraStream();
      setErrorMsg(null);
      setResult(null);
      setStatus('compressing');
      try {
        const compressed = await compressImageForVision(targetFile);
        if (scannerMode === 'barcode') {
          await runBarcodePhotoFallback(compressed);
        } else {
          await runPhotoAnalysis(compressed, hint);
        }
      } catch (err) {
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : 'Не удалось обработать фото.');
      }
    },
    [runBarcodePhotoFallback, runPhotoAnalysis, scannerMode, stopCameraStream],
  );

  // Открытие / закрытие модалки
  useEffect(() => {
    if (!open) {
      stopCameraStream();
      lookupAbortRef.current?.abort();
      return;
    }

    if (initialFile) {
      setScannerMode('dish');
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

  // Живой поллинг BarcodeDetector в режиме «Штрихкод» (~280 мс, 0 нагрузки на 120 Гц)
  useEffect(() => {
    if (!open || status !== 'camera' || scannerMode !== 'barcode' || cameraState !== 'live') {
      return undefined;
    }

    const DetectorCtor = (window as WindowWithBarcode).BarcodeDetector;
    if (typeof DetectorCtor !== 'function') {
      return undefined;
    }

    let detector: NativeBarcodeDetector | null = null;
    try {
      detector = new DetectorCtor({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
      });
    } catch {
      try {
        detector = new DetectorCtor();
      } catch {
        return undefined;
      }
    }

    let cancelled = false;
    const intervalId = window.setInterval(() => {
      if (cancelled || barcodeDetectingRef.current || !detector) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;

      barcodeDetectingRef.current = true;
      void detector
        .detect(video)
        .then((codes) => {
          if (cancelled) return;
          const match = codes.find((c) => {
            const digits = (c.rawValue ?? '').replace(/[^\d]/g, '');
            return digits.length >= 8 && digits.length <= 14;
          });
          if (match?.rawValue) {
            cancelled = true;
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
              navigator.vibrate(25);
            }
            setShutterFlash(true);
            window.setTimeout(() => setShutterFlash(false), 140);
            void runBarcodeLookup(match.rawValue);
          }
        })
        .catch(() => {})
        .finally(() => {
          barcodeDetectingRef.current = false;
        });
    }, 280);

    return () => {
      cancelled = true;
      barcodeDetectingRef.current = false;
      window.clearInterval(intervalId);
    };
  }, [open, status, scannerMode, cameraState, runBarcodeLookup]);

  // Гарантированно освобождаем камеру при размонтировании
  useEffect(
    () => () => {
      stopCameraStream();
      lookupAbortRef.current?.abort();
    },
    [stopCameraStream],
  );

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
      if (scannerMode === 'barcode') {
        void runBarcodePhotoFallback(captured);
      } else {
        void runPhotoAnalysis(captured, compositionText);
      }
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

  const handleRetake = (nextMode?: ScannerMode) => {
    lookupAbortRef.current?.abort();
    if (nextMode) setScannerMode(nextMode);
    setPhoto(null);
    setResult(null);
    setBarcodeProduct(null);
    setScannedBarcode('');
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

  const barcodePresets = useMemo(
    () => (barcodeProduct ? buildProductPresets(barcodeProduct) : []),
    [barcodeProduct],
  );

  const barcodeMacros = useMemo(
    () => (barcodeProduct ? computeOnlineProductMacros(barcodeProduct, barcodeAmount) : null),
    [barcodeProduct, barcodeAmount],
  );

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

  const setBarcodeAmountSafe = (nextVal: number, textOverride?: string) => {
    const clamped = Math.max(5, Math.min(3000, Math.round(nextVal)));
    setBarcodeAmount(clamped);
    setBarcodeAmountText(textOverride ?? String(clamped));
  };

  const handleBarcodeAmountTyping = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 4);
    setBarcodeAmountText(digits);
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed >= 5) {
      setBarcodeAmount(Math.min(3000, parsed));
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

  const handleConfirmBarcodeAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!barcodeProduct || !barcodeMacros) return;
    const suffix = barcodeProduct.unit === 'ml' ? 'мл' : 'г';
    saveProductsToCache([barcodeProduct]);
    addFreeFoodEntries([
      {
        foodId: barcodeProduct.id,
        name: barcodeProduct.name,
        brand: barcodeProduct.brand,
        barcode: barcodeProduct.barcode ?? scannedBarcode,
        grams: barcodeMacros.amount,
        isLiquid: barcodeProduct.unit === 'ml',
        unitSummary: `${barcodeMacros.amount} ${suffix}`,
        kcal: barcodeMacros.kcal,
        protein: barcodeMacros.protein,
        fat: barcodeMacros.fat,
        carbs: barcodeMacros.carbs,
        source: 'barcode',
      },
    ]);
    emitParticlesFromEvent(e, 'meal');
    stopCameraStream();
    setPhoto(null);
    setBarcodeProduct(null);
    setScannedBarcode('');
    setManualBarcodeText('');
    setManualBarcodeOpen(false);
    setStatus('camera');
    onSaved?.();
    onClose();
  };

  const handleCloseClean = () => {
    if (status === 'analyzing' || status === 'compressing') return;
    stopCameraStream();
    lookupAbortRef.current?.abort();
    setErrorMsg(null);
    setPhoto(null);
    setResult(null);
    setBarcodeProduct(null);
    setScannedBarcode('');
    setStatus('camera');
    onClose();
  };

  const modalTitle =
    status === 'camera'
      ? scannerMode === 'barcode'
        ? 'Сканер штрихкода'
        : 'Камера блюда'
      : status === 'barcode-ready' || status === 'barcode-not-found'
        ? 'Товар по штрихкоду'
        : 'Разбор блюда';

  const modalSubtitle =
    status === 'camera'
      ? scannerMode === 'barcode'
        ? 'Наведи на штрихкод упаковки или введи цифры'
        : 'Наведи на тарелку и сними'
      : status === 'barcode-ready'
        ? `EAN · ${scannedBarcode}`
        : photo
          ? `Снимок ${photo.sizeKb} КБ · ${photo.width}×${photo.height}`
          : 'Оценка КБЖУ';

  return (
    <ModalDialog open={open} onClose={handleCloseClean} title={modalTitle} subtitle={modalSubtitle}>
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

                {/* Рамка кадрирования: тарелка или горизонтальный штрихкод */}
                {cameraState === 'live' && scannerMode === 'dish' && (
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

                {cameraState === 'live' && scannerMode === 'barcode' && (
                  <div
                    className="pointer-events-none absolute inset-x-5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  >
                    <div className="relative h-32 w-full overflow-hidden rounded-2xl">
                      <span className="absolute top-0 left-0 h-6 w-6 rounded-tl-xl border-t-2 border-l-2 border-accent-bright" />
                      <span className="absolute top-0 right-0 h-6 w-6 rounded-tr-xl border-t-2 border-r-2 border-accent-bright" />
                      <span className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-xl border-b-2 border-l-2 border-accent-bright" />
                      <span className="absolute right-0 bottom-0 h-6 w-6 rounded-br-xl border-r-2 border-b-2 border-accent-bright" />
                      <div className="scan-beam absolute inset-x-3 top-0 h-0.5 bg-accent-bright" />
                    </div>
                  </div>
                )}

                {/* Мягкая вспышка затвора (120 Гц, только opacity) */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-150 ${
                    shutterFlash ? 'opacity-70' : 'opacity-0'
                  }`}
                />

                {/* Верхняя панель на видоискателе: переключатель «Блюдо | Штрихкод» + фонарик + поворот */}
                <div className="absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="Режим сканера"
                    className="inline-flex rounded-full bg-black/70 p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scannerMode === 'dish'}
                      onClick={() => setScannerMode('dish')}
                      className={`rounded-full px-3 py-1 text-[11px] font-extrabold transition-transform duration-100 active:scale-95 ${
                        scannerMode === 'dish'
                          ? 'bg-accent text-accent-on'
                          : 'text-white/80 hover:text-white'
                      }`}
                    >
                      Блюдо
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scannerMode === 'barcode'}
                      onClick={() => setScannerMode('barcode')}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold transition-transform duration-100 active:scale-95 ${
                        scannerMode === 'barcode'
                          ? 'bg-accent text-accent-on'
                          : 'text-white/80 hover:text-white'
                      }`}
                    >
                      <ScanBarcode className="h-3 w-3" />
                      Штрихкод
                    </button>
                  </div>

                  {cameraState === 'live' && (
                    <div className="flex items-center gap-1.5">
                      {torchSupported && (
                        <button
                          type="button"
                          onClick={() => void handleToggleTorch()}
                          className={`flex h-9 w-9 items-center justify-center rounded-full transition-transform duration-100 active:scale-90 ${
                            torchOn
                              ? 'bg-accent text-accent-on'
                              : 'bg-black/65 text-white hover:bg-black/80'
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
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-black/65 text-white transition-transform duration-100 active:scale-90"
                        aria-label="Переключить камеру"
                      >
                        <SwitchCamera className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Состояние загрузки камеры */}
                {cameraState === 'starting' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-raised text-ink-muted">
                    <RefreshCw className="h-5 w-5 animate-spin text-accent-bright" />
                    <p className="text-xs font-bold">Запускаю камеру…</p>
                  </div>
                )}

                {/* Фолбэк, если камера аппаратно недоступна / отказано в доступе */}
                {cameraState === 'unavailable' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface-raised p-5 pt-14 text-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-accent-bright">
                      {scannerMode === 'barcode' ? (
                        <ScanBarcode className="h-5 w-5" />
                      ) : (
                        <Camera className="h-5 w-5" />
                      )}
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

              {/* Поле уточнения состава (в режиме «Блюдо») */}
              {scannerMode === 'dish' && (compositionOpen || compositionText.trim().length > 0) && (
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

              {/* Поле ручного ввода цифр штрихкода (в режиме «Штрихкод») */}
              {scannerMode === 'barcode' &&
                (manualBarcodeOpen || cameraState === 'unavailable') && (
                  <div className="animate-reveal flex gap-1.5">
                    <input
                      ref={manualBarcodeInputRef}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={manualBarcodeText}
                      onChange={(e) =>
                        setManualBarcodeText(e.target.value.replace(/[^\d]/g, '').slice(0, 14))
                      }
                      onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                        if (e.key === 'Enter' && manualBarcodeText.length >= 8) {
                          e.preventDefault();
                          void runBarcodeLookup(manualBarcodeText);
                        }
                      }}
                      placeholder="Цифры штрихкода (8–14 цифр)"
                      aria-label="Ввести штрихкод вручную"
                      className="min-h-11 min-w-0 flex-1 rounded-2xl bg-surface-raised px-3.5 font-mono text-xs font-bold text-ink placeholder:font-sans placeholder:font-medium placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={manualBarcodeText.length < 8}
                      onClick={() => void runBarcodeLookup(manualBarcodeText)}
                      className="btn-primary shrink-0 rounded-2xl bg-accent px-4 text-xs font-extrabold text-accent-on disabled:opacity-45"
                    >
                      Найти
                    </button>
                  </div>
                )}

              {/* Нижняя эргономичная панель камеры */}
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
                  aria-label={
                    scannerMode === 'barcode' ? 'Снять штрихкод с экрана' : 'Снять фото блюда'
                  }
                  className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full border-[3px] border-accent bg-surface-raised p-1 transition-transform duration-100 active:scale-[0.91] disabled:opacity-40"
                >
                  <span className="flex h-full w-full items-center justify-center rounded-full bg-accent text-accent-on">
                    {scannerMode === 'barcode' && <ScanBarcode className="h-5 w-5" />}
                  </span>
                </button>

                {scannerMode === 'dish' ? (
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
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setManualBarcodeOpen((v) => !v);
                      window.setTimeout(() => manualBarcodeInputRef.current?.focus(), 60);
                    }}
                    className={`btn-subtle flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1.5 ${
                      manualBarcodeOpen
                        ? 'bg-accent-soft text-accent-bright'
                        : 'bg-surface-raised text-ink'
                    }`}
                  >
                    <Keyboard className="h-4.5 w-4.5" />
                    <span className="text-[10.5px] font-bold">Цифры</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ==================== 2. ПРОГРЕСС АНАЛИЗА / ПОИСКА ШТРИХКОДА ==================== */}
          {(status === 'analyzing' || status === 'compressing') && !photo && (
            <div className="flex min-h-36 flex-col items-center justify-center gap-3 rounded-[22px] bg-surface-raised p-6 text-center">
              <RefreshCw className="h-5 w-5 animate-spin text-accent-bright" />
              <p className="text-xs font-extrabold text-ink">{analyzingLabel}</p>
            </div>
          )}

          {status !== 'camera' && photo && (
            <div className="relative overflow-hidden rounded-[22px] bg-surface-raised">
              <img
                src={photo.previewDataUrl}
                alt="Снимок"
                className="max-h-52 w-full object-cover"
              />
              {(status === 'analyzing' || status === 'compressing') && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60">
                  <div className="scan-beam absolute inset-x-4 top-0 h-0.5 bg-accent" />
                  <div className="inline-flex items-center gap-2 rounded-full bg-surface/95 px-4 py-2 text-xs font-extrabold text-ink">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-accent-bright" />
                    {status === 'compressing' ? 'Подготавливаю фото…' : analyzingLabel}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== 3. ШТРИХКОД НАЙДЕН ==================== */}
          {status === 'barcode-ready' && barcodeProduct && barcodeMacros && (
            <div className="animate-reveal space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-sage-soft px-2.5 py-0.5 text-[10.5px] font-extrabold text-sage">
                  <ScanBarcode className="h-3 w-3" />
                  {barcodeProduct.sourceBadge}
                </span>
                <button
                  type="button"
                  onClick={() => handleRetake('barcode')}
                  className="text-[11px] font-bold text-ink-muted hover:text-ink"
                >
                  Сканировать ещё
                </button>
              </div>

              <div>
                <p className="font-display text-lg leading-snug font-extrabold text-ink">
                  {barcodeProduct.name}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-ink-subtle tabular-nums">
                  На 100 {barcodeProduct.unit === 'ml' ? 'мл' : 'г'}: {barcodeProduct.kcalPer100}{' '}
                  ккал · Б {barcodeProduct.proteinPer100} · Ж {barcodeProduct.fatPer100} · У{' '}
                  {barcodeProduct.carbsPer100}
                </p>
              </div>

              <div className="grid grid-cols-4 divide-x divide-line rounded-[22px] bg-surface-raised/70 py-3 text-center font-mono tabular-nums">
                <div>
                  <p className="text-lg font-extrabold text-accent-bright">{barcodeMacros.kcal}</p>
                  <p className="text-[10px] text-ink-subtle">ккал</p>
                </div>
                <div>
                  <p className="text-base font-extrabold text-ink">{barcodeMacros.protein} г</p>
                  <p className="text-[10px] text-ink-subtle">белки</p>
                </div>
                <div>
                  <p className="text-base font-extrabold text-ink">{barcodeMacros.fat} г</p>
                  <p className="text-[10px] text-ink-subtle">жиры</p>
                </div>
                <div>
                  <p className="text-base font-extrabold text-ink">{barcodeMacros.carbs} г</p>
                  <p className="text-[10px] text-ink-subtle">углев.</p>
                </div>
              </div>

              {/* Быстрые пресеты порции и упаковки */}
              <div className="flex flex-wrap gap-1.5">
                {barcodePresets.map((preset) => {
                  const active = barcodeAmount === preset.amount;
                  return (
                    <button
                      key={`${preset.label}-${preset.amount}`}
                      type="button"
                      onClick={() => setBarcodeAmountSafe(preset.amount)}
                      className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-transform duration-100 active:scale-[0.95] ${
                        active
                          ? 'btn-primary bg-accent text-accent-on'
                          : 'btn-subtle bg-surface-raised text-ink-muted hover:text-ink'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Точный ввод количества */}
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-surface-raised/55 p-3">
                <span className="text-xs font-bold text-ink">
                  {barcodeProduct.unit === 'ml' ? 'Объём (мл)' : 'Вес (г)'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setBarcodeAmountSafe(barcodeAmount - 50)}
                    className="btn-subtle h-8 rounded-full bg-surface px-2 font-mono text-[11px] font-bold text-ink-muted hover:text-ink tabular-nums"
                  >
                    -50
                  </button>
                  <button
                    type="button"
                    onClick={() => setBarcodeAmountSafe(barcodeAmount - 25)}
                    className="btn-subtle h-8 rounded-full bg-surface px-2 font-mono text-[11px] font-bold text-ink-muted hover:text-ink tabular-nums"
                  >
                    -25
                  </button>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={barcodeAmountText}
                    onChange={(e) => handleBarcodeAmountTyping(e.target.value)}
                    onBlur={() => setBarcodeAmountText(String(barcodeAmount))}
                    aria-label="Точное количество товара"
                    className="h-9 w-[4.4rem] rounded-xl bg-surface px-2 text-center font-mono text-xs font-extrabold text-ink tabular-nums focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                  <button
                    type="button"
                    onClick={() => setBarcodeAmountSafe(barcodeAmount + 25)}
                    className="btn-subtle h-8 rounded-full bg-surface px-2 font-mono text-[11px] font-bold text-ink-muted hover:text-ink tabular-nums"
                  >
                    +25
                  </button>
                  <button
                    type="button"
                    onClick={() => setBarcodeAmountSafe(barcodeAmount + 50)}
                    className="btn-subtle h-8 rounded-full bg-surface px-2 font-mono text-[11px] font-bold text-ink-muted hover:text-ink tabular-nums"
                  >
                    +50
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleConfirmBarcodeAdd}
                className="btn-primary flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-5 text-sm font-extrabold text-accent-on"
              >
                <Sparkles className="h-4 w-4" />
                Записать в день · +{barcodeMacros.kcal} ккал
              </button>
            </div>
          )}

          {/* ==================== 3B. ШТРИХКОД НЕ НАЙДЕН ==================== */}
          {status === 'barcode-not-found' && (
            <div className="animate-reveal space-y-3 rounded-2xl bg-surface-raised p-4">
              <div className="flex items-start gap-2.5 text-xs text-ink-muted">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
                <div>
                  <p className="font-extrabold text-ink">
                    {scannedBarcode ? `Штрихкод ${scannedBarcode} не найден` : 'Штрихкод не считан'}
                  </p>
                  {errorMsg && <p className="mt-0.5 text-ink-muted">{errorMsg}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleRetake('barcode')}
                  className="btn-primary flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-accent text-xs font-extrabold text-accent-on"
                >
                  <ScanBarcode className="h-3.5 w-3.5" />
                  Сканировать ещё
                </button>
                <button
                  type="button"
                  onClick={() => handleRetake('dish')}
                  className="btn-subtle flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-surface text-xs font-bold text-ink"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Снять блюдо
                </button>
              </div>
            </div>
          )}

          {/* ==================== 4. ОШИБКА СЕТИ / АНАЛИЗА ==================== */}
          {status === 'error' && errorMsg && (
            <div className="animate-reveal space-y-3 rounded-2xl bg-terracotta-soft p-4">
              <div className="flex items-start gap-2.5 text-xs text-terracotta">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="leading-snug font-bold">{errorMsg}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleRetake()}
                  className="btn-subtle flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-surface text-xs font-bold text-ink"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Переснять
                </button>
                {photo && scannerMode === 'dish' && (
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

          {/* ==================== 5. ЖЁСТКАЯ БЛОКИРОВКА НЕСЪЕДОБНОГО (isEdible === false) ==================== */}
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

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleRetake('dish')}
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

          {/* ==================== 6. РЕЗУЛЬТАТ СЪЕДОБНОГО БЛЮДА ==================== */}
          {status === 'ready' && result && result.isEdible && (
            <div className="animate-reveal space-y-3.5">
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
                      onClick={() => handleRetake('dish')}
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
