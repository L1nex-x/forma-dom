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
  SwitchCamera,
  Utensils,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { SegmentedControl } from '../../design-system/SegmentedControl';
import { WaterDropIcon } from '../../design-system/WaterDropIcon';
import type { FreeFoodEntry } from '../../types/app';
import { findDislikedFoodHitsInText } from '../../utils/dislikedFoodsMatcher';
import {
  analyzeFoodLabel,
  analyzeFoodPhotoInitial,
  type CompressedPhoto,
  captureVideoFrameForVision,
  compressImageForVision,
  type FoodInitialAnalysisResult,
  type FoodLabelAnalysisResult,
  formatFoodAiError,
  isAbortError,
  type RecognizedOrderItem,
} from '../../utils/foodVision';
import {
  computeLiquidEntryHydration,
  type DrinkCategory,
  getDrinkCategoryShortLabel,
} from '../../utils/hydration';
import { saveProductsToCache } from '../../utils/onlineFoodSearch';
import { DrinkHydrationPill } from './DrinkHydrationPill';
import { FoodClarificationSheet } from './FoodClarificationSheet';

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
  drinkCategory?: DrinkCategory;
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
      drinkCategory: it.drinkCategory,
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
  const { state, addFreeFoodEntries, addWater } = useApp();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackCameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const compositionInputRef = useRef<HTMLInputElement | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);

  const abortActiveAnalysis = useCallback(() => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
  }, []);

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
  const [result, setResult] = useState<FoodInitialAnalysisResult | null>(null);
  const [orderDrafts, setOrderDrafts] = useState<OrderDraftItem[]>([]);
  const [labelResult, setLabelResult] = useState<FoodLabelAnalysisResult | null>(null);
  const [dishName, setDishName] = useState('');
  const [labelAmount, setLabelAmount] = useState(100);
  const [labelAmountText, setLabelAmountText] = useState('100');
  const [orderIncludeWater, setOrderIncludeWater] = useState(true);
  const [orderWaterOverrideMl, setOrderWaterOverrideMl] = useState<number | null>(null);
  const [labelIncludeWater, setLabelIncludeWater] = useState(true);
  const [labelWaterOverrideMl, setLabelWaterOverrideMl] = useState<number | null>(null);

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
      abortActiveAnalysis();
      const controller = new AbortController();
      activeAbortRef.current = controller;

      const activeMode = modeOverride ?? scanMode;
      setErrorMsg(null);
      setResult(null);
      setOrderDrafts([]);
      setLabelResult(null);
      setPhoto(compressed);
      setStatus('analyzing');
      try {
        if (activeMode === 'label') {
          const parsed = await analyzeFoodLabel(compressed, controller.signal);
          if (controller.signal.aborted) return;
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
            setLabelIncludeWater(true);
            setLabelWaterOverrideMl(null);
          }
          setStatus('ready');
        } else {
          const analyzed = await analyzeFoodPhotoInitial(compressed, hint, controller.signal);
          if (controller.signal.aborted) return;
          setResult(analyzed);
          if (analyzed.isEdible) {
            setDishName(analyzed.dishName);
            if (
              analyzed.inputKind === 'order_screenshot' &&
              analyzed.orderItems &&
              analyzed.orderItems.length > 0
            ) {
              setOrderDrafts(buildOrderDrafts(analyzed.orderItems));
              setOrderIncludeWater(true);
              setOrderWaterOverrideMl(null);
            }
          }
          setStatus('ready');
        }
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return;
        setStatus('error');
        setErrorMsg(
          formatFoodAiError(
            err,
            activeMode === 'label'
              ? 'Не удалось распознать упаковку. Нажми «Повторить» или сними чётче.'
              : 'Не удалось распознать блюдо. Нажми «Повторить» — фото сохранено.',
          ),
        );
      } finally {
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
        }
      }
    },
    [abortActiveAnalysis, scanMode],
  );

  const runFileAnalysis = useCallback(
    async (targetFile: File, hint?: string) => {
      abortActiveAnalysis();
      stopCameraStream();
      setErrorMsg(null);
      setResult(null);
      setStatus('compressing');
      try {
        // Для OCR-этикеток оставляем 1024px (0.82), для фото еды — быстрый компактный 896px (0.78)
        const maxSide = scanMode === 'label' ? 1024 : 896;
        const quality = scanMode === 'label' ? 0.82 : 0.78;
        const compressed = await compressImageForVision(targetFile, maxSide, quality);
        await runPhotoAnalysis(compressed, hint);
      } catch (err) {
        if (isAbortError(err)) return;
        setStatus('error');
        setErrorMsg(
          formatFoodAiError(
            err,
            'Не удалось открыть выбранное фото. Попробуй другой файл или камеру.',
          ),
        );
      }
    },
    [abortActiveAnalysis, runPhotoAnalysis, scanMode, stopCameraStream],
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

  // Гарантированно освобождаем камеру и отменяем зависший запрос при размонтировании
  useEffect(
    () => () => {
      abortActiveAnalysis();
      stopCameraStream();
    },
    [abortActiveAnalysis, stopCameraStream],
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
      const maxSide = scanMode === 'label' ? 1024 : 896;
      const quality = scanMode === 'label' ? 0.82 : 0.78;
      const captured = captureVideoFrameForVision(video, maxSide, quality);
      stopCameraStream();
      void runPhotoAnalysis(captured, compositionText);
    } catch (err) {
      setStatus('error');
      setErrorMsg(formatFoodAiError(err, 'Не удалось сделать снимок. Попробуй ещё раз.'));
    }
  };

  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void runFileAnalysis(file, compositionText);
  };

  const handleRetake = () => {
    abortActiveAnalysis();
    setPhoto(null);
    setResult(null);
    setOrderDrafts([]);
    setLabelResult(null);
    setErrorMsg(null);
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
      setLabelWaterOverrideMl(null);
    }
  };

  const labelHydration = useMemo(() => {
    if (!labelResult?.isLabel) {
      return {
        drinkVolumeMl: 0,
        drinkCategory: 'none' as const,
        hydrationMl: 0,
        isPureWater: false,
      };
    }
    return computeLiquidEntryHydration({
      name: dishName.trim() || labelResult.productName,
      unit: labelResult.unit,
      amount: labelAmount,
      kcal: labelScaled.kcal,
    });
  }, [dishName, labelAmount, labelResult, labelScaled.kcal]);

  const activeLabelWaterMl =
    labelIncludeWater && labelHydration.hydrationMl > 0
      ? (labelWaterOverrideMl ?? labelHydration.hydrationMl)
      : 0;

  const handleSaveWaterOnly = (ml: number, e: React.MouseEvent<HTMLButtonElement>) => {
    const safeMl = Math.max(10, Math.min(3000, Math.round(ml)));
    addWater(safeMl);
    emitParticlesFromEvent(e, 'water');
    stopCameraStream();
    setPhoto(null);
    setResult(null);
    setOrderDrafts([]);
    setCompositionText('');
    setCompositionOpen(false);
    setLabelResult(null);
    setStatus('camera');
    onSaved?.();
    onClose();
  };

  const handleConfirmAddLabel = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!labelResult?.isLabel) return;
    const finalName = dishName.trim() || labelResult.productName;
    const unitLabel = labelResult.unit === 'ml' ? 'мл' : 'г';

    addFreeFoodEntries([
      {
        name: finalName,
        grams: labelAmount,
        isLiquid: labelResult.unit === 'ml',
        unitSummary: `${labelAmount} ${unitLabel}`,
        kcal: labelScaled.kcal,
        protein: labelScaled.protein,
        fat: labelScaled.fat,
        carbs: labelScaled.carbs,
        source: 'label',
        hydrationMl: activeLabelWaterMl > 0 ? activeLabelWaterMl : undefined,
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
        sourceBadge: labelResult.recognitionSource === 'front_pack' ? 'По упаковке' : 'С этикетки',
        cachedAt: Date.now(),
      },
    ]);

    emitParticlesFromEvent(e, activeLabelWaterMl > 0 ? 'water' : 'meal');
    stopCameraStream();
    setPhoto(null);
    setLabelResult(null);
    setStatus('camera');
    onSaved?.();
    onClose();
  };

  const handleSavedClarifiedDish = (
    entry: Omit<FreeFoodEntry, 'id'>,
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    addFreeFoodEntries([entry]);
    emitParticlesFromEvent(e, 'meal');
    if (entry.hydrationMl && entry.hydrationMl > 0) {
      emitParticlesFromEvent(e, 'water');
    }
    stopCameraStream();
    setPhoto(null);
    setResult(null);
    setOrderDrafts([]);
    setCompositionText('');
    setCompositionOpen(false);
    setLabelResult(null);
    setStatus('camera');
    onSaved?.();
    onClose();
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
    let hydrationMl = 0;
    const drinkNames: string[] = [];
    for (const d of orderDrafts) {
      if (!d.selected) continue;
      const m = computeOrderDraftMetrics(d);
      const h = computeLiquidEntryHydration({
        name: d.name,
        unit: d.unit,
        amount: m.grams,
        kcal: m.kcal,
        explicitCategory: d.drinkCategory,
      });
      selectedCount += 1;
      kcal += m.kcal;
      protein += m.protein;
      fat += m.fat;
      carbs += m.carbs;
      if (h.hydrationMl > 0) {
        hydrationMl += h.hydrationMl;
        drinkNames.push(d.name);
      }
    }
    return { selectedCount, kcal, protein, fat, carbs, hydrationMl, drinkNames };
  }, [orderDrafts]);

  const activeOrderWaterMl =
    orderIncludeWater && orderTotals.hydrationMl > 0
      ? (orderWaterOverrideMl ?? orderTotals.hydrationMl)
      : 0;

  const toggleOrderItemSelected = (id: string) => {
    setOrderWaterOverrideMl(null);
    setOrderDrafts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item)),
    );
  };

  const setOrderItemMultiplier = (id: string, mult: number) => {
    setOrderWaterOverrideMl(null);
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
    setOrderWaterOverrideMl(null);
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
    const waterScale =
      activeOrderWaterMl > 0 && orderTotals.hydrationMl > 0
        ? activeOrderWaterMl / orderTotals.hydrationMl
        : 0;
    const entries = orderDrafts
      .filter((d) => d.selected)
      .map((d) => {
        const m = computeOrderDraftMetrics(d);
        const h = computeLiquidEntryHydration({
          name: d.name,
          unit: d.unit,
          amount: m.grams,
          kcal: m.kcal,
          explicitCategory: d.drinkCategory,
        });
        const entryHydrationMl =
          waterScale > 0 && h.hydrationMl > 0 ? Math.round(h.hydrationMl * waterScale) : undefined;
        const unitLabel = d.unit === 'ml' ? 'мл' : 'г';
        const multLabel =
          d.gramsOverride === null && d.multiplier !== 1
            ? ` (×${String(d.multiplier).replace('.', ',')})`
            : '';
        return {
          name: `${merchantPrefix}${d.name}${multLabel}`,
          grams: m.grams,
          isLiquid: d.unit === 'ml',
          unitSummary: `${m.grams} ${unitLabel}`,
          kcal: m.kcal,
          protein: m.protein,
          fat: m.fat,
          carbs: m.carbs,
          source: 'photo' as const,
          confidence: result.confidence,
          hydrationMl: entryHydrationMl && entryHydrationMl > 0 ? entryHydrationMl : undefined,
        };
      });

    if (entries.length === 0) return;
    addFreeFoodEntries(entries);
    emitParticlesFromEvent(e, 'meal');
    if (activeOrderWaterMl > 0) {
      emitParticlesFromEvent(e, 'water');
    }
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
    abortActiveAnalysis();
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
            ? 'Этикетка'
            : 'Камера и чеки'
          : scanMode === 'label'
            ? 'С упаковки'
            : isOrderScreenshotResult
              ? 'Заказ'
              : 'Разбор блюда'
      }
      subtitle={
        status === 'camera' && scanMode === 'label'
          ? 'Таблица КБЖУ или лицевая сторона / логотип'
          : isOrderScreenshotResult && result?.merchantName
            ? `${result.merchantName} · ${orderDrafts.length} поз.`
            : undefined
      }
    >
      {() => (
        <div className="space-y-3.5 pb-1">
          {/* Переключатель режимов камеры: единый открытый SegmentedControl */}
          {status === 'camera' && (
            <SegmentedControl
              options={[
                { id: 'dish', label: 'Блюдо / Чек', icon: Utensils },
                { id: 'label', label: 'Этикетка', icon: FileText },
              ]}
              value={scanMode}
              onChange={setScanMode}
              ariaLabel="Режим камеры питания"
            />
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
                      {scanMode === 'label'
                        ? 'Этикетка или упаковка / логотип'
                        : 'Блюдо, заказ или чек'}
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
                      <p className="text-sm font-semibold text-ink">Камера не открылась</p>
                      <p className="text-xs text-ink-muted">
                        {cameraError ?? 'Выбери фото из галереи или открой системную камеру.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void startCameraStream(facingMode)}
                        className="btn-outline inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-ink"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Повторить
                      </button>
                      <button
                        type="button"
                        onClick={() => fallbackCameraInputRef.current?.click()}
                        className="btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 font-display text-[13.5px] font-bold tracking-[0.02em] uppercase"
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
                  className="btn-outline flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-2 py-1.5 text-ink"
                >
                  <ImagePlus className="h-4.5 w-4.5 text-accent-bright" />
                  <span className="font-display text-[11px] font-semibold tracking-[0.02em] uppercase">
                    Галерея
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleCaptureShutter}
                  disabled={cameraState !== 'live'}
                  aria-label="Снять фото блюда"
                  className={`flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full border-[3px] bg-surface-raised p-1 transition-transform duration-100 active:scale-[0.91] ${
                    cameraState === 'live'
                      ? 'border-accent'
                      : 'cursor-not-allowed border-line-strong opacity-60'
                  }`}
                >
                  <span
                    className={`h-full w-full rounded-full ${
                      cameraState === 'live' ? 'bg-accent' : 'bg-surface'
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCompositionOpen((v) => !v);
                    window.setTimeout(() => compositionInputRef.current?.focus(), 60);
                  }}
                  className={`relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-2 py-1.5 ${
                    compositionText.trim()
                      ? 'btn-primary bg-accent-soft text-accent-bright'
                      : 'btn-outline text-ink'
                  }`}
                >
                  <FileText className="h-4.5 w-4.5" />
                  <span className="font-display text-[11px] font-semibold tracking-[0.02em] uppercase">
                    Состав
                  </span>
                  {compositionText.trim() && (
                    <span
                      className="absolute top-2 right-3 h-2 w-2 rounded-full bg-accent"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* ==================== 2. МИНИАТЮРА ФОТО + ПРОГРЕСС АНАЛИЗА ==================== */}
          {status !== 'camera' &&
            photo &&
            !(status === 'ready' && result?.isEdible && !isOrderScreenshotResult) && (
              <div className="relative overflow-hidden rounded-[22px] bg-surface-raised">
                <img
                  src={photo.previewDataUrl}
                  alt="Снимок блюда"
                  className="max-h-52 w-full object-cover"
                />
                {(status === 'analyzing' || status === 'compressing') && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-black/60">
                    <div className="scan-beam absolute inset-x-4 top-0 h-0.5 bg-accent" />
                    <div className="inline-flex items-center gap-2 rounded-full bg-surface/95 px-4 py-2 text-xs font-semibold text-ink">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin text-accent-bright" />
                      {status === 'compressing'
                        ? 'Сжимаю фото…'
                        : scanMode === 'label'
                          ? 'Распознаю упаковку…'
                          : 'Разбираю…'}
                    </div>
                    {status === 'analyzing' && (
                      <button
                        type="button"
                        onClick={handleRetake}
                        className="pressable rounded-full bg-surface/90 px-3.5 py-1.5 text-[11px] font-semibold text-ink-muted hover:text-ink"
                      >
                        Отмена
                      </button>
                    )}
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
                    className="btn-primary flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold"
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
                    <p className="text-sm font-semibold text-ink">Это не похоже на еду</p>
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
                  className="btn-primary flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold"
                >
                  <Camera className="h-4 w-4" />
                  Переснять
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="btn-subtle flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-surface-raised px-4 text-xs font-semibold text-ink"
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
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[10.5px] font-semibold text-accent-bright">
                    <ReceiptText className="h-3 w-3 shrink-0" />
                    {result.merchantName ?? 'Заказ из приложения'}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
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
              <div className="grid grid-cols-4 divide-x divide-line rounded-[22px] bg-surface-raised/70 py-3 text-center metric-inline">
                <div>
                  <p className="text-lg font-bold text-accent-bright">{orderTotals.kcal}</p>
                  <p className="text-[10px] text-ink-subtle">ккал</p>
                </div>
                <div>
                  <p className="text-base font-semibold text-ink">{orderTotals.protein} г</p>
                  <p className="text-[10px] text-ink-subtle">белки</p>
                </div>
                <div>
                  <p className="text-base font-semibold text-ink">{orderTotals.fat} г</p>
                  <p className="text-[10px] text-ink-subtle">жиры</p>
                </div>
                <div>
                  <p className="text-base font-semibold text-ink">{orderTotals.carbs} г</p>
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
                                <p className="text-xs leading-snug font-semibold text-ink">
                                  {item.name}
                                </p>
                                <p className="mt-0.5 metric-inline text-[10.5px] text-ink-muted">
                                  {m.grams} {unitLabel} · Б {m.protein} · Ж {m.fat} · У {m.carbs}
                                </p>
                              </button>
                              <span className="shrink-0 metric-inline text-xs font-semibold text-accent-bright">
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
                                    className={`rounded-lg px-2 py-1 metric-inline text-[10.5px] font-semibold transition-transform duration-100 active:scale-95 ${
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
                                <span className="rounded-lg bg-accent px-2 py-1 metric-inline text-[10.5px] font-semibold text-accent-on">
                                  ×{extraQtyChip}
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => toggleOrderItemGramsEditor(item.id)}
                                className={`ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 metric-inline text-[10.5px] font-bold ${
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
                                  className="h-8 w-20 rounded-xl bg-surface px-2 text-center metric-inline text-xs font-semibold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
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

              {orderTotals.hydrationMl > 0 && (
                <DrinkHydrationPill
                  enabled={orderIncludeWater}
                  hydrationMl={orderWaterOverrideMl ?? orderTotals.hydrationMl}
                  detailLabel={
                    orderTotals.drinkNames.length > 0
                      ? orderTotals.drinkNames.slice(0, 2).join(', ')
                      : 'Напитки из заказа'
                  }
                  onToggle={() => setOrderIncludeWater((v) => !v)}
                  onChangeMl={(nextMl) => setOrderWaterOverrideMl(nextMl)}
                />
              )}

              <button
                type="button"
                disabled={orderTotals.selectedCount === 0}
                onClick={handleConfirmAddOrder}
                className="btn-primary flex min-h-13 w-full items-center justify-center gap-2 rounded-full px-5 font-display text-[16.5px] font-bold tracking-[0.02em] uppercase disabled:opacity-45"
              >
                <Check className="h-4 w-4 stroke-[2.6]" />
                Записать ({orderTotals.selectedCount}) · +{orderTotals.kcal} ккал
                {activeOrderWaterMl > 0 ? ` · +${activeOrderWaterMl} мл` : ''}
              </button>
            </div>
          )}

          {/* ==================== 5B. ДВУХШАГОВЫЙ РАЗБОР И УТОЧНЕНИЕ БЛЮДА (v6.0) ==================== */}
          {status === 'ready' && result && result.isEdible && !isOrderScreenshotResult && (
            <FoodClarificationSheet
              initialResult={result}
              photo={photo}
              source="photo"
              onSaved={handleSavedClarifiedDish}
              onAddWaterOnly={handleSaveWaterOnly}
              onRetake={handleRetake}
              onGallery={() => galleryInputRef.current?.click()}
            />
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
                    <p className="text-sm font-semibold text-ink">Упаковка не распознана</p>
                    <p className="mt-1 text-xs leading-relaxed font-semibold text-terracotta">
                      {labelResult.rejectionReason ??
                        'Сними чётче этикетку с КБЖУ или лицевую сторону упаковки с логотипом.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleRetake}
                  className="btn-primary flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold"
                >
                  <Camera className="h-4 w-4" />
                  Переснять
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="btn-subtle flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-surface-raised px-4 text-xs font-semibold text-ink"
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
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                      labelResult.recognitionSource === 'front_pack'
                        ? 'bg-accent-soft text-accent-bright'
                        : 'bg-sage-soft text-sage'
                    }`}
                  >
                    {labelResult.recognitionSource === 'front_pack'
                      ? `По упаковке / логотипу · на 100 ${labelResult.unit === 'ml' ? 'мл' : 'г'}`
                      : `С этикетки · на 100 ${labelResult.unit === 'ml' ? 'мл' : 'г'}`}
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
                  className="font-display min-h-11 w-full rounded-2xl bg-surface-raised px-3.5 text-base font-bold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>

              {/* Автопроверка состава через морфологический матчер нелюбимых продуктов */}
              {labelDislikedHits.length > 0 && (
                <div className="flex items-center gap-2.5 rounded-2xl bg-terracotta-soft p-3 text-xs">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-terracotta" />
                  <p className="min-w-0 font-semibold text-terracotta">
                    Исключения в составе: {labelDislikedHits.join(', ')}
                  </p>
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
                      Состав с упаковки
                    </summary>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-ink-subtle">
                      {labelResult.ingredientsText}
                    </p>
                  </details>
                )}
              </div>

              {/* Пересчитанные КБЖУ на выбранную порцию */}
              <div className="grid grid-cols-4 divide-x divide-line rounded-[22px] bg-surface-raised/70 py-3 text-center metric-inline">
                <div>
                  <p className="text-lg font-bold text-accent-bright">{labelScaled.kcal}</p>
                  <p className="text-[10px] text-ink-subtle">ккал</p>
                </div>
                <div>
                  <p className="text-base font-semibold text-ink">{labelScaled.protein} г</p>
                  <p className="text-[10px] text-ink-subtle">белки</p>
                </div>
                <div>
                  <p className="text-base font-semibold text-ink">{labelScaled.fat} г</p>
                  <p className="text-[10px] text-ink-subtle">жиры</p>
                </div>
                <div>
                  <p className="text-base font-semibold text-ink">{labelScaled.carbs} г</p>
                  <p className="text-[10px] text-ink-subtle">углев.</p>
                </div>
              </div>

              <p className="text-center metric-inline text-[10.5px] text-ink-subtle">
                На 100 {labelResult.unit === 'ml' ? 'мл' : 'г'}: {labelResult.kcalPer100} ккал · Б{' '}
                {labelResult.proteinPer100} · Ж {labelResult.fatPer100} · У{' '}
                {labelResult.carbsPer100}
              </p>

              {/* Пресеты порции + ручной ввод граммов/мл */}
              <div className="space-y-2.5 rounded-2xl bg-surface-raised/55 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">
                    Порция, {labelResult.unit === 'ml' ? 'мл' : 'г'}
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={labelAmountText}
                    onChange={(e) => applyLabelManualAmount(e.target.value)}
                    onBlur={() => setLabelAmountText(String(labelAmount))}
                    aria-label="Количество продукта"
                    className="h-9 w-[5rem] rounded-xl bg-surface px-2 text-center metric-inline text-xs font-semibold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>

                {labelResult.packageAmountEstimated && (
                  <p className="text-[11px] font-medium text-ink-muted">
                    Подставлен стандартный вес упаковки — можно сразу поправить выше
                  </p>
                )}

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
                            setLabelWaterOverrideMl(null);
                          }}
                          className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-transform duration-100 active:scale-[0.95] ${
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

              {labelHydration.hydrationMl > 0 && (
                <DrinkHydrationPill
                  enabled={labelIncludeWater}
                  hydrationMl={labelWaterOverrideMl ?? labelHydration.hydrationMl}
                  detailLabel={`${getDrinkCategoryShortLabel(labelHydration.drinkCategory)} от ${labelAmount} мл`}
                  onToggle={() => setLabelIncludeWater((v) => !v)}
                  onChangeMl={(nextMl) => setLabelWaterOverrideMl(nextMl)}
                />
              )}

              {labelHydration.isPureWater && labelScaled.kcal <= 5 ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={(e) =>
                      handleSaveWaterOnly(labelWaterOverrideMl ?? labelHydration.hydrationMl, e)
                    }
                    className="btn-primary flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-water px-5 font-display text-[16.5px] font-bold tracking-[0.02em] text-water-on uppercase"
                  >
                    <WaterDropIcon className="h-4.5 w-4.5" />
                    Добавить +{labelWaterOverrideMl ?? labelHydration.hydrationMl} мл в воду
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmAddLabel}
                    className="btn-outline flex min-h-10 w-full items-center justify-center rounded-full px-4 text-xs font-semibold text-ink-muted hover:text-ink"
                  >
                    Также записать в дневник питания (0 ккал)
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleConfirmAddLabel}
                  className="btn-primary flex min-h-13 w-full items-center justify-center gap-2 rounded-full px-5 font-display text-[16.5px] font-bold tracking-[0.02em] uppercase"
                >
                  <Check className="h-4 w-4 stroke-[2.6]" />
                  Записать · +{labelScaled.kcal} ккал
                  {activeLabelWaterMl > 0 ? ` · +${activeLabelWaterMl} мл` : ''}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
