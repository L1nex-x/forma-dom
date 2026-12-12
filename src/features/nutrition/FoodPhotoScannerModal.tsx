import {
  AlertCircle,
  Camera,
  Check,
  ImagePlus,
  KeyRound,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import type { VisionProvider } from '../../types/app';
import {
  analyzeFoodPhoto,
  type CompressedPhoto,
  compressImageForVision,
  type FoodPhotoAnalysisResult,
  GEMINI_MODEL_PRESETS,
  hasVisionCredentials,
  OPENAI_MODEL_PRESETS,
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

/**
 * ИИ-сканер еды по фото (Cal AI / MacroFactor Plate View):
 * — сжатие на устройстве через Canvas (~100–200 КБ);
 * — 2-шаговая настройка ключа прямо внутри шторки, если ключ ещё не задан;
 * — экран подтверждения с миниатюрой, компонентами, масштабом порции (×0.5..×1.5 / ±50 г) и 1-тап записью.
 */
export function FoodPhotoScannerModal({
  open,
  initialFile,
  onClose,
  onSaved,
}: FoodPhotoScannerModalProps) {
  const { visionSettings, updateVisionSettings, addFreeFoodEntries } = useApp();

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [photo, setPhoto] = useState<CompressedPhoto | null>(null);
  const [status, setStatus] = useState<'idle' | 'compressing' | 'analyzing' | 'ready' | 'error'>(
    'idle',
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<FoodPhotoAnalysisResult | null>(null);
  const [dishName, setDishName] = useState('');
  const [scale, setScale] = useState(1);
  const [gramsOverride, setGramsOverride] = useState<number | null>(null);

  // Быстрая 2-шаговая форма ввода ключа прямо в модалке
  const [setupProvider, setSetupProvider] = useState<VisionProvider>(visionSettings.provider);
  const [setupKey, setSetupKey] = useState(visionSettings.apiKey);

  const credentialsReady = hasVisionCredentials(visionSettings);

  const runAnalysis = async (targetFile: File, currentSettings = visionSettings) => {
    setErrorMsg(null);
    setResult(null);
    setScale(1);
    setGramsOverride(null);
    setStatus('compressing');
    try {
      const compressed = await compressImageForVision(targetFile);
      setPhoto(compressed);

      if (!hasVisionCredentials(currentSettings)) {
        setStatus('idle');
        return;
      }

      setStatus('analyzing');
      const analyzed = await analyzeFoodPhoto(compressed, currentSettings);
      setResult(analyzed);
      setDishName(analyzed.dishName);
      setStatus('ready');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось распознать блюдо.');
    }
  };

  useEffect(() => {
    if (!open) return;
    setSetupProvider(visionSettings.provider);
    setSetupKey(visionSettings.apiKey);
    if (initialFile) {
      void runAnalysis(initialFile, visionSettings);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFile]);

  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void runAnalysis(file, visionSettings);
  };

  const handleSaveInlineKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = setupKey.trim();
    if (!trimmed) return;
    const nextModel =
      setupProvider === 'gemini' ? GEMINI_MODEL_PRESETS[0] : OPENAI_MODEL_PRESETS[0];
    const nextSettings = {
      ...visionSettings,
      provider: setupProvider,
      apiKey: trimmed,
      model: nextModel,
    };
    updateVisionSettings(nextSettings);

    if (photo) {
      setErrorMsg(null);
      setStatus('analyzing');
      try {
        const analyzed = await analyzeFoodPhoto(photo, nextSettings);
        setResult(analyzed);
        setDishName(analyzed.dishName);
        setStatus('ready');
      } catch (err) {
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : 'Не удалось распознать блюдо.');
      }
    }
  };

  const handleRetryAnalyze = async () => {
    if (!photo) return;
    setErrorMsg(null);
    setStatus('analyzing');
    try {
      const analyzed = await analyzeFoodPhoto(photo, visionSettings);
      setResult(analyzed);
      setDishName(analyzed.dishName);
      setStatus('ready');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось распознать блюдо.');
    }
  };

  const effectiveRatio = result
    ? gramsOverride !== null
      ? gramsOverride / Math.max(1, result.grams)
      : scale
    : 1;

  const adjustedGrams = result
    ? Math.max(15, Math.round(gramsOverride !== null ? gramsOverride : result.grams * scale))
    : 0;
  const adjustedKcal = result ? Math.round(result.kcal * effectiveRatio) : 0;
  const adjustedProtein = result ? Math.round(result.protein * effectiveRatio) : 0;
  const adjustedFat = result ? Math.round(result.fat * effectiveRatio) : 0;
  const adjustedCarbs = result ? Math.round(result.carbs * effectiveRatio) : 0;

  const handleConfirmAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!result) return;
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
    setPhoto(null);
    setResult(null);
    setStatus('idle');
    onSaved?.();
    onClose();
  };

  const handleCloseClean = () => {
    if (status === 'analyzing' || status === 'compressing') return;
    setErrorMsg(null);
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={handleCloseClean}
      title="Фото-сканер блюда"
      subtitle={
        photo
          ? `Сжато до ${photo.sizeKb} КБ · ${photo.width}×${photo.height}`
          : 'Оценка КБЖУ по фото'
      }
    >
      {() => (
        <div className="space-y-4">
          {/* Скрытые системные пикеры: камера и галерея */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePickFile}
            className="hidden"
            aria-label="Снять фото на камеру"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handlePickFile}
            className="hidden"
            aria-label="Выбрать фото из галереи"
          />

          {/* 2-шаговая карточка настройки ключа, если ещё не подключён */}
          {!credentialsReady && (
            <form
              onSubmit={handleSaveInlineKey}
              className="animate-reveal space-y-3 rounded-[22px] bg-surface-raised/70 p-4"
            >
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-bright">
                  <KeyRound className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-ink">Подключи ИИ-ключ за 1 минуту</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Ключ хранится строго на этом телефоне и не попадает в бэкапы.
                  </p>
                </div>
              </div>

              <ol className="space-y-1.5 text-xs text-ink-muted">
                <li>
                  <strong className="text-ink">1.</strong> Получи бесплатный ключ в{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-accent-bright underline"
                  >
                    Google AI Studio
                  </a>{' '}
                  (или OpenRouter).
                </li>
                <li>
                  <strong className="text-ink">2.</strong> Вставь ключ ниже и нажми «Сохранить».
                </li>
              </ol>

              <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-surface p-1">
                <button
                  type="button"
                  onClick={() => setSetupProvider('gemini')}
                  className={`rounded-xl py-1.5 text-xs font-bold ${
                    setupProvider === 'gemini'
                      ? 'bg-accent text-accent-on'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Google Gemini
                </button>
                <button
                  type="button"
                  onClick={() => setSetupProvider('openai-compatible')}
                  className={`rounded-xl py-1.5 text-xs font-bold ${
                    setupProvider === 'openai-compatible'
                      ? 'bg-accent text-accent-on'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  OpenRouter / OpenAI
                </button>
              </div>

              <input
                type="password"
                value={setupKey}
                onChange={(e) => setSetupKey(e.target.value)}
                placeholder={setupProvider === 'gemini' ? 'AIzaSy...' : 'sk-or-v1-... или sk-...'}
                className="min-h-11 w-full rounded-xl bg-surface px-3.5 font-mono text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              />

              <button
                type="submit"
                disabled={!setupKey.trim()}
                className="btn-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-xs font-extrabold text-accent-on disabled:opacity-45"
              >
                <Check className="h-4 w-4" />
                {photo ? 'Сохранить и распознать фото' : 'Сохранить ключ'}
              </button>
            </form>
          )}

          {/* Миниатюра фото + видоискатель при анализе */}
          {photo && (
            <div className="relative overflow-hidden rounded-[22px] bg-surface-raised">
              <img
                src={photo.previewDataUrl}
                alt="Фото блюда"
                className="max-h-56 w-full object-cover"
              />
              {(status === 'analyzing' || status === 'compressing') && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55">
                  <div className="scan-beam absolute inset-x-4 top-0 h-0.5 bg-accent" />
                  <div className="inline-flex items-center gap-2 rounded-full bg-surface/95 px-4 py-2 text-xs font-extrabold text-ink">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-accent-bright" />
                    {status === 'compressing' ? 'Сжимаю фото...' : 'Распознаю состав и КБЖУ...'}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Кнопки выбора снимка (когда фото ещё нет или хочется переснять) */}
          {(!photo || status === 'idle' || status === 'error') && (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="btn-primary flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-xs font-extrabold text-accent-on"
              >
                <Camera className="h-4 w-4" />
                Сфоткать блюдо
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="btn-subtle flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-surface-raised px-4 text-xs font-extrabold text-ink"
              >
                <ImagePlus className="h-4 w-4 text-accent-bright" />
                Из галереи
              </button>
            </div>
          )}

          {/* Ошибка анализа */}
          {status === 'error' && errorMsg && (
            <div className="animate-reveal space-y-2.5 rounded-2xl bg-terracotta-soft p-3.5">
              <div className="flex items-start gap-2 text-xs text-terracotta">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="font-bold leading-snug">{errorMsg}</p>
              </div>
              {photo && credentialsReady && (
                <button
                  type="button"
                  onClick={() => void handleRetryAnalyze()}
                  className="btn-subtle flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-surface text-xs font-bold text-ink"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Повторить анализ
                </button>
              )}
            </div>
          )}

          {/* Экран подтверждения результата (MacroFactor Plate View) */}
          {status === 'ready' && result && (
            <div className="animate-reveal space-y-4">
              {/* Редактируемое название + уверенность */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                      CONFIDENCE_LABELS[result.confidence].cls
                    }`}
                  >
                    {CONFIDENCE_LABELS[result.confidence].text}
                  </span>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="text-[11px] font-bold text-ink-muted hover:text-ink"
                  >
                    Другое фото
                  </button>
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

              {/* Распознанные компоненты на тарелке */}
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

              {/* Корректировка порции: множители и ±50 г */}
              <div className="space-y-2.5 rounded-2xl bg-surface-raised/55 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">Размер порции</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setGramsOverride(Math.max(25, adjustedGrams - 50))}
                      className="btn-subtle flex h-8 items-center gap-0.5 rounded-full bg-surface px-2.5 font-mono text-[11px] font-bold text-ink"
                    >
                      <Minus className="h-3 w-3" />
                      50
                    </button>
                    <span className="min-w-[3.8rem] text-center font-mono text-xs font-extrabold text-ink tabular-nums">
                      {adjustedGrams} г
                    </span>
                    <button
                      type="button"
                      onClick={() => setGramsOverride(Math.min(2500, adjustedGrams + 50))}
                      className="btn-subtle flex h-8 items-center gap-0.5 rounded-full bg-surface px-2.5 font-mono text-[11px] font-bold text-ink"
                    >
                      <Plus className="h-3 w-3" />
                      50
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
                        onClick={() => {
                          setGramsOverride(null);
                          setScale(m);
                        }}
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
