import {
  Camera,
  Check,
  ChefHat,
  ChevronDown,
  FileText,
  Globe,
  Heart,
  ImagePlus,
  Layers,
  Minus,
  Plus,
  RefreshCw,
  Repeat2,
  Search,
  SlidersHorizontal,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { FoodDbItem } from '../../data/foodDatabase';
import { ModalDialog } from '../../design-system/ModalDialog';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import { WaterDropIcon } from '../../design-system/WaterDropIcon';
import type { FreeFoodEntry } from '../../types/app';
import {
  computeFoodMacros,
  type ParsedFoodDraft,
  parseFreeFoodInput,
  searchFoodDatabase,
} from '../../utils/foodParser';
import { analyzeFoodTextInitial, type FoodInitialAnalysisResult } from '../../utils/foodVision';
import {
  computeFoodItemsHydration,
  distributeHydrationOverride,
  getDrinkCategoryShortLabel,
} from '../../utils/hydration';
import {
  buildProductPresets,
  computeOnlineProductHydration,
  computeOnlineProductMacros,
  type OnlineFoodProduct,
  saveProductsToCache,
  searchOnlineFoodCache,
  searchOnlineFoodProducts,
} from '../../utils/onlineFoodSearch';
import { DrinkHydrationPill } from './DrinkHydrationPill';
import { FoodClarificationSheet } from './FoodClarificationSheet';

interface EditableDraft {
  key: string;
  item: FoodDbItem | null;
  name: string;
  grams: number;
  gramsText: string;
  isLiquid: boolean;
  unitLabel?: string;
  unitCount?: number;
  unitGrams?: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  suggestions: FoodDbItem[];
}

interface FreeFoodSectionProps {
  autoFocus?: boolean;
  focusKey?: number;
  onOpenPhotoScanner: (file?: File) => void;
  onOpenRepeat?: () => void;
  onSaveTodayAsCombo?: (entries: FreeFoodEntry[]) => void;
}

function toEditableDraft(d: ParsedFoodDraft, idx: number): EditableDraft {
  return {
    key: `${idx}-${d.rawFragment}`,
    item: d.item,
    name: d.name,
    grams: d.grams,
    gramsText: String(d.grams),
    isLiquid: d.isLiquid,
    unitLabel: d.unitLabel,
    unitCount: d.unitCount,
    unitGrams: d.unitGrams,
    kcal: d.kcal,
    protein: d.protein,
    fat: d.fat,
    carbs: d.carbs,
    suggestions: d.suggestions,
  };
}

/** Извлекает очищенный поисковый запрос и опционально указанное пользователем количество (г/мл) */
function extractQueryAndAmount(raw: string): { cleanQuery: string; typedAmount?: number } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(.*?)\s+(\d{2,4})\s*(?:г|гр|мл|ml|g)?\s*$/i);
  if (match && match[1].trim().length >= 2) {
    const num = Number.parseInt(match[2], 10);
    if (Number.isFinite(num) && num >= 10 && num <= 3000) {
      return { cleanQuery: match[1].trim(), typedAmount: num };
    }
  }
  return { cleanQuery: trimmed };
}

/** Компактная строка записанного за день блюда с прямым ручным вводом граммов (inputMode="numeric") */
const LoggedFoodRow = memo(function LoggedFoodRow({
  entry,
  isFav,
  onUpdateGrams,
  onToggleFavorite,
  onRemove,
}: {
  entry: FreeFoodEntry;
  isFav: boolean;
  onUpdateGrams: (id: string, grams: number) => void;
  onToggleFavorite: () => void;
  onRemove: () => void;
}) {
  const [gramsText, setGramsText] = useState(String(entry.grams));

  useEffect(() => {
    setGramsText(String(entry.grams));
  }, [entry.grams]);

  const handleGramsInput = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 4);
    setGramsText(digits);
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed >= 5) {
      onUpdateGrams(entry.id, Math.min(3000, parsed));
    }
  };

  return (
    <li className="py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-[14px] font-bold text-ink">{entry.name}</p>
            {entry.source === 'photo' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-bright">
                <Camera className="h-2.5 w-2.5" />
                Фото
              </span>
            )}
            {entry.source === 'recipe' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sage-soft px-2 py-0.5 text-[10px] font-bold text-sage">
                <ChefHat className="h-2.5 w-2.5" />
                Рецепт
              </span>
            )}
            {entry.source === 'online' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-water-soft px-2 py-0.5 text-[10px] font-bold text-water-bright">
                <Globe className="h-2.5 w-2.5" />
                Интернет
              </span>
            )}
            {entry.source === 'combo' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-bright">
                <Layers className="h-2.5 w-2.5" />
                Комбо
              </span>
            )}
            {entry.source === 'topup' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sage-soft px-2 py-0.5 text-[10px] font-bold text-sage">
                <Plus className="h-2.5 w-2.5" />
                Добор
              </span>
            )}
            {entry.source === 'label' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-water-soft px-2 py-0.5 text-[10px] font-bold text-water-bright">
                <FileText className="h-2.5 w-2.5" />
                Этикетка
              </span>
            )}
            {entry.hydrationMl && entry.hydrationMl > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-water-soft px-2 py-0.5 metric-inline text-[10px] font-bold text-water-bright">
                <WaterDropIcon className="h-2.5 w-2.5 text-water" />+{entry.hydrationMl} мл
              </span>
            )}
          </div>
          <p className="mt-0.5 metric-inline text-[11px] text-ink-muted">
            {entry.kcal} ккал · Б {entry.protein} · Ж {entry.fat} · У {entry.carbs}
          </p>
          {entry.ingredientsBreakdown &&
          (entry.ingredientsBreakdown.length > 1 ||
            Boolean(entry.clarificationNote) ||
            (entry.ingredientsBreakdown.length === 1 &&
              entry.ingredientsBreakdown[0].name.trim().toLowerCase() !==
                entry.name.trim().toLowerCase())) ? (
            <details className="disclosure mt-1.5">
              <summary className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-subtle hover:text-ink">
                Состав ({entry.ingredientsBreakdown.length})
                <ChevronDown className="disclosure-chevron h-3 w-3" />
              </summary>
              <div className="mt-1.5 space-y-1 border-l border-line pl-2.5">
                {entry.ingredientsBreakdown.map((ing) => (
                  <p key={ing.id} className="metric-inline text-[11px] text-ink-muted">
                    {ing.name} · {ing.grams} {ing.isLiquid ? 'мл' : 'г'} · {ing.kcal} ккал
                  </p>
                ))}
                {entry.clarificationNote && (
                  <p className="pt-0.5 text-[10.5px] text-ink-subtle">
                    Заметка: {entry.clarificationNote}
                  </p>
                )}
              </div>
            </details>
          ) : (
            entry.components &&
            entry.components.length > 1 && (
              <p className="mt-1 text-[11px] text-ink-subtle">{entry.components.join(' · ')}</p>
            )
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={onToggleFavorite}
            className={`flex h-8 w-8 items-center justify-center rounded-full ${
              isFav ? 'text-creatine-bright' : 'text-ink-subtle hover:text-ink'
            }`}
            aria-label={
              isFav ? `Убрать ${entry.name} из избранного` : `Сохранить ${entry.name} в избранное`
            }
          >
            <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="flex h-8 w-8 items-center justify-center rounded-full text-ink-subtle hover:text-terracotta"
            aria-label={`Удалить ${entry.name}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Быстрый -25 / точное ручное поле граммов / +25 */}
      <div className="mt-2 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onUpdateGrams(entry.id, Math.max(5, entry.grams - 25))}
          className="btn-subtle flex h-8 w-8 items-center justify-center rounded-full bg-surface text-ink"
          aria-label="Уменьшить на 25"
        >
          <Minus className="h-3 w-3" />
        </button>
        <label className="inline-flex h-8 items-center gap-1 rounded-full bg-surface px-2.5 metric-inline text-xs text-ink-subtle">
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={gramsText}
            onChange={(e) => handleGramsInput(e.target.value)}
            onBlur={() => setGramsText(String(entry.grams))}
            aria-label={`Количество ${entry.name} в ${entry.isLiquid ? 'миллилитрах' : 'граммах'}`}
            className="w-12 bg-transparent text-center metric-inline text-xs font-semibold text-ink focus:outline-none"
          />
          <span>{entry.isLiquid ? 'мл' : 'г'}</span>
        </label>
        <button
          type="button"
          onClick={() => onUpdateGrams(entry.id, Math.min(3000, entry.grams + 25))}
          className="btn-subtle flex h-8 w-8 items-center justify-center rounded-full bg-surface text-ink"
          aria-label="Увеличить на 25"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>
    </li>
  );
});

export function FreeFoodSection({
  autoFocus = false,
  focusKey = 0,
  onOpenPhotoScanner,
  onOpenRepeat,
  onSaveTodayAsCombo,
}: FreeFoodSectionProps) {
  const {
    state,
    todayLog,
    addWater,
    addFreeFoodEntries,
    updateFreeFoodEntryGrams,
    removeFreeFoodEntry,
    clearTodayFreeFood,
    toggleFavoriteFood,
  } = useApp();

  const inputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const isFirstInputEffectRef = useRef(true);
  const [entriesReady, setEntriesReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setEntriesReady(true), 45);
    return () => window.clearTimeout(timer);
  }, []);

  const [rawInput, setRawInput] = useState('');
  const [drafts, setDrafts] = useState<EditableDraft[]>([]);
  const [draftHydrationEnabled, setDraftHydrationEnabled] = useState(true);
  const [draftHydrationOverrideMl, setDraftHydrationOverrideMl] = useState<number | null>(null);
  const [aiParsingIdx, setAiParsingIdx] = useState<number | null>(null);
  const [aiParseError, setAiParseError] = useState<string | null>(null);

  // Двухшаговое уточнение и разбор текстового блюда (v6.0)
  const [clarifyOpen, setClarifyOpen] = useState(false);
  const [clarifyLoading, setClarifyLoading] = useState(false);
  const [clarifyError, setClarifyError] = useState<string | null>(null);
  const [clarifyInitial, setClarifyInitial] = useState<FoodInitialAnalysisResult | null>(null);

  // Состояние гибридного онлайн-поисковика брендовых продуктов
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineResults, setOnlineResults] = useState<OnlineFoodProduct[]>([]);
  const [onlineSearchedQuery, setOnlineSearchedQuery] = useState('');
  const [onlineOffline, setOnlineOffline] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<OnlineFoodProduct | null>(null);
  const [selectedAmount, setSelectedAmount] = useState<number>(250);
  const [selectedAmountText, setSelectedAmountText] = useState<string>('250');
  const [onlineHydrationEnabled, setOnlineHydrationEnabled] = useState(true);
  const [onlineHydrationOverrideMl, setOnlineHydrationOverrideMl] = useState<number | null>(null);

  useEffect(() => {
    if (autoFocus && focusKey > 0) {
      inputRef.current?.focus();
    }
  }, [autoFocus, focusKey]);

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (isFirstInputEffectRef.current) {
      isFirstInputEffectRef.current = false;
      if (!rawInput.trim()) return;
    }
    const parsed = parseFreeFoodInput(rawInput);
    setDrafts(parsed.map(toEditableDraft));
    setDraftHydrationEnabled(true);
    setDraftHydrationOverrideMl(null);
    setAiParseError(null);
    // При новом тексте сбрасываем устаревший выбор/выдачу
    searchAbortRef.current?.abort();
    setOnlineLoading(false);
    if (!rawInput.trim()) {
      setOnlineResults([]);
      setOnlineSearchedQuery('');
      setOnlineOffline(false);
      setSelectedProduct(null);
    }
  }, [rawInput]);

  const activeFragment = useMemo(() => {
    const trimmed = rawInput.trim();
    if (!trimmed) return '';
    const parts = trimmed.split(/(?:(?<!\d),|,(?!\d)|[;+\n]|\s+и\s+)/i);
    return (parts[parts.length - 1] ?? '').trim();
  }, [rawInput]);

  const cachedProducts = useMemo(() => {
    if (activeFragment.length < 2) return [];
    const { cleanQuery } = extractQueryAndAmount(activeFragment);
    return searchOnlineFoodCache(cleanQuery, 4);
  }, [activeFragment]);

  const autocompleteItems = useMemo(() => {
    if (activeFragment.length < 2) return [];
    return searchFoodDatabase(activeFragment, 5);
  }, [activeFragment]);

  const favFoodNames = useMemo(
    () => new Set(state.favoriteFoods.map((f) => f.name.trim().toLowerCase())),
    [state.favoriteFoods],
  );

  const todayEntries = todayLog.freeFoodEntries;

  const todayFreeTotals = useMemo(() => {
    return todayEntries.reduce(
      (acc, e) => ({
        kcal: acc.kcal + e.kcal,
        protein: acc.protein + e.protein,
        fat: acc.fat + e.fat,
        carbs: acc.carbs + e.carbs,
      }),
      { kcal: 0, protein: 0, fat: 0, carbs: 0 },
    );
  }, [todayEntries]);

  const draftTotals = useMemo(() => {
    return drafts.reduce(
      (acc, d) => ({
        kcal: acc.kcal + d.kcal,
        protein: acc.protein + d.protein,
        fat: acc.fat + d.fat,
        carbs: acc.carbs + d.carbs,
      }),
      { kcal: 0, protein: 0, fat: 0, carbs: 0 },
    );
  }, [drafts]);

  const draftsHydration = useMemo(
    () =>
      computeFoodItemsHydration(
        drafts.map((d) => ({
          name: d.name,
          grams: d.grams,
          isLiquid: d.isLiquid,
          kcal: d.kcal,
        })),
      ),
    [drafts],
  );
  const hasDraftDrinkHydration =
    draftsHydration.drinkCategory !== 'none' && draftsHydration.hydrationMl > 0;
  const displayedDraftHydrationMl = draftHydrationOverrideMl ?? draftsHydration.hydrationMl;
  const effectiveDraftHydrationMl =
    hasDraftDrinkHydration && draftHydrationEnabled ? displayedDraftHydrationMl : 0;

  // Запрос выглядит как конкретный бренд/вкус/сеть, если ≥ 2 слов или не найден в офлайн-базе
  const isLikelyBrandedQuery = useMemo(() => {
    const { cleanQuery } = extractQueryAndAmount(rawInput);
    if (cleanQuery.length < 3) return false;
    const words = cleanQuery.split(/\s+/).filter((w) => w.length >= 2);
    const hasUnmatched = drafts.some((d) => !d.item);
    return words.length >= 2 || hasUnmatched;
  }, [rawInput, drafts]);

  const openBrandedProduct = useCallback(
    (product: OnlineFoodProduct) => {
      const { typedAmount } = extractQueryAndAmount(rawInput);
      const initial = typedAmount ?? product.servingAmount ?? (product.unit === 'ml' ? 250 : 100);
      setSelectedProduct(product);
      setSelectedAmount(initial);
      setSelectedAmountText(String(initial));
      setOnlineHydrationEnabled(true);
      setOnlineHydrationOverrideMl(null);
    },
    [rawInput],
  );

  const handleOnlineSearch = useCallback(
    async (forceGemini = false) => {
      const { cleanQuery } = extractQueryAndAmount(rawInput);
      if (cleanQuery.length < 2) return;

      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setSelectedProduct(null);
      setOnlineLoading(true);
      setOnlineOffline(false);
      setOnlineSearchedQuery(cleanQuery);

      try {
        const res = await searchOnlineFoodProducts(cleanQuery, {
          forceGemini,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setOnlineOffline(res.offline);
        setOnlineResults(res.items);
      } catch {
        if (!controller.signal.aborted) {
          setOnlineResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setOnlineLoading(false);
        }
      }
    },
    [rawInput],
  );

  const selectedProductPresets = useMemo(
    () => (selectedProduct ? buildProductPresets(selectedProduct) : []),
    [selectedProduct],
  );

  const selectedProductMacros = useMemo(
    () => (selectedProduct ? computeOnlineProductMacros(selectedProduct, selectedAmount) : null),
    [selectedProduct, selectedAmount],
  );

  const selectedProductHydration = useMemo(
    () =>
      selectedProduct && selectedProductMacros
        ? computeOnlineProductHydration(selectedProduct, selectedAmount, selectedProductMacros.kcal)
        : null,
    [selectedProduct, selectedAmount, selectedProductMacros],
  );

  const hasOnlineDrinkHydration = Boolean(
    selectedProductHydration &&
      selectedProductHydration.drinkCategory !== 'none' &&
      selectedProductHydration.hydrationMl > 0,
  );

  const displayedOnlineHydrationMl =
    onlineHydrationOverrideMl ?? selectedProductHydration?.hydrationMl ?? 0;
  const effectiveOnlineHydrationMl =
    hasOnlineDrinkHydration && onlineHydrationEnabled ? displayedOnlineHydrationMl : 0;

  const setSelectedAmountSafe = (val: number, textOverride?: string) => {
    const clamped = Math.max(5, Math.min(3000, Math.round(val)));
    setSelectedAmount(clamped);
    setSelectedAmountText(textOverride ?? String(clamped));
    setOnlineHydrationOverrideMl(null);
  };

  const handleSelectedAmountTyping = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 4);
    setSelectedAmountText(digits);
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed >= 5) {
      setSelectedAmount(Math.min(3000, parsed));
      setOnlineHydrationOverrideMl(null);
    }
  };

  const handleSaveSelectedProduct = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!selectedProduct || !selectedProductMacros) return;
    saveProductsToCache([selectedProduct]);

    if (
      selectedProductHydration?.isPureWater &&
      effectiveOnlineHydrationMl > 0 &&
      selectedProductMacros.kcal <= 5
    ) {
      addWater(effectiveOnlineHydrationMl);
      emitParticlesFromEvent(e, 'water');
    } else {
      const isDrink =
        selectedProduct.unit === 'ml' ||
        (selectedProductHydration != null && selectedProductHydration.drinkCategory !== 'none');
      const suffix = isDrink ? 'мл' : 'г';
      addFreeFoodEntries([
        {
          foodId: selectedProduct.id,
          name: selectedProduct.name,
          brand: selectedProduct.brand,
          grams: selectedProductMacros.amount,
          isLiquid: isDrink,
          unitSummary: `${selectedProductMacros.amount} ${suffix}`,
          kcal: selectedProductMacros.kcal,
          protein: selectedProductMacros.protein,
          fat: selectedProductMacros.fat,
          carbs: selectedProductMacros.carbs,
          hydrationMl: effectiveOnlineHydrationMl > 0 ? effectiveOnlineHydrationMl : undefined,
          source: 'online',
        },
      ]);
      emitParticlesFromEvent(e, 'meal');
      if (effectiveOnlineHydrationMl > 0) {
        emitParticlesFromEvent(e, 'water');
      }
    }

    setSelectedProduct(null);
    setOnlineResults([]);
    setOnlineSearchedQuery('');
    setRawInput('');
    setDrafts([]);
  };

  const handlePhotoPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      onOpenPhotoScanner(file);
    }
  };

  const applyAutocomplete = (food: FoodDbItem) => {
    const suffix = food.isLiquid ? 'мл' : 'г';
    const piece = food.units?.[0];
    const replacement = piece
      ? `${food.name.toLowerCase()} 1 ${piece.label}`
      : `${food.name.toLowerCase()} ${food.defaultGrams} ${suffix}`;

    const match = rawInput.match(/^(.*(?:(?<!\d),|,(?!\d)|[;+\n]|\s+и\s+))([^;+\n]*)$/i);
    if (match) {
      setRawInput(`${match[1]}${replacement}`);
    } else {
      setRawInput(replacement);
    }
  };

  const setDraftExactGrams = (idx: number, nextGramsRaw: number, nextText?: string) => {
    const nextGrams = Math.max(5, Math.min(3000, Math.round(nextGramsRaw)));
    setDraftHydrationOverrideMl(null);
    setDrafts((prev) =>
      prev.map((d, i) => {
        if (i !== idx) return d;
        if (d.item) {
          const m = computeFoodMacros(d.item, nextGrams);
          return {
            ...d,
            grams: m.grams,
            gramsText: nextText ?? String(m.grams),
            unitCount: undefined,
            unitLabel: undefined,
            kcal: m.kcal,
            protein: m.protein,
            fat: m.fat,
            carbs: m.carbs,
          };
        }
        const ratio = nextGrams / Math.max(1, d.grams);
        return {
          ...d,
          grams: nextGrams,
          gramsText: nextText ?? String(nextGrams),
          unitCount: undefined,
          unitLabel: undefined,
          kcal: Math.round(d.kcal * ratio),
          protein: Math.round(d.protein * ratio),
          fat: Math.round(d.fat * ratio),
          carbs: Math.round(d.carbs * ratio),
        };
      }),
    );
  };

  const handleDraftGramsTyping = (idx: number, raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 4);
    const parsed = Number.parseInt(digits, 10);
    if (!digits || !Number.isFinite(parsed) || parsed <= 0) {
      setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, gramsText: digits } : d)));
      return;
    }
    setDraftExactGrams(idx, parsed, digits);
  };

  const adjustDraftUnits = (idx: number, deltaUnits: number) => {
    setDraftHydrationOverrideMl(null);
    setDrafts((prev) =>
      prev.map((d, i) => {
        if (i !== idx || !d.unitGrams || !d.unitCount) return d;
        const nextCount = Math.max(
          0.5,
          Math.min(20, Math.round((d.unitCount + deltaUnits) * 2) / 2),
        );
        const nextGrams = Math.max(10, Math.round(nextCount * d.unitGrams));
        if (d.item) {
          const m = computeFoodMacros(d.item, nextGrams);
          return {
            ...d,
            unitCount: nextCount,
            grams: m.grams,
            gramsText: String(m.grams),
            kcal: m.kcal,
            protein: m.protein,
            fat: m.fat,
            carbs: m.carbs,
          };
        }
        return { ...d, unitCount: nextCount, grams: nextGrams, gramsText: String(nextGrams) };
      }),
    );
  };

  const replaceDraftWithItem = (idx: number, food: FoodDbItem) => {
    setDraftHydrationOverrideMl(null);
    setDrafts((prev) =>
      prev.map((d, i) => {
        if (i !== idx) return d;
        const grams = d.grams > 0 ? d.grams : food.defaultGrams;
        const m = computeFoodMacros(food, grams);
        return {
          ...d,
          item: food,
          name: food.name,
          isLiquid: Boolean(food.isLiquid),
          grams: m.grams,
          gramsText: String(m.grams),
          kcal: m.kcal,
          protein: m.protein,
          fat: m.fat,
          carbs: m.carbs,
        };
      }),
    );
  };

  const handleAnalyzeUnknownDraft = async (idx: number) => {
    const draft = drafts[idx];
    if (!draft) return;
    setAiParsingIdx(idx);
    setAiParseError(null);
    try {
      const prompt = `${draft.name} ${draft.grams} ${draft.isLiquid ? 'мл' : 'г'}`;
      const res = await analyzeFoodTextInitial(prompt);
      if (!res.isEdible) {
        setAiParseError(res.rejectionReason ?? 'Это не похоже на съедобное блюдо или напиток.');
        return;
      }
      const isDrink =
        draft.isLiquid ||
        Boolean(res.hydrationMl && res.hydrationMl > 0) ||
        Boolean(res.drinkVolumeMl && res.drinkVolumeMl > 0) ||
        (res.ingredientsBreakdown.length === 1 && Boolean(res.ingredientsBreakdown[0]?.isLiquid));
      setDrafts((prev) =>
        prev.map((d, i) =>
          i === idx
            ? {
                ...d,
                name: res.dishName,
                grams: res.grams,
                gramsText: String(res.grams),
                isLiquid: isDrink,
                unitSummary: `${res.grams} ${isDrink ? 'мл' : 'г'}`,
                kcal: res.kcal,
                protein: res.protein,
                fat: res.fat,
                carbs: res.carbs,
              }
            : d,
        ),
      );
    } catch (err) {
      setAiParseError(err instanceof Error ? err.message : 'Не удалось оценить блюдо.');
    } finally {
      setAiParsingIdx(null);
    }
  };

  const updateManualMacro = (
    idx: number,
    field: 'kcal' | 'protein' | 'fat' | 'carbs',
    rawVal: string,
  ) => {
    const val = Math.max(0, Math.min(4000, Number.parseInt(rawVal, 10) || 0));
    setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, [field]: val } : d)));
  };

  const handleSaveDrafts = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (drafts.length === 0) return;

    if (draftsHydration.isPureWater && effectiveDraftHydrationMl > 0 && draftTotals.kcal <= 5) {
      addWater(effectiveDraftHydrationMl);
      emitParticlesFromEvent(e, 'water');
      setRawInput('');
      setDrafts([]);
      return;
    }

    const perEntryHydration = distributeHydrationOverride(
      draftsHydration.perItemHydrationMl,
      draftHydrationOverrideMl,
      draftHydrationEnabled,
    );

    const entries: Omit<FreeFoodEntry, 'id'>[] = drafts.map((d, idx) => {
      const hydrationMl = perEntryHydration[idx];
      const isDrink = d.isLiquid || Boolean(hydrationMl);
      return {
        foodId: d.item?.id,
        name: d.name,
        grams: d.grams,
        isLiquid: isDrink,
        unitSummary:
          d.unitLabel && d.unitCount
            ? `${d.unitCount} ${d.unitLabel}`
            : `${d.grams} ${isDrink ? 'мл' : 'г'}`,
        kcal: d.kcal,
        protein: d.protein,
        fat: d.fat,
        carbs: d.carbs,
        hydrationMl,
        source: 'text',
      };
    });
    addFreeFoodEntries(entries);
    setRawInput('');
    setDrafts([]);
    emitParticlesFromEvent(e, 'meal');
    if (effectiveDraftHydrationMl > 0) {
      emitParticlesFromEvent(e, 'water');
    }
  };

  return (
    <div className="animate-reveal space-y-5">
      {/* Скрытый выбор фото из галереи */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoPicked}
        className="hidden"
      />

      {/* Единая компактная строка поиска (офлайн + кэш + интернет-бренды) + камера и галерея */}
      <section className="space-y-3">
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              ref={inputRef}
              type="text"
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === 'Enter' && rawInput.trim().length >= 2) {
                  e.preventDefault();
                  void handleOnlineSearch();
                }
              }}
              placeholder="Продукт или бренд…"
              className="min-h-12 w-full rounded-2xl bg-surface py-2.5 pr-9 pl-10 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              aria-label="Поиск продуктов и запись еды"
            />
            {rawInput && (
              <button
                type="button"
                onClick={() => setRawInput('')}
                className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-surface-raised text-ink-muted hover:text-ink"
                aria-label="Очистить ввод"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenPhotoScanner()}
            className="btn-subtle flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-accent-bright"
            aria-label="Открыть встроенную камеру"
            title="Встроенная камера"
          >
            <Camera className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="btn-subtle flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-ink-muted hover:text-ink"
            aria-label="Выбрать фото из галереи"
            title="Галерея"
          >
            <ImagePlus className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Мгновенные подсказки из кэша брендов + локальной базы */}
        {(cachedProducts.length > 0 || autocompleteItems.length > 0) &&
          !selectedProduct &&
          drafts.length <= 1 && (
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {cachedProducts.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => openBrandedProduct(prod)}
                  className="btn-subtle inline-flex shrink-0 items-center gap-1 rounded-full bg-water-soft px-3 py-1.5 text-[11px] font-bold text-water-bright"
                >
                  <Globe className="h-3 w-3 shrink-0" />
                  <span className="max-w-[175px] truncate">{prod.name}</span>
                  <span className="metric-inline text-[10.5px] opacity-80">{prod.kcalPer100}</span>
                </button>
              ))}
              {autocompleteItems.map((food) => (
                <button
                  key={food.id}
                  type="button"
                  onClick={() => applyAutocomplete(food)}
                  className="btn-subtle shrink-0 rounded-full bg-surface-raised px-3 py-1.5 text-[11px] font-semibold text-ink hover:text-accent-bright"
                >
                  {food.name}
                  <span className="ml-1 metric-inline text-ink-subtle">{food.kcal}</span>
                </button>
              ))}
            </div>
          )}

        {/* Кнопки точного интернет-поиска бренда и двухшагового ИИ-разбора блюда */}
        {rawInput.trim().length >= 3 && !selectedProduct && (
          <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
            <button
              type="button"
              disabled={onlineLoading}
              onClick={() => void handleOnlineSearch()}
              className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold disabled:opacity-60 ${
                isLikelyBrandedQuery ? 'btn-primary' : 'btn-secondary text-ink'
              }`}
            >
              {onlineLoading ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Globe className="h-3.5 w-3.5" />
              )}
              {onlineLoading ? 'Ищу…' : 'Найти упаковку'}
            </button>
            <button
              type="button"
              onClick={() => {
                const query = rawInput.trim();
                if (!query) return;
                setClarifyOpen(true);
                setClarifyLoading(true);
                setClarifyError(null);
                setClarifyInitial(null);
                void analyzeFoodTextInitial(query)
                  .then((res) => {
                    if (!res.isEdible) {
                      setClarifyError(res.rejectionReason ?? 'Не похоже на съедобное блюдо.');
                    } else {
                      setClarifyInitial(res);
                    }
                  })
                  .catch((err) => {
                    setClarifyError(
                      err instanceof Error ? err.message : 'Не удалось разобрать блюдо.',
                    );
                  })
                  .finally(() => {
                    setClarifyLoading(false);
                  });
              }}
              className="btn-secondary inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-ink"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-accent-bright" />
              Уточнить состав
            </button>
          </div>
        )}

        {/* Стабильный скелетон загрузки онлайн-выдачи (0 CLS, без blur) */}
        {onlineLoading && (
          <div className="min-h-[144px] space-y-2 rounded-[22px] bg-surface p-3.5" aria-busy="true">
            <div className="h-14 animate-pulse rounded-2xl bg-surface-raised/80" />
            <div className="h-14 animate-pulse rounded-2xl bg-surface-raised/60" />
          </div>
        )}

        {/* Тихое уведомление при отсутствии сети */}
        {!onlineLoading && onlineOffline && onlineSearchedQuery && (
          <div className="flex items-center gap-2 rounded-2xl bg-surface px-3.5 py-2.5 text-xs text-ink-muted">
            <WifiOff className="h-4 w-4 shrink-0 text-ink-subtle" />
            <span>Нет сети — показаны локальная база и кэш</span>
          </div>
        )}

        {/* Карточки найденных брендовых продуктов */}
        {!onlineLoading && onlineResults.length > 0 && !selectedProduct && (
          <div className="animate-reveal rounded-[24px] bg-surface px-3.5 py-2">
            <div className="flex items-center justify-between py-1.5">
              <p className="text-[11px] font-bold text-ink-muted">Точные совпадения</p>
              <button
                type="button"
                onClick={() => {
                  setOnlineResults([]);
                  setOnlineSearchedQuery('');
                }}
                className="text-[11px] font-bold text-ink-subtle hover:text-ink"
              >
                Скрыть
              </button>
            </div>
            <div className="divide-y divide-line">
              {onlineResults.map((prod) => {
                const suffix = prod.unit === 'ml' ? 'мл' : 'г';
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => openBrandedProduct(prod)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left transition-transform duration-100 active:scale-[0.99]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold text-ink">{prod.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-surface-raised px-2 py-0.5 text-[10px] font-bold text-ink-muted">
                          {prod.sourceBadge}
                        </span>
                        {prod.packageAmount && (
                          <span className="metric-inline text-[10.5px] text-ink-subtle">
                            уп. {prod.packageAmount} {suffix}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right metric-inline">
                      <p className="text-sm font-semibold text-accent-bright">
                        {prod.kcalPer100} ккал
                      </p>
                      <p className="text-[10px] text-ink-subtle">
                        на 100 {suffix} · Б {prod.proteinPer100}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Если искали в интернете и ничего не нашлось */}
        {!onlineLoading &&
          !onlineOffline &&
          onlineSearchedQuery &&
          onlineResults.length === 0 &&
          !selectedProduct && (
            <div className="rounded-2xl bg-surface px-3.5 py-2.5 text-xs text-ink-muted">
              Не найдено — уточни название или сними фото.
            </div>
          )}

        {/* ==================== ПАНЕЛЬ ДОБАВЛЕНИЯ НАЙДЕННОГО БРЕНДОВОГО ПРОДУКТА ==================== */}
        {selectedProduct && selectedProductMacros && (
          <div className="animate-reveal space-y-3.5 rounded-[24px] bg-surface p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1 rounded-full bg-water-soft px-2 py-0.5 text-[10px] font-bold text-water-bright">
                  <Globe className="h-2.5 w-2.5" />
                  {selectedProduct.sourceBadge}
                </span>
                <p className="mt-1.5 font-display text-base leading-snug font-bold text-ink">
                  {selectedProduct.name}
                </p>
                <p className="mt-0.5 metric-inline text-[11px] text-ink-subtle">
                  На 100 {selectedProduct.unit === 'ml' ? 'мл' : 'г'}: {selectedProduct.kcalPer100}{' '}
                  ккал · Б {selectedProduct.proteinPer100} · Ж {selectedProduct.fatPer100} · У{' '}
                  {selectedProduct.carbsPer100}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-raised text-ink-muted hover:text-ink"
                aria-label="Закрыть выбор продукта"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Живые КБЖУ за выбранный объём / вес */}
            <div className="grid grid-cols-4 divide-x divide-line rounded-2xl bg-surface-raised/70 py-2.5 text-center metric-inline">
              <div>
                <p className="text-base font-semibold text-accent-bright">
                  {selectedProductMacros.kcal}
                </p>
                <p className="text-[10px] text-ink-subtle">ккал</p>
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">{selectedProductMacros.protein} г</p>
                <p className="text-[10px] text-ink-subtle">белки</p>
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">{selectedProductMacros.fat} г</p>
                <p className="text-[10px] text-ink-subtle">жиры</p>
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">{selectedProductMacros.carbs} г</p>
                <p className="text-[10px] text-ink-subtle">углев.</p>
              </div>
            </div>

            {/* Быстрые пресеты порции и упаковки */}
            <div className="flex flex-wrap gap-1.5">
              {selectedProductPresets.map((preset) => {
                const active = selectedAmount === preset.amount;
                return (
                  <button
                    key={`${preset.label}-${preset.amount}`}
                    type="button"
                    onClick={() => setSelectedAmountSafe(preset.amount)}
                    className={`pressable rounded-full px-3 py-1.5 text-[11px] font-bold ${
                      active
                        ? 'btn-primary border-transparent bg-accent text-accent-on'
                        : 'btn-subtle bg-surface-raised text-ink-muted hover:text-ink'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Ручной ввод точного объёма / веса */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink-muted">
                {selectedProduct.unit === 'ml' ? 'Объём (мл)' : 'Вес (г)'}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedAmountSafe(selectedAmount - 50)}
                  className="btn-subtle h-8 rounded-full bg-surface-raised px-2 metric-inline text-[11px] font-bold text-ink-muted hover:text-ink"
                >
                  -50
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedAmountSafe(selectedAmount - 25)}
                  className="btn-subtle h-8 rounded-full bg-surface-raised px-2 metric-inline text-[11px] font-bold text-ink-muted hover:text-ink"
                >
                  -25
                </button>
                <label className="inline-flex h-8 items-center gap-1 rounded-xl bg-surface-raised px-2.5 metric-inline text-xs text-ink-subtle ring-1 ring-line">
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={selectedAmountText}
                    onChange={(e) => handleSelectedAmountTyping(e.target.value)}
                    onBlur={() => setSelectedAmountText(String(selectedAmount))}
                    aria-label="Точное количество продукта"
                    className="w-12 bg-transparent text-center metric-inline text-xs font-semibold text-ink focus:outline-none"
                  />
                  <span>{selectedProduct.unit === 'ml' ? 'мл' : 'г'}</span>
                </label>
                <button
                  type="button"
                  onClick={() => setSelectedAmountSafe(selectedAmount + 25)}
                  className="btn-subtle h-8 rounded-full bg-surface-raised px-2 metric-inline text-[11px] font-bold text-ink-muted hover:text-ink"
                >
                  +25
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedAmountSafe(selectedAmount + 50)}
                  className="btn-subtle h-8 rounded-full bg-surface-raised px-2 metric-inline text-[11px] font-bold text-ink-muted hover:text-ink"
                >
                  +50
                </button>
              </div>
            </div>

            {hasOnlineDrinkHydration && selectedProductHydration && (
              <DrinkHydrationPill
                enabled={onlineHydrationEnabled}
                hydrationMl={displayedOnlineHydrationMl}
                detailLabel={`${selectedProductHydration.drinkVolumeMl} мл · ${getDrinkCategoryShortLabel(selectedProductHydration.drinkCategory)} в воду`}
                onToggle={() => setOnlineHydrationEnabled((prev) => !prev)}
                onChangeMl={(nextMl) => setOnlineHydrationOverrideMl(nextMl)}
              />
            )}

            <button
              type="button"
              onClick={handleSaveSelectedProduct}
              className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold"
            >
              <Check className="h-4 w-4 stroke-[2.6]" />
              {selectedProductHydration?.isPureWater &&
              effectiveOnlineHydrationMl > 0 &&
              selectedProductMacros.kcal <= 5
                ? `Записать · +${effectiveOnlineHydrationMl} мл в воду`
                : `Записать · +${selectedProductMacros.kcal} ккал${effectiveOnlineHydrationMl > 0 ? ` · +${effectiveOnlineHydrationMl} мл` : ''}`}
            </button>
          </div>
        )}

        {/* Живые черновики локального парсера (скрываем, если открыт брендовый товар или список онлайн-выдачи) */}
        {drafts.length > 0 && !selectedProduct && onlineResults.length === 0 && !onlineLoading && (
          <div className="animate-reveal space-y-2.5 rounded-[24px] bg-surface p-4">
            <div className="divide-y divide-line">
              {drafts.map((draft, idx) => (
                <div key={draft.key} className="space-y-2.5 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{draft.name}</p>
                      <p className="mt-0.5 metric-inline text-[11px] text-ink-muted">
                        {draft.unitLabel && draft.unitCount
                          ? `${draft.unitCount} ${draft.unitLabel} · ${draft.grams} ${draft.isLiquid ? 'мл' : 'г'}`
                          : `${draft.grams} ${draft.isLiquid ? 'мл' : 'г'}`}
                      </p>
                    </div>
                    <div className="shrink-0 text-right metric-inline">
                      <p className="text-sm font-semibold text-accent-bright">{draft.kcal} ккал</p>
                      <p className="text-[10.5px] text-ink-subtle">
                        Б {draft.protein} · Ж {draft.fat} · У {draft.carbs}
                      </p>
                    </div>
                  </div>

                  {/* Точный ручной ввод граммов + быстрые кнопки ±25 / ±50 */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDraftExactGrams(idx, draft.grams - 50)}
                      className="btn-subtle h-8 rounded-full bg-surface-raised px-2 metric-inline text-[11px] font-bold text-ink-muted hover:text-ink"
                    >
                      -50
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftExactGrams(idx, draft.grams - 25)}
                      className="btn-subtle h-8 rounded-full bg-surface-raised px-2 metric-inline text-[11px] font-bold text-ink-muted hover:text-ink"
                    >
                      -25
                    </button>

                    <label className="inline-flex h-8 items-center gap-1 rounded-xl bg-surface-raised px-2.5 metric-inline text-xs text-ink-subtle ring-1 ring-line">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={draft.gramsText}
                        onChange={(e) => handleDraftGramsTyping(idx, e.target.value)}
                        onBlur={() =>
                          setDrafts((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, gramsText: String(item.grams) } : item,
                            ),
                          )
                        }
                        aria-label={`Точный вес для ${draft.name}`}
                        className="w-12 bg-transparent text-center metric-inline text-xs font-semibold text-ink focus:outline-none"
                      />
                      <span>{draft.isLiquid ? 'мл' : 'г'}</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => setDraftExactGrams(idx, draft.grams + 25)}
                      className="btn-subtle h-8 rounded-full bg-surface-raised px-2 metric-inline text-[11px] font-bold text-ink-muted hover:text-ink"
                    >
                      +25
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftExactGrams(idx, draft.grams + 50)}
                      className="btn-subtle h-8 rounded-full bg-surface-raised px-2 metric-inline text-[11px] font-bold text-ink-muted hover:text-ink"
                    >
                      +50
                    </button>

                    {draft.unitLabel && draft.unitCount ? (
                      <>
                        <button
                          type="button"
                          onClick={() => adjustDraftUnits(idx, -1)}
                          className="btn-subtle flex h-8 items-center gap-0.5 rounded-full bg-surface-raised px-2 metric-inline text-[11px] font-bold text-ink"
                        >
                          <Minus className="h-3 w-3" />1 {draft.unitLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustDraftUnits(idx, 1)}
                          className="btn-subtle flex h-8 items-center gap-0.5 rounded-full bg-surface-raised px-2 metric-inline text-[11px] font-bold text-ink"
                        >
                          <Plus className="h-3 w-3" />1 {draft.unitLabel}
                        </button>
                      </>
                    ) : null}
                  </div>

                  {!draft.item && (
                    <div className="space-y-2 rounded-2xl bg-surface-raised/65 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold text-ink-muted">Нет в базе</p>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleOnlineSearch(true)}
                            className="btn-subtle inline-flex items-center gap-1 rounded-full bg-water-soft px-2.5 py-1 text-[11px] font-semibold text-water-bright"
                          >
                            <Globe className="h-3 w-3" />
                            Упаковка
                          </button>
                          <button
                            type="button"
                            disabled={aiParsingIdx === idx}
                            onClick={() => void handleAnalyzeUnknownDraft(idx)}
                            className="btn-subtle inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-bright disabled:opacity-50"
                          >
                            {aiParsingIdx === idx ? (
                              <RefreshCw className="h-3 w-3 animate-spin" />
                            ) : (
                              <SlidersHorizontal className="h-3 w-3" />
                            )}
                            Оценить
                          </button>
                        </div>
                      </div>
                      {aiParseError && (
                        <p className="text-[11px] font-bold text-terracotta">{aiParseError}</p>
                      )}
                      <div className="grid grid-cols-4 gap-1.5">
                        {(
                          [
                            ['kcal', 'Ккал'],
                            ['protein', 'Б (г)'],
                            ['fat', 'Ж (г)'],
                            ['carbs', 'У (г)'],
                          ] as const
                        ).map(([field, label]) => (
                          <label key={field} className="text-[10px] font-semibold text-ink-subtle">
                            {label}
                            <input
                              type="text"
                              inputMode="numeric"
                              value={draft[field] || ''}
                              placeholder="0"
                              onChange={(e) => updateManualMacro(idx, field, e.target.value)}
                              className="mt-1 min-h-8 w-full rounded-xl bg-surface px-2 metric-inline text-xs text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {draft.suggestions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10.5px] text-ink-subtle">Или:</span>
                      {draft.suggestions.map((alt) => (
                        <button
                          key={alt.id}
                          type="button"
                          onClick={() => replaceDraftWithItem(idx, alt)}
                          className="rounded-full bg-surface-raised px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted hover:text-ink"
                        >
                          {alt.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {hasDraftDrinkHydration && (
              <DrinkHydrationPill
                enabled={draftHydrationEnabled}
                hydrationMl={displayedDraftHydrationMl}
                detailLabel={`${draftsHydration.drinkVolumeMl} мл · ${getDrinkCategoryShortLabel(draftsHydration.drinkCategory)} в воду`}
                onToggle={() => setDraftHydrationEnabled((prev) => !prev)}
                onChangeMl={(nextMl) => setDraftHydrationOverrideMl(nextMl)}
              />
            )}

            <button
              type="button"
              onClick={handleSaveDrafts}
              className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold"
            >
              <Check className="h-4 w-4 stroke-[2.6]" />
              {draftsHydration.isPureWater && effectiveDraftHydrationMl > 0 && draftTotals.kcal <= 5
                ? `Записать · +${effectiveDraftHydrationMl} мл в воду`
                : `Записать · +${draftTotals.kcal} ккал${effectiveDraftHydrationMl > 0 ? ` · +${effectiveDraftHydrationMl} мл` : ''}`}
            </button>
          </div>
        )}
      </section>

      {/* Записанное за сегодня */}
      <section className="space-y-3 border-t border-line pt-4">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <h2 className="font-display text-lg font-bold whitespace-nowrap text-ink">
              Записано сегодня
            </h2>
            {todayEntries.length > 0 && (
              <p className="metric-inline text-xs whitespace-nowrap text-ink-muted">
                +{todayFreeTotals.kcal} ккал · Б {todayFreeTotals.protein} · Ж {todayFreeTotals.fat}{' '}
                · У {todayFreeTotals.carbs}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {onSaveTodayAsCombo && todayEntries.length >= 2 && (
              <button
                type="button"
                onClick={() => onSaveTodayAsCombo(todayEntries)}
                className="btn-subtle inline-flex items-center gap-1 rounded-full bg-accent-soft px-3 py-1 text-[11px] font-semibold text-accent-bright"
              >
                <Layers className="h-3 w-3" />В комбо
              </button>
            )}
            {onOpenRepeat && (
              <button
                type="button"
                onClick={onOpenRepeat}
                className="btn-subtle inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-[11px] font-bold text-ink-muted hover:text-ink"
              >
                <Repeat2 className="h-3 w-3 text-sage" />
                Повторить
              </button>
            )}
            {todayEntries.length > 0 && (
              <button
                type="button"
                onClick={clearTodayFreeFood}
                className="btn-subtle rounded-full bg-surface px-3 py-1 text-[11px] font-bold text-ink-muted hover:text-terracotta"
              >
                Очистить
              </button>
            )}
          </div>
        </div>

        {todayEntries.length > 0 ? (
          entriesReady ? (
            <ul className="divide-y divide-line border-y border-line">
              {todayEntries.map((entry) => {
                const isFav = favFoodNames.has(entry.name.trim().toLowerCase());
                return (
                  <LoggedFoodRow
                    key={entry.id}
                    entry={entry}
                    isFav={isFav}
                    onUpdateGrams={updateFreeFoodEntryGrams}
                    onToggleFavorite={() =>
                      toggleFavoriteFood({
                        name: entry.name,
                        grams: entry.grams,
                        isLiquid: entry.isLiquid,
                        kcal: entry.kcal,
                        protein: entry.protein,
                        fat: entry.fat,
                        carbs: entry.carbs,
                        hydrationMl: entry.hydrationMl,
                      })
                    }
                    onRemove={() => removeFreeFoodEntry(entry.id)}
                  />
                );
              })}
            </ul>
          ) : (
            <div className="h-24 rounded-2xl bg-surface/50" aria-hidden="true" />
          )
        ) : (
          <p className="text-xs text-ink-subtle">Пока ничего не записано</p>
        )}
      </section>

      {/* Автоматическая шторка 2-шагового ИИ-разбора текстового блюда */}
      <ModalDialog
        open={clarifyOpen}
        onClose={() => {
          setClarifyOpen(false);
          setClarifyError(null);
        }}
        title="Состав блюда"
        subtitle={rawInput.trim() || undefined}
      >
        {clarifyLoading ? (
          <div className="space-y-3 py-2" aria-busy="true">
            <div className="surface-card flex items-center gap-2.5 rounded-[20px] p-4 text-sm font-medium text-ink">
              <RefreshCw className="h-4 w-4 animate-spin text-accent-bright" />
              Разбираю блюдо…
            </div>
            <div className="skeleton-pulse h-14 rounded-2xl" />
            <div className="skeleton-pulse h-10 rounded-xl" />
            <div className="skeleton-pulse h-10 rounded-xl" />
          </div>
        ) : clarifyError ? (
          <div className="space-y-3 py-2">
            <div className="rounded-2xl bg-terracotta-soft p-4 text-xs text-terracotta">
              <p className="font-semibold">{clarifyError}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setClarifyOpen(false);
                setClarifyError(null);
              }}
              className="btn-secondary min-h-11 w-full rounded-2xl text-xs font-semibold"
            >
              Назад
            </button>
          </div>
        ) : clarifyInitial ? (
          <FoodClarificationSheet
            initialResult={clarifyInitial}
            source="text"
            onSaved={(entry, e) => {
              addFreeFoodEntries([entry]);
              emitParticlesFromEvent(e, 'meal');
              if (entry.hydrationMl && entry.hydrationMl > 0) {
                emitParticlesFromEvent(e, 'water');
              }
              setClarifyOpen(false);
              setClarifyInitial(null);
              setRawInput('');
              setDrafts([]);
            }}
            onAddWaterOnly={(ml, e) => {
              addWater(ml);
              emitParticlesFromEvent(e, 'water');
              setClarifyOpen(false);
              setClarifyInitial(null);
              setRawInput('');
              setDrafts([]);
            }}
          />
        ) : null}
      </ModalDialog>
    </div>
  );
}
