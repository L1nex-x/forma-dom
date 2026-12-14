import {
  Camera,
  Eye,
  ImagePlus,
  Lock,
  RefreshCw,
  SlidersHorizontal,
  SwitchCamera,
  Timer,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import {
  compressToProgressJpeg,
  deleteProgressPhoto,
  listProgressPhotos,
  type StoredProgressPhoto,
  saveProgressPhoto,
} from '../../storage/photoDb';
import type { ProgressPhotoPose } from '../../types/app';
import { formatShortDate } from '../../utils/dates';
import { playSoftTick, playTimerDoneFeedback } from '../../utils/feedback';

interface ProgressPhotosSheetProps {
  open: boolean;
  onClose: () => void;
  onCountChanged?: (count: number) => void;
}

const POSES: { id: ProgressPhotoPose; label: string }[] = [
  { id: 'front', label: 'Спереди' },
  { id: 'side', label: 'Сбоку' },
  { id: 'back', label: 'Со спины' },
];

const TIMER_OPTIONS = [0, 3, 5, 10] as const;
const GHOST_OPACITIES = [
  { value: 0, label: 'Выкл' },
  { value: 0.25, label: '25%' },
  { value: 0.45, label: '45%' },
] as const;

interface PhotoWithUrl extends StoredProgressPhoto {
  objectUrl: string;
}

/**
 * 120 Гц слайдер сравнения «До / После»:
 * во время перетаскивания ползунка — НОЛЬ React setState!
 * Линия и clip-path: inset(...) двигаются напрямую через DOM ref в одном rAF.
 */
function BeforeAfterSlider({
  beforePhoto,
  afterPhoto,
}: {
  beforePhoto: PhotoWithUrl;
  afterPhoto: PhotoWithUrl;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const topLayerRef = useRef<HTMLImageElement | null>(null);
  const handleRef = useRef<HTMLDivElement | null>(null);
  const pctRef = useRef<number>(50);
  const rafRef = useRef<number | null>(null);
  const draggingRef = useRef<boolean>(false);

  const applySplit = useCallback((pct: number) => {
    const clamped = Math.max(4, Math.min(96, pct));
    pctRef.current = clamped;
    if (topLayerRef.current) {
      topLayerRef.current.style.clipPath = `inset(0 ${(100 - clamped).toFixed(2)}% 0 0)`;
    }
    if (handleRef.current) {
      handleRef.current.style.transform = `translate3d(${clamped.toFixed(2)}%, 0, 0)`;
    }
  }, []);

  useEffect(() => {
    applySplit(50);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [applySplit, beforePhoto.id, afterPhoto.id]);

  const scheduleFromClientX = useCallback(
    (clientX: number) => {
      const box = containerRef.current?.getBoundingClientRect();
      if (!box || box.width <= 0) return;
      const pct = ((clientX - box.left) / box.width) * 100;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        applySplit(pct);
      });
    },
    [applySplit],
  );

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={0}
      aria-label="Сравнение До и После"
      aria-valuemin={4}
      aria-valuemax={96}
      aria-valuenow={50}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        scheduleFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        scheduleFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') applySplit(pctRef.current - 5);
        if (e.key === 'ArrowRight') applySplit(pctRef.current + 5);
      }}
      className="relative aspect-[3/4] w-full touch-none overflow-hidden rounded-3xl bg-canvas select-none"
    >
      {/* Базовый слой: ПОСЛЕ (справа) */}
      <img
        src={afterPhoto.objectUrl}
        alt={`После (${formatShortDate(afterPhoto.dateKey)})`}
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />

      {/* Верхний слой: ДО (слева), обрезается через GPU clip-path */}
      <img
        ref={topLayerRef}
        src={beforePhoto.objectUrl}
        alt={`До (${formatShortDate(beforePhoto.dateKey)})`}
        draggable={false}
        style={{ clipPath: 'inset(0 50% 0 0)' }}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover will-change-[clip-path]"
      />

      {/* Подписи дат и веса слева / справа */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-full bg-canvas/85 px-2.5 py-1 font-mono text-[10.5px] font-extrabold text-ink tabular-nums">
        До · {formatShortDate(beforePhoto.dateKey)}
        {beforePhoto.weightKg ? ` · ${beforePhoto.weightKg.toFixed(1).replace('.', ',')} кг` : ''}
      </div>
      <div className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-canvas/85 px-2.5 py-1 font-mono text-[10.5px] font-extrabold text-accent-bright tabular-nums">
        После · {formatShortDate(afterPhoto.dateKey)}
        {afterPhoto.weightKg ? ` · ${afterPhoto.weightKg.toFixed(1).replace('.', ',')} кг` : ''}
      </div>

      {/* Вертикальный ползунок (двигается через translate3d(pct%, 0, 0) от ширины контейнера) */}
      <div
        ref={handleRef}
        style={{ transform: 'translate3d(50%, 0, 0)' }}
        className="pointer-events-none absolute inset-y-0 left-0 w-full will-change-transform"
      >
        <div className="absolute inset-y-0 left-0 -ml-px w-0.5 bg-white/95" />
        <div className="absolute top-1/2 left-0 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-accent-on shadow-sm">
          <SlidersHorizontal className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

/**
 * Приватная шторка «До / После» на базе локальной IndexedDB (forma_private_photos_v1):
 * — фото никогда не попадают в localStorage и не отправляются в сеть;
 * — встроенная камера с переключением фронт/тыл, автоспуском 3/5/10с и полупрозрачным Ghost-силуэтом;
 * — плавный 120 Гц слайдер сравнения (0 React re-renders на драге).
 */
export function ProgressPhotosSheet({ open, onClose, onCountChanged }: ProgressPhotosSheetProps) {
  const { state, todayKey } = useApp();
  const [pose, setPose] = useState<ProgressPhotoPose>('front');
  const [mode, setMode] = useState<'compare' | 'camera'>('compare');
  const [photos, setPhotos] = useState<PhotoWithUrl[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Сравнение До / После
  const [beforeId, setBeforeId] = useState<string | null>(null);
  const [afterId, setAfterId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Встроенная камера с Ghost Overlay и автоспуском
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [timerSec, setTimerSec] = useState<0 | 3 | 5 | 10>(5);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [ghostOpacity, setGhostOpacity] = useState<0 | 0.25 | 0.45>(0.25);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const currentWeightKg = useMemo(() => {
    const sorted = [...state.weightEntries].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    return sorted[sorted.length - 1]?.kg ?? state.profile.startWeightKg;
  }, [state.weightEntries, state.profile.startWeightKg]);

  const revokeAllUrls = useCallback(() => {
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current = [];
  }, []);

  const stopCamera = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdown(null);
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const reloadPhotos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listProgressPhotos();
      revokeAllUrls();
      const mapped: PhotoWithUrl[] = list.map((item) => {
        const url = URL.createObjectURL(item.blob);
        objectUrlsRef.current.push(url);
        return { ...item, objectUrl: url };
      });
      setPhotos(mapped);
      onCountChanged?.(mapped.length);
    } catch {
      setError('Не удалось открыть локальное хранилище фото.');
    } finally {
      setLoading(false);
    }
  }, [revokeAllUrls, onCountChanged]);

  // Загружаем фото при открытии, освобождаем все ObjectURL и камеру при закрытии
  useEffect(() => {
    if (open) {
      setMode('compare');
      setConfirmDeleteId(null);
      void reloadPhotos();
    } else {
      stopCamera();
      revokeAllUrls();
      setPhotos([]);
    }
    return () => {
      stopCamera();
    };
  }, [open, reloadPhotos, stopCamera, revokeAllUrls]);

  // Запуск/перезапуск встроенной камеры в режиме camera
  useEffect(() => {
    if (!open || mode !== 'camera') {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError(null);
    setCameraReady(false);

    const startStream = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Камера недоступна в этом браузере — выбери фото из галереи.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 1600 },
          },
          audio: false,
        });
        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraReady(true);
        }
      } catch {
        if (!cancelled) {
          setCameraError('Нет доступа к камере — можно загрузить снимок из галереи.');
        }
      }
    };

    void startStream();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, mode, facingMode, stopCamera]);

  const posePhotos = useMemo(() => photos.filter((p) => p.pose === pose), [photos, pose]);
  const latestPosePhoto = posePhotos[posePhotos.length - 1] ?? null;

  // Синхронизируем дефолтную пару До / После для выбранного ракурса
  useEffect(() => {
    if (posePhotos.length >= 2) {
      setBeforeId((prev) =>
        prev && posePhotos.some((p) => p.id === prev) ? prev : posePhotos[0].id,
      );
      setAfterId((prev) =>
        prev && posePhotos.some((p) => p.id === prev) ? prev : posePhotos[posePhotos.length - 1].id,
      );
    } else {
      setBeforeId(null);
      setAfterId(null);
    }
  }, [posePhotos]);

  const beforePhoto = posePhotos.find((p) => p.id === beforeId) ?? posePhotos[0] ?? null;
  const afterPhoto =
    posePhotos.find((p) => p.id === afterId) ?? posePhotos[posePhotos.length - 1] ?? null;

  const captureFromVideo = useCallback(async () => {
    const video = videoRef.current;
    if (!video || savingPhoto) return;
    setSavingPhoto(true);
    try {
      const { blob, width, height } = await compressToProgressJpeg(video, {
        maxDim: 1280,
        quality: 0.82,
        mirrorX: facingMode === 'user',
      });
      await saveProgressPhoto({
        blob,
        dateKey: todayKey,
        pose,
        weightKg: currentWeightKg,
        width,
        height,
      });
      playTimerDoneFeedback(state.soundEnabled, state.vibrationEnabled);
      stopCamera();
      await reloadPhotos();
      setMode('compare');
    } catch {
      setCameraError('Не удалось сохранить снимок — попробуй ещё раз.');
    } finally {
      setSavingPhoto(false);
    }
  }, [
    savingPhoto,
    facingMode,
    todayKey,
    pose,
    currentWeightKg,
    state.soundEnabled,
    state.vibrationEnabled,
    stopCamera,
    reloadPhotos,
  ]);

  const handleShutterClick = () => {
    if (!cameraReady || savingPhoto) return;
    if (countdown !== null) {
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      setCountdown(null);
      return;
    }
    if (timerSec === 0) {
      void captureFromVideo();
      return;
    }

    let left = timerSec;
    setCountdown(left);
    playSoftTick(state.soundEnabled, state.vibrationEnabled);

    countdownTimerRef.current = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdown(null);
        void captureFromVideo();
      } else {
        setCountdown(left);
        if (left <= 3) {
          playSoftTick(state.soundEnabled, state.vibrationEnabled);
        }
      }
    }, 1000);
  };

  const handleGalleryUpload = async (file: File | undefined) => {
    if (!file) return;
    setSavingPhoto(true);
    setError(null);
    try {
      const { blob, width, height } = await compressToProgressJpeg(file, {
        maxDim: 1280,
        quality: 0.82,
      });
      await saveProgressPhoto({
        blob,
        dateKey: todayKey,
        pose,
        weightKg: currentWeightKg,
        width,
        height,
      });
      stopCamera();
      await reloadPhotos();
      setMode('compare');
    } catch {
      setError('Не удалось обработать изображение из галереи.');
    } finally {
      setSavingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    await deleteProgressPhoto(id);
    await reloadPhotos();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Приватное «До / После»"
      subtitle="100% локально на телефоне · вне сети и вне localStorage"
    >
      <div className="space-y-4">
        {/* Выбор ракурса (Спереди / Сбоку / Со спины) */}
        <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Ракурс фото">
          {POSES.map((item) => {
            const count = photos.filter((p) => p.pose === item.id).length;
            const active = pose === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPose(item.id)}
                className={`min-h-9 rounded-2xl px-2 text-xs font-extrabold transition-transform duration-100 active:scale-[0.96] ${
                  active
                    ? 'bg-accent text-accent-on'
                    : 'bg-surface-raised text-ink-muted hover:text-ink'
                }`}
              >
                {item.label}
                {count > 0 && (
                  <span className="ml-1 font-mono text-[10.5px] opacity-80 tabular-nums">
                    ({count})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handleGalleryUpload(e.target.files?.[0])}
        />

        {error && <p className="text-xs font-bold text-terracotta">{error}</p>}

        {mode === 'camera' ? (
          <div className="space-y-3">
            {/* Видоискатель с Ghost-силуэтом и крупным отсчётом автоспуска */}
            <div className="relative aspect-[3/4] w-full overflow-hidden rounded-3xl bg-canvas">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`h-full w-full object-cover ${
                  facingMode === 'user' ? '-scale-x-100' : ''
                }`}
              />

              {/* Ghost Overlay прошлого снимка этого ракурса */}
              {latestPosePhoto && ghostOpacity > 0 && (
                <img
                  src={latestPosePhoto.objectUrl}
                  alt=""
                  aria-hidden="true"
                  style={{ opacity: ghostOpacity }}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />
              )}

              {!cameraReady && !cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-canvas/80 text-xs font-bold text-ink-muted">
                  <RefreshCw className="h-5 w-5 animate-spin text-accent-bright" />
                  Запускаю камеру...
                </div>
              )}

              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-canvas/90 px-5 text-center">
                  <p className="text-xs font-semibold text-ink-muted">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-accent px-4 text-xs font-extrabold text-accent-on"
                  >
                    <ImagePlus className="h-4 w-4" />
                    Выбрать из галереи
                  </button>
                </div>
              )}

              {countdown !== null && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-canvas/35">
                  <span className="font-mono text-7xl font-extrabold text-white tabular-nums">
                    {countdown}
                  </span>
                </div>
              )}

              {/* Верхние переключатели: Ghost-силуэт и смена камеры */}
              <div className="absolute top-2.5 right-2.5 left-2.5 flex items-center justify-between gap-2">
                {latestPosePhoto ? (
                  <div className="inline-flex items-center gap-1 rounded-full bg-canvas/85 p-1">
                    <Eye className="ml-1.5 h-3.5 w-3.5 text-accent-bright" />
                    {GHOST_OPACITIES.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setGhostOpacity(opt.value)}
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-extrabold ${
                          ghostOpacity === opt.value
                            ? 'bg-accent text-accent-on'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  onClick={() => setFacingMode((f) => (f === 'user' ? 'environment' : 'user'))}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-canvas/85 text-ink"
                  aria-label="Переключить камеру"
                >
                  <SwitchCamera className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Выбор автоспуска 0 / 3 / 5 / 10 сек */}
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-surface-raised/70 px-3 py-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-muted">
                <Timer className="h-3.5 w-3.5 text-accent-bright" />
                Автоспуск
              </span>
              <div className="flex items-center gap-1">
                {TIMER_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setTimerSec(sec)}
                    className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-extrabold tabular-nums ${
                      timerSec === sec
                        ? 'bg-accent text-accent-on'
                        : 'bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    {sec === 0 ? 'Выкл' : `${sec}с`}
                  </button>
                ))}
              </div>
            </div>

            {/* Нижняя панель спуска */}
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
                disabled={!cameraReady || savingPhoto}
                onClick={handleShutterClick}
                aria-label={countdown !== null ? 'Отменить автоспуск' : 'Сделать снимок'}
                className="flex h-15 w-15 items-center justify-center rounded-full border-4 border-accent bg-accent/25 transition-transform duration-100 active:scale-90 disabled:opacity-40"
              >
                <span
                  className={`block rounded-full ${
                    countdown !== null ? 'h-5 w-5 rounded-md bg-terracotta' : 'h-11 w-11 bg-accent'
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => setMode('compare')}
                className="btn-subtle flex min-h-11 items-center justify-center rounded-2xl bg-surface-raised px-3 text-xs font-bold text-ink-muted hover:text-ink"
              >
                Назад
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Слайдер сравнения «До / После» (если 2+ снимков этого ракурса) */}
            {posePhotos.length >= 2 && beforePhoto && afterPhoto ? (
              <div className="space-y-2.5">
                <BeforeAfterSlider beforePhoto={beforePhoto} afterPhoto={afterPhoto} />

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="text-[11px] font-bold text-ink-muted">
                    Слева (До)
                    <select
                      value={beforePhoto.id}
                      onChange={(e) => setBeforeId(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-xl bg-surface-raised px-2.5 font-mono text-xs font-bold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                    >
                      {posePhotos.map((p) => (
                        <option key={`b-${p.id}`} value={p.id}>
                          {formatShortDate(p.dateKey)}
                          {p.weightKg ? ` (${p.weightKg.toFixed(1)} кг)` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] font-bold text-ink-muted">
                    Справа (После)
                    <select
                      value={afterPhoto.id}
                      onChange={(e) => setAfterId(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-xl bg-surface-raised px-2.5 font-mono text-xs font-bold text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                    >
                      {posePhotos.map((p) => (
                        <option key={`a-${p.id}`} value={p.id}>
                          {formatShortDate(p.dateKey)}
                          {p.weightKg ? ` (${p.weightKg.toFixed(1)} кг)` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            ) : posePhotos.length === 1 ? (
              <div className="relative aspect-[3/4] w-full overflow-hidden rounded-3xl bg-canvas">
                <img
                  src={posePhotos[0].objectUrl}
                  alt={formatShortDate(posePhotos[0].dateKey)}
                  className="h-full w-full object-cover"
                />
                <div className="absolute right-2.5 bottom-2.5 left-2.5 rounded-2xl bg-canvas/85 px-3 py-2 text-xs text-ink">
                  <p className="font-mono font-extrabold tabular-nums">
                    {formatShortDate(posePhotos[0].dateKey)}
                    {posePhotos[0].weightKg
                      ? ` · ${posePhotos[0].weightKg.toFixed(1).replace('.', ',')} кг`
                      : ''}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    Сделай ещё один снимок позже — включится слайдер «До / После» и Ghost-силуэт.
                  </p>
                </div>
              </div>
            ) : (
              !loading && (
                <div className="rounded-3xl bg-surface-raised/65 px-4 py-7 text-center">
                  <Camera className="mx-auto h-7 w-7 text-accent-bright" />
                  <p className="mt-2 text-sm font-extrabold text-ink">
                    Снимков «{POSES.find((p) => p.id === pose)?.label}» пока нет
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Сними первый кадр с автоспуском 5с — в следующий раз появится полупрозрачный
                    силуэт для точного совпадения позы.
                  </p>
                </div>
              )
            )}

            {/* Кнопки съёмки / загрузки */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('camera')}
                className="btn-primary flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-accent px-3 text-xs font-extrabold text-accent-on"
              >
                <Camera className="h-4 w-4" />
                {latestPosePhoto ? 'Камера + силуэт' : 'Снять на камеру'}
              </button>
              <button
                type="button"
                disabled={savingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="btn-subtle flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-surface-raised px-3 text-xs font-bold text-ink"
              >
                <ImagePlus className="h-4 w-4 text-accent-bright" />
                Из галереи
              </button>
            </div>

            {/* Лента снимков этого ракурса с удалением */}
            {posePhotos.length > 0 && (
              <div className="space-y-2 border-t border-line pt-3">
                <p className="text-xs font-extrabold text-ink-muted">
                  Снимки ({posePhotos.length})
                </p>
                <ul className="divide-y divide-line">
                  {[...posePhotos].reverse().map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2.5 py-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <img
                          src={p.objectUrl}
                          alt=""
                          className="h-11 w-9 shrink-0 rounded-xl object-cover"
                        />
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-extrabold text-ink tabular-nums">
                            {formatShortDate(p.dateKey)}
                          </p>
                          <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                            {p.weightKg ? `${p.weightKg.toFixed(1).replace('.', ',')} кг` : '—'}
                            {p.sizeBytes ? ` · ${Math.round(p.sizeBytes / 1024)} КБ` : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDelete(p.id)}
                        className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold ${
                          confirmDeleteId === p.id
                            ? 'bg-terracotta text-white'
                            : 'text-ink-subtle hover:text-terracotta'
                        }`}
                        aria-label="Удалить фото"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {confirmDeleteId === p.id && <span>Удалить?</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Явная пометка о 100% приватности */}
            <div className="flex items-center gap-2 rounded-2xl bg-surface-raised/50 px-3 py-2 text-[11px] text-ink-muted">
              <Lock className="h-3.5 w-3.5 shrink-0 text-sage" />
              <span>
                Фото хранятся строго локально в IndexedDB этого устройства и никуда не отправляются.
              </span>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
