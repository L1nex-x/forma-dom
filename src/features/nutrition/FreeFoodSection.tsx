import {
  Camera,
  ChefHat,
  Heart,
  ImagePlus,
  Minus,
  Plus,
  RefreshCw,
  Repeat2,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { FoodDbItem } from '../../data/foodDatabase';
import { emitParticlesFromEvent } from '../../design-system/ParticleLayer';
import type { FreeFoodEntry } from '../../types/app';
import {
  computeFoodMacros,
  type ParsedFoodDraft,
  parseFreeFoodInput,
  searchFoodDatabase,
} from '../../utils/foodParser';
import { generateDishFromIngredients } from '../../utils/foodVision';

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
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
            {entry.kcal} ккал · Б {entry.protein} · Ж {entry.fat} · У {entry.carbs}
          </p>
          {entry.components && entry.components.length > 0 && (
            <p className="mt-1 text-[11px] text-ink-subtle">{entry.components.join(' · ')}</p>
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
          aria-label="Уменьшить на 25 г"
        >
          <Minus className="h-3 w-3" />
        </button>
        <label className="inline-flex h-8 items-center gap-1 rounded-full bg-surface px-2.5 font-mono text-xs text-ink-subtle">
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={gramsText}
            onChange={(e) => handleGramsInput(e.target.value)}
            onBlur={() => setGramsText(String(entry.grams))}
            aria-label={`Вес ${entry.name} в ${entry.isLiquid ? 'миллилитрах' : 'граммах'}`}
            className="w-12 bg-transparent text-center font-mono text-xs font-extrabold text-ink tabular-nums focus:outline-none"
          />
          <span>{entry.isLiquid ? 'мл' : 'г'}</span>
        </label>
        <button
          type="button"
          onClick={() => onUpdateGrams(entry.id, Math.min(3000, entry.grams + 25))}
          className="btn-subtle flex h-8 w-8 items-center justify-center rounded-full bg-surface text-ink"
          aria-label="Увеличить на 25 г"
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
}: FreeFoodSectionProps) {
  const {
    state,
    todayLog,
    addFreeFoodEntries,
    updateFreeFoodEntryGrams,
    removeFreeFoodEntry,
    clearTodayFreeFood,
    toggleFavoriteFood,
  } = useApp();

  const inputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [rawInput, setRawInput] = useState('');
  const [drafts, setDrafts] = useState<EditableDraft[]>([]);
  const [aiParsingIdx, setAiParsingIdx] = useState<number | null>(null);
  const [aiParseError, setAiParseError] = useState<string | null>(null);

  useEffect(() => {
    if (autoFocus && focusKey > 0) {
      inputRef.current?.focus();
    }
  }, [autoFocus, focusKey]);

  useEffect(() => {
    const parsed = parseFreeFoodInput(rawInput);
    setDrafts(parsed.map(toEditableDraft));
    setAiParseError(null);
  }, [rawInput]);

  const autocompleteItems = useMemo(() => {
    const trimmed = rawInput.trim();
    if (!trimmed) return [];
    const parts = trimmed.split(/(?:[,;+\n]|\s+и\s+)/i);
    const activeFragment = (parts[parts.length - 1] ?? '').trim();
    if (activeFragment.length < 2) return [];
    return searchFoodDatabase(activeFragment, 5);
  }, [rawInput]);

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

    const match = rawInput.match(/^(.*(?:[,;+\n]|\s+и\s+))([^,;+\n]*)$/i);
    if (match) {
      setRawInput(`${match[1]}${replacement}`);
    } else {
      setRawInput(replacement);
    }
  };

  const setDraftExactGrams = (idx: number, nextGramsRaw: number, nextText?: string) => {
    const nextGrams = Math.max(5, Math.min(3000, Math.round(nextGramsRaw)));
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
      const res = await generateDishFromIngredients(prompt, state.dislikedFoods);
      if (!res.isEdible) {
        setAiParseError(res.rejectionReason ?? 'Это не похоже на съедобное блюдо.');
        return;
      }
      setDrafts((prev) =>
        prev.map((d, i) =>
          i === idx
            ? {
                ...d,
                name: res.dishName,
                grams: res.grams,
                gramsText: String(res.grams),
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
    const entries: Omit<FreeFoodEntry, 'id'>[] = drafts.map((d) => ({
      foodId: d.item?.id,
      name: d.name,
      grams: d.grams,
      isLiquid: d.isLiquid,
      unitSummary:
        d.unitLabel && d.unitCount
          ? `${d.unitCount} ${d.unitLabel}`
          : `${d.grams} ${d.isLiquid ? 'мл' : 'г'}`,
      kcal: d.kcal,
      protein: d.protein,
      fat: d.fat,
      carbs: d.carbs,
      source: 'text',
    }));
    addFreeFoodEntries(entries);
    setRawInput('');
    setDrafts([]);
    emitParticlesFromEvent(e, 'meal');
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

      {/* Единая компактная строка ввода + встроенная камера и галерея справа */}
      <section className="space-y-3">
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              ref={inputRef}
              type="text"
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder="Блюдо и вес, напр. гречка 220 г..."
              className="min-h-12 w-full rounded-2xl bg-surface py-2.5 pr-9 pl-10 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              aria-label="Записать еду текстом"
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

        {/* Мгновенное автодополнение по мере набора */}
        {autocompleteItems.length > 0 && drafts.length <= 1 && (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {autocompleteItems.map((food) => (
              <button
                key={food.id}
                type="button"
                onClick={() => applyAutocomplete(food)}
                className="btn-subtle shrink-0 rounded-full bg-surface-raised px-3 py-1.5 text-[11px] font-semibold text-ink hover:text-accent-bright"
              >
                {food.name}
                <span className="ml-1 font-mono text-ink-subtle tabular-nums">{food.kcal}</span>
              </button>
            ))}
          </div>
        )}

        {/* Живые черновики с точным ручным вводом граммовки и мгновенным пересчётом КБЖУ */}
        {drafts.length > 0 && (
          <div className="animate-reveal space-y-2.5 rounded-[24px] bg-surface p-4">
            <div className="divide-y divide-line">
              {drafts.map((draft, idx) => (
                <div key={draft.key} className="space-y-2.5 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-ink">{draft.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                        {draft.unitLabel && draft.unitCount
                          ? `${draft.unitCount} ${draft.unitLabel} · ${draft.grams} ${draft.isLiquid ? 'мл' : 'г'}`
                          : `${draft.grams} ${draft.isLiquid ? 'мл' : 'г'}`}
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <p className="text-sm font-extrabold text-accent-bright">{draft.kcal} ккал</p>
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
                      className="btn-subtle h-8 rounded-full bg-surface-raised px-2 font-mono text-[11px] font-bold text-ink-muted hover:text-ink tabular-nums"
                    >
                      -50
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftExactGrams(idx, draft.grams - 25)}
                      className="btn-subtle h-8 rounded-full bg-surface-raised px-2 font-mono text-[11px] font-bold text-ink-muted hover:text-ink tabular-nums"
                    >
                      -25
                    </button>

                    <label className="inline-flex h-8 items-center gap-1 rounded-xl bg-surface-raised px-2.5 font-mono text-xs text-ink-subtle ring-1 ring-line">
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
                        className="w-12 bg-transparent text-center font-mono text-xs font-extrabold text-ink tabular-nums focus:outline-none"
                      />
                      <span>{draft.isLiquid ? 'мл' : 'г'}</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => setDraftExactGrams(idx, draft.grams + 25)}
                      className="btn-subtle h-8 rounded-full bg-surface-raised px-2 font-mono text-[11px] font-bold text-ink-muted hover:text-ink tabular-nums"
                    >
                      +25
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftExactGrams(idx, draft.grams + 50)}
                      className="btn-subtle h-8 rounded-full bg-surface-raised px-2 font-mono text-[11px] font-bold text-ink-muted hover:text-ink tabular-nums"
                    >
                      +50
                    </button>

                    {draft.unitLabel && draft.unitCount ? (
                      <>
                        <button
                          type="button"
                          onClick={() => adjustDraftUnits(idx, -1)}
                          className="btn-subtle flex h-8 items-center gap-0.5 rounded-full bg-surface-raised px-2 font-mono text-[11px] font-bold text-ink"
                        >
                          <Minus className="h-3 w-3" />1 {draft.unitLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustDraftUnits(idx, 1)}
                          className="btn-subtle flex h-8 items-center gap-0.5 rounded-full bg-surface-raised px-2 font-mono text-[11px] font-bold text-ink"
                        >
                          <Plus className="h-3 w-3" />1 {draft.unitLabel}
                        </button>
                      </>
                    ) : null}
                  </div>

                  {!draft.item && (
                    <div className="space-y-2 rounded-2xl bg-surface-raised/65 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold text-ink-muted">
                          Нет в локальной базе — посчитай КБЖУ или впиши сам
                        </p>
                        <button
                          type="button"
                          disabled={aiParsingIdx === idx}
                          onClick={() => void handleAnalyzeUnknownDraft(idx)}
                          className="btn-subtle inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-extrabold text-accent-bright disabled:opacity-50"
                        >
                          {aiParsingIdx === idx ? (
                            <RefreshCw className="h-3 w-3 animate-spin" />
                          ) : (
                            <Sparkles className="h-3 w-3" />
                          )}
                          Посчитать состав
                        </button>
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
                              className="mt-1 min-h-8 w-full rounded-xl bg-surface px-2 font-mono text-xs text-ink focus:outline-none focus:ring-1 focus:ring-accent"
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

            <button
              type="button"
              onClick={handleSaveDrafts}
              className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-sm font-extrabold text-accent-on"
            >
              <Sparkles className="h-4 w-4" />
              Записать · +{draftTotals.kcal} ккал · Б {draftTotals.protein} г
            </button>
          </div>
        )}
      </section>

      {/* Записанное за сегодня */}
      <section className="space-y-3 border-t border-line pt-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-extrabold text-ink">Записано сегодня</h2>
            {todayEntries.length > 0 && (
              <p className="mt-0.5 font-mono text-xs text-ink-muted tabular-nums">
                +{todayFreeTotals.kcal} ккал · Б {todayFreeTotals.protein} · Ж {todayFreeTotals.fat}{' '}
                · У {todayFreeTotals.carbs}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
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
                    })
                  }
                  onRemove={() => removeFreeFoodEntry(entry.id)}
                />
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-ink-muted">
            Открой камеру, нажми «Повтор» или впиши блюдо и вес выше — КБЖУ сразу прибавится к дню.
          </p>
        )}
      </section>
    </div>
  );
}
