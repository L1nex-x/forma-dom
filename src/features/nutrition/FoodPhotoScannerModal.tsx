import {
  AlertCircle,
  AlertTriangle,
  Ban,
  Camera,
  Check,
  FileText,
  Flashlight,
  FlashlightOff,
  ImagePlus,
  Pencil,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Sparkles,
  SwitchCamera,
  Utensils,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { findDislikedFoodHitsInText } from '../../utils/dislikedFoodsMatcher';
import {
  analyzeFoodLabel,
  analyzeFoodPhoto,
  type CompressedPhoto,
  captureVideoFrameForVision,
  compressImageForVision,
  type FoodLabelAnalysisResult,
  type FoodPhotoAnalysisResult,
  type RecognizedOrderItem,
} from '../../utils/foodVision';
import { saveProductsToCache } from '../../utils/onlineFoodSearch';

interface OrderDraftItem {
  id: string;
  name: string;
  portionLabel?: string;
  unit: 'g' | 'ml';
  baseGrams: number;
  baseKcal: number;
  baseProtein: number;
  baseFat: number;
  baseCarbs: number;
  selected: boolean;
  multiplier: number;
  gramsOverride: number | null;
  gramsText: string;
  gramsEditorOpen: boolean;
}

const ORDER_QUICK_MULTIPLIERS = [0.5, 1, 2];

function computeOrderDraftMetrics(item: OrderDraftItem) {
  const grams =
    item.gramsOverride !== null
      ? item.gramsOverride
      : Math.max(5, Math.round(item.baseGrams * item.multiplier));
  const ratio = item.baseGrams > 0 ? grams / item.baseGrams : item.multiplier;
  return {
    grams,
    kcal: Math.round(item.baseKcal * ratio),
    protein: Math.round(item.baseProtein * ratio),
    fat: Math.round(item.baseFat * ratio),
    carbs: Math.round(item.baseCarbs * ratio),
  };
}

function buildOrderDrafts(items: RecognizedOrderItem[]): OrderDraftItem[] {
  return items.map((it) => {
    const initialGrams = Math.max(5, Math.round(it.grams * it.qty));
    return {
      id: it.id,
      name: it.name,
      portionLabel: it.portionLabel,
      unit: it.unit,
      baseGrams: it.grams,
      baseKcal: it.kcal,
      baseProtein: it.protein,
      baseFat: it.fat,
      baseCarbs: it.carbs,
      selected: true,
      multiplier: it.qty,
      gramsOverride: null,
      gramsText: String(initialGrams),
      gramsEditorOpen: false,
    };
  });
}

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
type ScannerMode = 'dish' | 'label';

/**
 * Встроенная камера и ИИ-сканер питания «Формы» (v5.0):
 * — два режима прямо в шторке: «Блюдо» и «Состав / Этикетка» (OCR);
 * — чистый живой видоискатель getUserMedia, вспышка, поворот камеры, мгновенный track.stop();
 * — жёсткая блокировка несъедобных объектов и проверка состава через dislikedFoodsMatcher;
 * — автосохранение отсканированных этикеток в офлайн-кэш продуктов.
 */
export function FoodPhotoScannerModal({
  open,
  initialFile,
  onClose,
  onSaved,
}: FoodPhotoScannerModalProps) {
  const { state, addFreeFoodEntries } = useApp();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackCameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const compositionInputRef = useRef<HTMLInputElement | null>(null);

  const [scanMode, setScanMode] = useState<ScannerMode>('dish');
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
  const [orderDrafts, setOrderDrafts] = useState<OrderDraftItem[]>([]);
  const [labelResult, setLabelResult] = useState<FoodLabelAnalysisResult | null>(null);
  const [dishName, setDishName] = useState('');
  const [scale, setScale] = useState(1);
  const [gramsText, setGramsText] = useState('');
  const [gramsOverride, setGramsOverride] = useState<number | null>(null);
  const [labelAmount, setLabelAmount] = useState(100);
  const [labelAmountText, setLabelAmountText] = useState('100');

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
          setCameraError('Камера недоступна — можно выбрать снимок из галереи.');
        }
      }
    },
    [facingMode, stopCameraStream],
  );

  const runPhotoAnalysis = useCallback(
    async (compressed: CompressedPhoto, hint?: string, modeOverride?: ScannerMode) => {
      const activeMode = modeOverride ?? scanMode;
      setErrorMsg(null);
      setResult(null);
      setOrderDrafts([]);
      setLabelResult(null);
      setScale(1);
      setGramsOverride(null);
      setGramsText('');
      setPhoto(compressed);
      setStatus('analyzing');
      try {
        if (activeMode === 'label') {
          const parsed = await analyzeFoodLabel(compressed);
          setLabelResult(parsed);
          if (parsed.isLabel) {
            const fullName =
              parsed.brand && !parsed.productName.toLowerCase().includes(parsed.brand.toLowerCase())
                ? `${parsed.productName} (${parsed.brand})`
                : parsed.productName;
            setDishName(fullName);
            const initialAmt = parsed.servingAmount ?? parsed.packageAmount ?? 100;
            const safeAmt = Math.max(10, Math.min(2000, initialAmt));
            setLabelAmount(safeAmt);
            setLabelAmountText(String(safeAmt));
          }
          setStatus('ready');
        } else {
          const analyzed = await analyzeFoodPhoto(compressed, hint);
          setResult(analyzed);
          if (analyzed.isEdible) {
            setDishName(analyzed.dishName);
            setGramsText(String(analyzed.grams));
            if (
              analyzed.inputKind === 'order_screenshot' &&
              analyzed.orderItems &&
              analyzed.orderItems.length > 0
            ) {
              setOrderDrafts(buildOrderDrafts(analyzed.orderItems));
            }
          }
          setStatus('ready');
        }
      } catch (err) {
        setStatus('error');
        setErrorMsg(
          err instanceof Error
            ? err.message
            : activeMode === 'label'
              ? 'Не удалось прочитать этикетку.'
              : 'Не удалось распознать блюдо.',
        );
      }
    },
    [scanMode],
  );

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
    setOrderDrafts([]);
    setLabelResult(null);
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
    void runPhotoAnalysis(photo, compositionText, scanMode);
  };

  const labelDislikedHits = useMemo(() => {
    if (!labelResult?.isLabel) return [];
    return findDislikedFoodHitsInText(
      `${labelResult.productName} ${labelResult.brand ?? ''} ${labelResult.ingredientsText}`,
      state.dislikedFoods,
    );
  }, [labelResult, state.dislikedFoods]);

  const labelScaled = useMemo(() => {
    if (!labelResult?.isLabel) {
      return { kcal: 0, protein: 0, fat: 0, carbs: 0 };
    }
    const mult = labelAmount / 100;
    return {
      kcal: Math.round(labelResult.kcalPer100 * mult),
      protein: Math.round(labelResult.proteinPer100 * mult),
      fat: Math.round(labelResult.fatPer100 * mult),
      carbs: Math.round(labelResult.carbsPer100 * mult),
    };
  }, [labelResult, labelAmount]);

  const labelPresets = useMemo(() => {
    if (!labelResult?.isLabel) return [];
    const u = labelResult.unit === 'ml' ? 'мл' : 'г';
    const list: { label: string; amount: number }[] = [{ label: `100 ${u}`, amount: 100 }];
    if (labelResult.servingAmount && labelResult.servingAmount !== 100) {
      list.push({
        label: `Порция (${labelResult.servingAmount} ${u})`,
        amount: labelResult.servingAmount,
      });
    }
    if (labelResult.packageAmount && labelResult.packageAmount >= 40) {
      const half = Math.round(labelResult.packageAmount / 2);
      if (half !== 100 && half !== labelResult.servingAmount) {
        list.push({ label: `Полпачки (${half} ${u})`, amount: half });
      }
      if (
        labelResult.packageAmount !== 100 &&
        labelResult.packageAmount !== labelResult.servingAmount
      ) {
        list.push({
          label: `Вся пачка (${labelResult.packageAmount} ${u})`,
          amount: labelResult.packageAmount,
        });
      }
    }
    return list.slice(0, 4);
  }, [labelResult]);

  const applyLabelManualAmount = (rawStr: string) => {
    const digits = rawStr.replace(/[^\d]/g, '').slice(0, 4);
    setLabelAmountText(digits);
    if (!digits) return;
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      setLabelAmount(Math.max(5, Math.min(3000, parsed)));
    }
  };

  const handleConfirmAddLabel = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!labelResult?.isLabel) return;
    const finalName = dishName.trim() || labelResult.productName;
    const unitLabel = labelResult.unit === 'ml' ? 'мл' : 'г';

    addFreeFoodEntries([
      {
        name: finalName,
        grams: labelAmount,
        unitSummary: `${labelAmount} ${unitLabel}`,
        kcal: labelScaled.kcal,
        protein: labelScaled.protein,
        fat: labelScaled.fat,
        carbs: labelScaled.carbs,
        source: 'label',
      },
    ]);

    // Сохраняем распознанный продукт с упаковки в локальный кэш для будущих мгновенных поисков офлайн
    saveProductsToCache([
      {
        id: `label-${Date.now()}`,
        name: labelResult.productName,
        brand: labelResult.brand,
        unit: labelResult.unit,
        kcalPer100: labelResult.kcalPer100,
        proteinPer100: labelResult.proteinPer100,
        fatPer100: labelResult.fatPer100,
        carbsPer100: labelResult.carbsPer100,
        packageAmount: labelResult.packageAmount,
        servingAmount: labelResult.servingAmount ?? labelResult.packageAmount ?? 100,
        servingLabel: labelResult.packageAmount
          ? `Упаковка ${labelResult.packageAmount} ${unitLabel}`
          : `100 ${unitLabel}`,
        source: 'cache',
        sourceBadge: 'С этикетки',
        cachedAt: Date.now(),
      },
    ]);

    emitParticlesFromEvent(e, 'meal');
    stopCameraStream();
    setPhoto(null);
    setLabelResult(null);
    setStatus('camera');
    onSaved?.();
    onClose();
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

  const isOrderScreenshotResult = Boolean(
    status === 'ready' &&
      result?.isEdible &&
      result.inputKind === 'order_screenshot' &&
      orderDrafts.length > 0,
  );

  const orderTotals = useMemo(() => {
    let selectedCount = 0;
    let kcal = 0;
    let protein = 0;
    let fat = 0;
    let carbs = 0;
    for (const d of orderDrafts) {
      if (!d.selected) continue;
      const m = computeOrderDraftMetrics(d);
      selectedCount += 1;
      kcal += m.kcal;
      protein += m.protein;
      fat += m.fat;
      carbs += m.carbs;
    }
    return { selectedCount, kcal, protein, fat, carbs };
  }, [orderDrafts]);

  const toggleOrderItemSelected = (id: string) => {
    setOrderDrafts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item)),
    );
  };

  const setOrderItemMultiplier = (id: string, mult: number) => {
    setOrderDrafts((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextGrams = Math.max(5, Math.round(item.baseGrams * mult));
        return {
          ...item,
          selected: true,
          multiplier: mult,
          gramsOverride: null,
          gramsText: String(nextGrams),
        };
      }),
    );
  };

  const toggleOrderItemGramsEditor = (id: string) => {
    setOrderDrafts((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, gramsEditorOpen: !item.gramsEditorOpen } : item,
      ),
    );
  };

  const updateOrderItemGrams = (id: string, rawStr: string) => {
    const digits = rawStr.replace(/[^\d]/g, '').slice(0, 4);
    setOrderDrafts((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (!digits) return { ...item, gramsText: '' };
        const parsed = Number.parseInt(digits, 10);
        if (!Number.isFinite(parsed) || parsed <= 0) return { ...item, gramsText: digits };
        const clamped = Math.max(5, Math.min(3000, parsed));
        return {
          ...item,
          selected: true,
          gramsOverride: clamped,
          gramsText: digits,
        };
      }),
    );
  };

  const handleConfirmAddOrder = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!result?.isEdible || orderTotals.selectedCount === 0) return;
    const merchantPrefix = result.merchantName ? `${result.merchantName}: ` : '';
    const entries = orderDrafts
      .filter((d) => d.selected)
      .map((d) => {
        const m = computeOrderDraftMetrics(d);
        const unitLabel = d.unit === 'ml' ? 'мл' : 'г';
        const multLabel =
          d.gramsOverride === null && d.multiplier !== 1
            ? ` (×${String(d.multiplier).replace('.', ',')})`
            : '';
        return {
          name: `${merchantPrefix}${d.name}${multLabel}`,
          grams: m.grams,
          unitSummary: `${m.grams} ${unitLabel}`,
          kcal: m.kcal,
          protein: m.protein,
          fat: m.fat,
          carbs: m.carbs,
          source: 'photo' as const,
          confidence: result.confidence,
        };
      });

    if (entries.length === 0) return;
    addFreeFoodEntries(entries);
    emitParticlesFromEvent(e, 'meal');
    stopCameraStream();
    setPhoto(null);
    setResult(null);
    setOrderDrafts([]);
    setCompositionText('');
    setCompositionOpen(false);
    setStatus('camera');
    onSaved?.();
    onClose();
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
    setOrderDrafts([]);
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
    setOrderDrafts([]);
    setLabelResult(null);
    setStatus('camera');
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={handleCloseClean}
      title={
        status === 'camera'
          ? scanMode === 'label'
            ? 'Сканер этикетки'
            : 'Камера и чеки'
          : scanMode === 'label'
            ? 'Состав и КБЖУ с упаковки'
            : isOrderScreenshotResult
              ? 'Распознан заказ'
              : 'Разбор блюда'
      }
      subtitle={
        status === 'camera'
          ? scanMode === 'label'
            ? 'Сними состав и таблицу КБЖУ на упаковке'
            : 'Сними блюдо или выбери скриншот заказа из галереи'
          : isOrderScreenshotResult && result?.merchantName
            ? `${result.merchantName} · ${orderDrafts.length} поз.`
            : photo
              ? `Снимок ${photo.sizeKb} КБ · ${photo.width}×${photo.height}`
              : 'Оценка КБЖУ'
      }
    >
      {() => (
        <div className="space-y-3.5 pb-1">
          {/* Переключатель режимов камеры: Блюдо | Состав / Этикетка */}
          {status === 'camera' && (
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-surface-raised p-1">
              <button
                type="button"
                onClick={() => setScanMode('dish')}
                className={`flex min-h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold ${
                  scanMode === 'dish' ? 'bg-accent text-accent-on' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Utensils className="h-3.5 w-3.5" />
                Блюдо / Чек
              </button>
              <button
                type="button"
                onClick={() => setScanMode('label')}
                className={`flex min-h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold ${
                  scanMode === 'label'
                    ? 'bg-accent text-accent-on'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Состав / Этикетка
              </button>
            </div>
          )}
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

                {/* Рамка кадрирования при живой камере */}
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
                      {scanMode === 'label' ? 'Наведи на состав и КБЖУ' : 'Блюдо, заказ или чек'}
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
                    {status === 'compressing'
                      ? 'Подготавливаю изображение…'
                      : scanMode === 'label'
                        ? 'Читаю состав и КБЖУ с этикетки…'
                        : 'Разбираю блюдо или позиции заказа…'}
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

          {/* ==================== 5A. МУЛЬТИ-РЕЗУЛЬТАТ СКРИНШОТА ЗАКАЗА / ЧЕКА ==================== */}
          {isOrderScreenshotResult && result && (
            <div className="animate-reveal space-y-3.5">
              {/* Шапка заказа: сеть + точность + переснять/галерея */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[10.5px] font-extrabold text-accent-bright">
                    <ReceiptText className="h-3 w-3 shrink-0" />
                    {result.merchantName ?? 'Заказ из приложения'}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      CONFIDENCE_LABELS[result.confidence].cls
                    }`}
                  >
                    {CONFIDENCE_LABELS[result.confidence].text}
                  </span>
                </div>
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

              {/* Живой итог по отмеченным позициям */}
              <div className="grid grid-cols-4 divide-x divide-line rounded-[22px] bg-surface-raised/70 py-3 text-center font-mono tabular-nums">
                <div>
                  <p className="text-lg font-extrabold text-accent-bright">{orderTotals.kcal}</p>
                  <p className="text-[10px] text-ink-subtle">ккал</p>
                </div>
                <div>
                  <p className="text-base font-extrabold text-ink">{orderTotals.protein} г</p>
                  <p className="text-[10px] text-ink-subtle">белки</p>
                </div>
                <div>
                  <p className="text-base font-extrabold text-ink">{orderTotals.fat} г</p>
                  <p className="text-[10px] text-ink-subtle">жиры</p>
                </div>
                <div>
                  <p className="text-base font-extrabold text-ink">{orderTotals.carbs} г</p>
                  <p className="text-[10px] text-ink-subtle">углев.</p>
                </div>
              </div>

              {/* Список позиций заказа с чекбоксами, множителями и ручными граммами */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="text-[11px] font-bold text-ink-muted">
                    Позиции заказа ({orderTotals.selectedCount} из {orderDrafts.length})
                  </span>
                  {orderDrafts.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        const allSelected = orderTotals.selectedCount === orderDrafts.length;
                        setOrderDrafts((prev) =>
                          prev.map((item) => ({ ...item, selected: !allSelected })),
                        );
                      }}
                      className="text-[11px] font-bold text-accent-bright"
                    >
                      {orderTotals.selectedCount === orderDrafts.length
                        ? 'Снять все'
                        : 'Выбрать все'}
                    </button>
                  )}
                </div>

                <div className="max-h-[38dvh] space-y-2 overflow-y-auto pr-0.5">
                  {orderDrafts.map((item) => {
                    const m = computeOrderDraftMetrics(item);
                    const unitLabel = item.unit === 'ml' ? 'мл' : 'г';
                    const dislikedHits = findDislikedFoodHitsInText(item.name, state.dislikedFoods);
                    const extraQtyChip =
                      !ORDER_QUICK_MULTIPLIERS.includes(item.multiplier) &&
                      item.gramsOverride === null
                        ? item.multiplier
                        : null;

                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl bg-surface-raised/65 p-3 transition-opacity duration-150 ${
                          item.selected ? 'opacity-100' : 'opacity-50'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            aria-pressed={item.selected}
                            aria-label={`Выбрать ${item.name}`}
                            onClick={() => toggleOrderItemSelected(item.id)}
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-transform duration-100 active:scale-90 ${
                              item.selected
                                ? 'bg-accent text-accent-on'
                                : 'border border-line-strong bg-surface text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => toggleOrderItemSelected(item.id)}
                                className="min-w-0 flex-1 text-left"
                              >
                                <p className="text-xs leading-snug font-extrabold text-ink">
                                  {item.name}
                                </p>
                                <p className="mt-0.5 font-mono text-[10.5px] text-ink-muted tabular-nums">
                                  {m.grams} {unitLabel} · Б {m.protein} · Ж {m.fat} · У {m.carbs}
                                </p>
                              </button>
                              <span className="shrink-0 font-mono text-xs font-extrabold text-accent-bright tabular-nums">
                                {m.kcal} ккал
                              </span>
                            </div>

                            {dislikedHits.length > 0 && (
                              <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-terracotta-soft px-2 py-0.5 text-[10px] font-bold text-terracotta">
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                Исключения: {dislikedHits.join(', ')}
                              </p>
                            )}

                            {/* Быстрые доли/множители + кнопка ручного ввода граммов */}
                            <div className="mt-2 flex flex-wrap items-center gap-1">
                              {ORDER_QUICK_MULTIPLIERS.map((mult) => {
                                const active =
                                  item.gramsOverride === null && item.multiplier === mult;
                                return (
                                  <button
                                    key={mult}
                                    type="button"
                                    onClick={() => setOrderItemMultiplier(item.id, mult)}
                                    className={`rounded-lg px-2 py-1 font-mono text-[10.5px] font-extrabold tabular-nums transition-transform duration-100 active:scale-95 ${
                                      active
                                        ? 'bg-accent text-accent-on'
                                        : 'bg-surface text-ink-muted hover:text-ink'
                                    }`}
                                  >
                                    ×{String(mult).replace('.', ',')}
                                  </button>
                                );
                              })}
                              {extraQtyChip !== null && (
                                <span className="rounded-lg bg-accent px-2 py-1 font-mono text-[10.5px] font-extrabold text-accent-on tabular-nums">
                                  ×{extraQtyChip}
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => toggleOrderItemGramsEditor(item.id)}
                                className={`ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[10.5px] font-bold tabular-nums ${
                                  item.gramsEditorOpen || item.gramsOverride !== null
                                    ? 'bg-accent-soft text-accent-bright'
                                    : 'bg-surface text-ink-muted hover:text-ink'
                                }`}
                                aria-label={`Изменить вес позиции ${item.name}`}
                              >
                                <Pencil className="h-2.5 w-2.5" />
                                {m.grams} {unitLabel}
                              </button>
                            </div>

                            {item.gramsEditorOpen && (
                              <div className="animate-reveal mt-2 flex items-center gap-2">
                                <span className="text-[10.5px] font-semibold text-ink-muted">
                                  Точный вес ({unitLabel}):
                                </span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  value={item.gramsText}
                                  onChange={(e) => updateOrderItemGrams(item.id, e.target.value)}
                                  onBlur={() =>
                                    setOrderDrafts((prev) =>
                                      prev.map((row) =>
                                        row.id === item.id
                                          ? {
                                              ...row,
                                              gramsText: String(
                                                computeOrderDraftMetrics(row).grams,
                                              ),
                                            }
                                          : row,
                                      ),
                                    )
                                  }
                                  aria-label={`Вес для ${item.name}`}
                                  className="h-8 w-20 rounded-xl bg-surface px-2 text-center font-mono text-xs font-extrabold text-ink tabular-nums focus:outline-none focus:ring-1 focus:ring-accent"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {result.note && <p className="text-[11px] text-ink-subtle">{result.note}</p>}

              <button
                type="button"
                disabled={orderTotals.selectedCount === 0}
                onClick={handleConfirmAddOrder}
                className="btn-primary flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-5 text-sm font-extrabold text-accent-on disabled:opacity-45"
              >
                <Sparkles className="h-4 w-4" />
                Добавить выбранное ({orderTotals.selectedCount}) · +{orderTotals.kcal} ккал
              </button>
            </div>
          )}

          {/* ==================== 5B. РЕЗУЛЬТАТ СЪЕДОБНОГО БЛЮДА ==================== */}
          {status === 'ready' && result && result.isEdible && !isOrderScreenshotResult && (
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

          {/* ==================== 6. ОТКЛОНЕНИЕ НЕ-ЭТИКЕТКИ (OCR) ==================== */}
          {status === 'ready' && labelResult && !labelResult.isLabel && (
            <div className="animate-reveal space-y-3.5">
              <div className="rounded-[22px] bg-terracotta-soft p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-surface text-terracotta">
                    <Ban className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-ink">Этикетка не распознана</p>
                    <p className="mt-1 text-xs leading-relaxed font-semibold text-terracotta">
                      {labelResult.rejectionReason ??
                        'Сними ближе таблицу КБЖУ и текст состава при хорошем освещении.'}
                    </p>
                  </div>
                </div>
              </div>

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

          {/* ==================== 7. РЕЗУЛЬТАТ СКАНЕРА СОСТАВА / ЭТИКЕТКИ (OCR) ==================== */}
          {status === 'ready' && labelResult && labelResult.isLabel && (
            <div className="animate-reveal space-y-3.5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-sage-soft px-2.5 py-0.5 text-[10.5px] font-extrabold text-sage">
                    С этикетки · на 100 {labelResult.unit === 'ml' ? 'мл' : 'г'}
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
                  aria-label="Название продукта с этикетки"
                  className="font-display min-h-11 w-full rounded-2xl bg-surface-raised px-3.5 text-base font-extrabold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>

              {/* Автопроверка состава через морфологический матчер нелюбимых продуктов */}
              {labelDislikedHits.length > 0 && (
                <div className="flex items-start gap-2.5 rounded-2xl bg-terracotta-soft p-3 text-xs">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
                  <div className="min-w-0">
                    <p className="font-extrabold text-terracotta">
                      В составе есть нелюбимые продукты: {labelDislikedHits.join(', ')}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Проверено автоматически по твоему списку исключений.
                    </p>
                  </div>
                </div>
              )}

              {/* Короткая оценка состава + раскрываемый полный текст состава */}
              <div className="rounded-2xl bg-surface-raised/65 p-3 text-xs">
                <p className="leading-snug font-semibold text-ink">
                  {labelResult.compositionSummary}
                </p>
                {labelResult.ingredientsText && (
                  <details className="disclosure mt-2 border-t border-line pt-2">
                    <summary className="text-[11px] font-bold text-ink-muted hover:text-ink">
                      Полный состав с упаковки
                    </summary>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-ink-subtle">
                      {labelResult.ingredientsText}
                    </p>
                  </details>
                )}
              </div>

              {/* Пересчитанные КБЖУ на выбранную порцию */}
              <div className="grid grid-cols-4 divide-x divide-line rounded-[22px] bg-surface-raised/70 py-3 text-center font-mono tabular-nums">
                <div>
                  <p className="text-lg font-extrabold text-accent-bright">{labelScaled.kcal}</p>
                  <p className="text-[10px] text-ink-subtle">ккал</p>
                </div>
                <div>
                  <p className="text-base font-extrabold text-ink">{labelScaled.protein} г</p>
                  <p className="text-[10px] text-ink-subtle">белки</p>
                </div>
                <div>
                  <p className="text-base font-extrabold text-ink">{labelScaled.fat} г</p>
                  <p className="text-[10px] text-ink-subtle">жиры</p>
                </div>
                <div>
                  <p className="text-base font-extrabold text-ink">{labelScaled.carbs} г</p>
                  <p className="text-[10px] text-ink-subtle">углев.</p>
                </div>
              </div>

              <p className="text-center font-mono text-[10.5px] text-ink-subtle tabular-nums">
                На 100 {labelResult.unit === 'ml' ? 'мл' : 'г'}: {labelResult.kcalPer100} ккал · Б{' '}
                {labelResult.proteinPer100} · Ж {labelResult.fatPer100} · У{' '}
                {labelResult.carbsPer100}
              </p>

              {/* Пресеты порции + ручной ввод граммов/мл */}
              <div className="space-y-2.5 rounded-2xl bg-surface-raised/55 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">
                    Сколько съел ({labelResult.unit === 'ml' ? 'мл' : 'г'})
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={labelAmountText}
                    onChange={(e) => applyLabelManualAmount(e.target.value)}
                    onBlur={() => setLabelAmountText(String(labelAmount))}
                    aria-label="Количество продукта"
                    className="h-9 w-[5rem] rounded-xl bg-surface px-2 text-center font-mono text-xs font-extrabold text-ink tabular-nums focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>

                {labelPresets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {labelPresets.map((preset) => {
                      const active = labelAmount === preset.amount;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setLabelAmount(preset.amount);
                            setLabelAmountText(String(preset.amount));
                          }}
                          className={`rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition-transform duration-100 active:scale-[0.95] ${
                            active
                              ? 'bg-accent text-accent-on'
                              : 'bg-surface text-ink-muted hover:text-ink'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleConfirmAddLabel}
                className="btn-primary flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-5 text-sm font-extrabold text-accent-on"
              >
                <Sparkles className="h-4 w-4" />
                Добавить в день · +{labelScaled.kcal} ккал
              </button>
            </div>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
