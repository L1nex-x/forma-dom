import { AlertCircle, ArrowLeft, Check, Minus, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  DishClarificationRecord,
  DishIngredientBreakdownItem,
  FreeFoodEntry,
} from '../../types/app';
import {
  buildLocalFallbackBreakdown,
  type CompressedPhoto,
  type FoodInitialAnalysisResult,
  refineFoodWithClarifications,
  sumIngredientsBreakdown,
} from '../../utils/foodVision';

interface FoodClarificationSheetProps {
  initialResult: FoodInitialAnalysisResult;
  photo?: CompressedPhoto | null;
  source: 'photo' | 'text';
  onSaved: (entry: Omit<FreeFoodEntry, 'id'>, e: React.MouseEvent<HTMLButtonElement>) => void;
  onRetake?: () => void;
  onGallery?: () => void;
}

const PORTION_MULTIPLIERS = [0.75, 1, 1.25, 1.5] as const;

function rescaleIngredient(
  item: DishIngredientBreakdownItem,
  nextGrams: number,
): DishIngredientBreakdownItem {
  const safeGrams = Math.max(1, Math.min(2500, Math.round(nextGrams)));
  const k100 = item.kcalPer100g ?? (item.kcal / Math.max(1, item.grams)) * 100;
  const p100 = item.proteinPer100g ?? (item.protein / Math.max(1, item.grams)) * 100;
  const f100 = item.fatPer100g ?? (item.fat / Math.max(1, item.grams)) * 100;
  const c100 = item.carbsPer100g ?? (item.carbs / Math.max(1, item.grams)) * 100;
  const mult = safeGrams / 100;
  return {
    ...item,
    grams: safeGrams,
    kcal: Math.round(k100 * mult),
    protein: Math.round(p100 * mult * 10) / 10,
    fat: Math.round(f100 * mult * 10) / 10,
    carbs: Math.round(c100 * mult * 10) / 10,
    kcalPer100g: k100,
    proteinPer100g: p100,
    fatPer100g: f100,
    carbsPer100g: c100,
  };
}

/**
 * Двухшаговый уточняющий разбор блюда (v6.0):
 * 1) Автоматически задаёт 2–4 вопроса именно про это блюдо (чипы + свободная заметка);
 * 2) Пересчитывает состав через ИИ (с локальным fallback при сбое сети) и даёт
 *    прозрачный поэлементный редактор ингредиентов (±10 г, ручной ввод, удаление, добавление).
 */
export function FoodClarificationSheet({
  initialResult,
  photo,
  source,
  onSaved,
  onRetake,
  onGallery,
}: FoodClarificationSheetProps) {
  const [step, setStep] = useState<'questions' | 'refining' | 'breakdown'>('questions');

  // Предвыбираем варианты, отмеченные моделью как default (isDefault: true)
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string[]>>(() => {
    const init: Record<string, string[]> = {};
    for (const q of initialResult.questions) {
      const defaults = q.options.filter((o) => o.isDefault).map((o) => o.id);
      if (defaults.length > 0) {
        init[q.id] = q.allowMultiple ? defaults : [defaults[0]];
      } else if (!q.allowMultiple && q.options[0]) {
        init[q.id] = [q.options[0].id];
      } else {
        init[q.id] = [];
      }
    }
    return init;
  });

  const [freeNote, setFreeNote] = useState('');
  const [dishName, setDishName] = useState(initialResult.dishName);
  const [note, setNote] = useState(initialResult.note ?? '');
  const [confidence, setConfidence] = useState<'high' | 'medium' | 'low'>(initialResult.confidence);
  const [usedFallback, setUsedFallback] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);

  const [items, setItems] = useState<DishIngredientBreakdownItem[]>(
    () => initialResult.ingredientsBreakdown,
  );
  const [scale, setScale] = useState<number>(1);
  const [draftTexts, setDraftTexts] = useState<Record<string, string>>({});
  const [addingRow, setAddingRow] = useState(false);
  const [newName, setNewName] = useState('');
  const [newGrams, setNewGrams] = useState('50');
  const [newKcal, setNewKcal] = useState('');
  const [newP, setNewP] = useState('');
  const [newF, setNewF] = useState('');
  const [newC, setNewC] = useState('');

  const buildAnswerRecords = (): DishClarificationRecord[] => {
    const records: DishClarificationRecord[] = [];
    for (const q of initialResult.questions) {
      const chosenIds = selectedAnswers[q.id] ?? [];
      if (chosenIds.length === 0) continue;
      const labels = q.options.filter((o) => chosenIds.includes(o.id)).map((o) => o.label);
      if (labels.length > 0) {
        records.push({
          questionId: q.id,
          question: q.question,
          answers: labels,
        });
      }
    }
    return records;
  };

  const handleToggleOption = (questionId: string, optionId: string, allowMultiple: boolean) => {
    setSelectedAnswers((prev) => {
      const current = prev[questionId] ?? [];
      if (!allowMultiple) {
        return { ...prev, [questionId]: [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [questionId]: current.filter((id) => id !== optionId) };
      }
      return { ...prev, [questionId]: [...current, optionId] };
    });
  };

  const runRefinement = async () => {
    const answers = buildAnswerRecords();
    setStep('refining');
    setRefineError(null);
    setUsedFallback(false);
    setScale(1);
    setDraftTexts({});

    try {
      const refined = await refineFoodWithClarifications({
        photo: photo ?? null,
        dishName: dishName.trim() || initialResult.dishName,
        baseIngredients: initialResult.ingredientsBreakdown,
        answers,
        freeTextNote: freeNote,
      });
      setDishName(refined.dishName);
      setNote(refined.note ?? '');
      setConfidence(refined.confidence);
      setItems(refined.ingredientsBreakdown);
      setStep('breakdown');
    } catch (err) {
      const fallback = buildLocalFallbackBreakdown({
        dishName: dishName.trim() || initialResult.dishName,
        baseIngredients: initialResult.ingredientsBreakdown,
        answers,
        freeTextNote: freeNote,
      });
      setDishName(fallback.dishName);
      setNote(fallback.note ?? '');
      setConfidence('medium');
      setItems(fallback.ingredientsBreakdown);
      setUsedFallback(true);
      setRefineError(err instanceof Error ? err.message : 'Нет связи с ИИ');
      setStep('breakdown');
    }
  };

  const totals = useMemo(() => {
    const base = sumIngredientsBreakdown(items);
    return {
      grams: Math.max(1, Math.round(base.grams * scale)),
      kcal: Math.round(base.kcal * scale),
      protein: Math.round(base.protein * scale),
      fat: Math.round(base.fat * scale),
      carbs: Math.round(base.carbs * scale),
    };
  }, [items, scale]);

  const handleNudgeRow = (id: string, delta: number) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? rescaleIngredient(it, it.grams + delta) : it)),
    );
    setDraftTexts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleTypeRowGrams = (id: string, raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 4);
    setDraftTexts((prev) => ({ ...prev, [id]: digits }));
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      setItems((prev) => prev.map((it) => (it.id === id ? rescaleIngredient(it, parsed) : it)));
    }
  };

  const handleRemoveRow = (id: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.id !== id) : prev));
  };

  const handleAddCustomRow = () => {
    const cleanName = newName.trim();
    if (!cleanName) return;
    const g = Math.max(1, Math.min(2000, Number.parseInt(newGrams, 10) || 50));
    const p = Math.max(0, Number.parseFloat(newP.replace(',', '.')) || 0);
    const f = Math.max(0, Number.parseFloat(newF.replace(',', '.')) || 0);
    const c = Math.max(0, Number.parseFloat(newC.replace(',', '.')) || 0);
    const autoKcal = Math.round(p * 4 + f * 9 + c * 4);
    const parsedKcal = Number.parseInt(newKcal, 10);
    const kcal =
      Number.isFinite(parsedKcal) && parsedKcal >= 0
        ? parsedKcal
        : autoKcal > 0
          ? autoKcal
          : Math.round(g * 1.4);

    const added = rescaleIngredient(
      {
        id: `ing-add-${Date.now().toString(36)}`,
        name: cleanName.slice(0, 64),
        grams: g,
        kcal,
        protein: p,
        fat: f,
        carbs: c,
      },
      g,
    );
    setItems((prev) => [...prev, added]);
    setNewName('');
    setNewGrams('50');
    setNewKcal('');
    setNewP('');
    setNewF('');
    setNewC('');
    setAddingRow(false);
  };

  const handleSaveEntry = (e: React.MouseEvent<HTMLButtonElement>) => {
    const scaledBreakdown = items.map((it) =>
      scale === 1 ? it : rescaleIngredient(it, it.grams * scale),
    );
    const finalSums = sumIngredientsBreakdown(scaledBreakdown);
    const clarifications = buildAnswerRecords();
    const noteTrimmed = freeNote.trim() || undefined;

    onSaved(
      {
        name: dishName.trim() || initialResult.dishName,
        grams: finalSums.grams,
        unitSummary: `${finalSums.grams} г`,
        kcal: finalSums.kcal,
        protein: finalSums.protein,
        fat: finalSums.fat,
        carbs: finalSums.carbs,
        source,
        confidence,
        components: scaledBreakdown.map((it) => it.name),
        ingredientsBreakdown: scaledBreakdown,
        clarifications: clarifications.length > 0 ? clarifications : undefined,
        clarificationNote: noteTrimmed,
      },
      e,
    );
  };

  /* ==================== ШАГ 1: АВТОМАТИЧЕСКИЕ УТОЧНЯЮЩИЕ ВОПРОСЫ ==================== */
  if (step === 'questions') {
    return (
      <div className="animate-reveal space-y-4">
        <div className="surface-card flex items-center gap-3 rounded-[20px] p-3">
          {photo && (
            <img
              src={photo.previewDataUrl}
              alt={dishName}
              className="h-14 w-14 shrink-0 rounded-xl object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[16px] font-bold text-ink">{dishName}</p>
            <p className="mt-0.5 metric-inline text-xs text-ink-muted">
              Предварительно ~{totals.kcal} ккал · Б {totals.protein} · Ж {totals.fat} · У{' '}
              {totals.carbs}
            </p>
          </div>
          {(onRetake || onGallery) && (
            <div className="flex shrink-0 flex-col items-end gap-1 text-[11px] font-semibold text-ink-muted">
              {onRetake && (
                <button type="button" onClick={onRetake} className="hover:text-ink">
                  Переснять
                </button>
              )}
              {onGallery && (
                <button type="button" onClick={onGallery} className="hover:text-ink">
                  Галерея
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-3.5">
          {initialResult.questions.map((q) => {
            const chosen = selectedAnswers[q.id] ?? [];
            return (
              <div key={q.id} className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[13px] font-semibold text-ink">{q.question}</p>
                  {q.allowMultiple && (
                    <span className="shrink-0 text-[10.5px] text-ink-subtle">можно несколько</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {q.options.map((opt) => {
                    const active = chosen.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleToggleOption(q.id, opt.id, q.allowMultiple)}
                        className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-transform duration-100 active:scale-[0.96] ${
                          active
                            ? 'border-accent bg-accent-soft text-accent-bright'
                            : 'border-line bg-surface-raised text-ink-muted hover:text-ink'
                        }`}
                      >
                        {active && <Check className="h-3 w-3 stroke-[2.6]" />}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-ink-muted">
            Другое уточнение (необязательно)
            <input
              type="text"
              value={freeNote}
              onChange={(e) => setFreeNote(e.target.value)}
              placeholder="Без сахара, ложка мёда, 30 г сыра…"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-surface-raised px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </label>
        </div>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={() => void runRefinement()}
            className="btn-contrast flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            Рассчитать точный состав
          </button>
          <button
            type="button"
            onClick={() => {
              setUsedFallback(false);
              setRefineError(null);
              setStep('breakdown');
            }}
            className="btn-secondary flex min-h-10 w-full items-center justify-center rounded-2xl px-4 text-xs font-semibold text-ink-muted hover:text-ink"
          >
            Сразу к разбору ингредиентов
          </button>
        </div>
      </div>
    );
  }

  /* ==================== ПРОМЕЖУТОЧНЫЙ ЭКРАН: ПЕРЕСЧЁТ СОСТАВА ==================== */
  if (step === 'refining') {
    return (
      <div className="space-y-3.5 py-2" aria-busy="true">
        <div className="surface-card rounded-[20px] p-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-ink">
            <RefreshCw className="h-4 w-4 animate-spin text-accent-bright" />
            Пересчитываю состав по ответам…
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            Учитываю способ готовки, соусы, добавки и размер порции.
          </p>
        </div>
        <div className="skeleton-pulse h-16 rounded-[20px]" />
        <div className="skeleton-pulse h-12 rounded-2xl" />
        <div className="skeleton-pulse h-12 rounded-2xl" />
        <div className="skeleton-pulse h-12 rounded-2xl" />
      </div>
    );
  }

  /* ==================== ШАГ 2: ПРОЗРАЧНЫЙ ПОЭЛЕМЕНТНЫЙ РЕДАКТОР СОСТАВА ==================== */
  return (
    <div className="animate-reveal space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setStep('questions')}
          className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Изменить ответы
        </button>
        {(onRetake || onGallery) && (
          <div className="flex items-center gap-2.5 text-[11px] font-medium text-ink-muted">
            {onRetake && (
              <button type="button" onClick={onRetake} className="hover:text-ink">
                Переснять
              </button>
            )}
            {onGallery && (
              <button type="button" onClick={onGallery} className="hover:text-ink">
                Галерея
              </button>
            )}
          </div>
        )}
      </div>

      <input
        type="text"
        value={dishName}
        onChange={(e) => setDishName(e.target.value)}
        aria-label="Название блюда"
        className="font-display min-h-11 w-full rounded-xl border border-line bg-surface-raised px-3.5 text-base font-bold text-ink focus:border-accent focus:outline-none"
      />

      {usedFallback && (
        <div className="surface-card flex items-start justify-between gap-2.5 rounded-2xl p-3 text-xs">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright" />
            <div>
              <p className="font-medium text-ink">Применён базовый расчёт</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                {refineError ? `${refineError}. ` : ''}Можно поправить граммы вручную.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void runRefinement()}
            className="btn-secondary shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold"
          >
            Повторить
          </button>
        </div>
      )}

      {/* Живой итог КБЖУ */}
      <div className="surface-card grid grid-cols-4 divide-x divide-line rounded-[20px] py-3 text-center metric-inline">
        <div>
          <p className="text-lg font-bold text-ink">{totals.kcal}</p>
          <p className="text-[10.5px] text-ink-subtle">ккал</p>
        </div>
        <div>
          <p className="text-base font-semibold text-accent-bright">{totals.protein} г</p>
          <p className="text-[10.5px] text-ink-subtle">белки</p>
        </div>
        <div>
          <p className="text-base font-semibold text-ink">{totals.fat} г</p>
          <p className="text-[10.5px] text-ink-subtle">жиры</p>
        </div>
        <div>
          <p className="text-base font-semibold text-ink">{totals.carbs} г</p>
          <p className="text-[10.5px] text-ink-subtle">углев.</p>
        </div>
      </div>

      {/* Быстрый масштаб всей порции */}
      <div className="grid grid-cols-4 gap-1.5">
        {PORTION_MULTIPLIERS.map((m) => {
          const active = scale === m;
          return (
            <button
              key={m}
              type="button"
              onClick={() => setScale(m)}
              className={`min-h-9 rounded-xl border metric-inline text-xs font-semibold transition-transform duration-100 active:scale-[0.95] ${
                active
                  ? 'border-accent bg-accent-soft text-accent-bright'
                  : 'border-line bg-surface-raised text-ink-muted hover:text-ink'
              }`}
            >
              ×{String(m).replace('.', ',')}
            </button>
          );
        })}
      </div>

      {/* Поэлементный список ингредиентов */}
      <div className="surface-card divide-y divide-line rounded-[20px] px-3.5 py-1">
        {items.map((it) => {
          const displayGrams = Math.max(1, Math.round(it.grams * scale));
          const displayKcal = Math.round(it.kcal * scale);
          const displayP = Math.round(it.protein * scale * 10) / 10;
          const displayF = Math.round(it.fat * scale * 10) / 10;
          const displayC = Math.round(it.carbs * scale * 10) / 10;
          const textVal = draftTexts[it.id] ?? String(it.grams);
          const unitLabel = it.isLiquid ? 'мл' : 'г';
          return (
            <div key={it.id} className="space-y-2 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] leading-snug font-semibold text-ink">{it.name}</p>
                  <p className="mt-0.5 metric-inline text-[11px] text-ink-muted">
                    {displayKcal} ккал · Б {displayP} · Ж {displayF} · У {displayC}
                    {scale !== 1 ? ` · ~${displayGrams} ${unitLabel}` : ''}
                  </p>
                </div>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveRow(it.id)}
                    aria-label={`Убрать ${it.name}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-subtle hover:text-terracotta"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleNudgeRow(it.id, -10)}
                  aria-label={`Уменьшить ${it.name} на 10 ${unitLabel}`}
                  className="btn-secondary flex h-8 items-center gap-0.5 rounded-lg px-2 metric-inline text-[11px] font-semibold"
                >
                  <Minus className="h-3 w-3" />
                  10
                </button>
                <label className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-canvas px-2 metric-inline text-xs text-ink-subtle">
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={textVal}
                    onChange={(e) => handleTypeRowGrams(it.id, e.target.value)}
                    onBlur={() =>
                      setDraftTexts((prev) => {
                        const next = { ...prev };
                        delete next[it.id];
                        return next;
                      })
                    }
                    aria-label={`Вес ${it.name}`}
                    className="w-11 bg-transparent text-center font-semibold text-ink focus:outline-none"
                  />
                  <span>{unitLabel}</span>
                </label>
                <button
                  type="button"
                  onClick={() => handleNudgeRow(it.id, 10)}
                  aria-label={`Увеличить ${it.name} на 10 ${unitLabel}`}
                  className="btn-secondary flex h-8 items-center gap-0.5 rounded-lg px-2 metric-inline text-[11px] font-semibold"
                >
                  <Plus className="h-3 w-3" />
                  10
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Добавление своего ингредиента */}
      {!addingRow ? (
        <button
          type="button"
          onClick={() => setAddingRow(true)}
          className="btn-secondary flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-ink-muted hover:text-ink"
        >
          <Plus className="h-3.5 w-3.5" />
          Добавить ингредиент
        </button>
      ) : (
        <div className="surface-card space-y-2 rounded-[20px] p-3">
          <p className="text-xs font-semibold text-ink">Новый ингредиент</p>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Название"
              className="col-span-2 min-h-9 rounded-xl border border-line bg-canvas px-2.5 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <input
              type="text"
              inputMode="numeric"
              value={newGrams}
              onChange={(e) => setNewGrams(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
              placeholder="Граммы"
              className="min-h-9 rounded-xl border border-line bg-canvas px-2.5 text-center metric-inline text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            <input
              type="text"
              inputMode="numeric"
              value={newKcal}
              onChange={(e) => setNewKcal(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
              placeholder="Ккал"
              className="min-h-8 rounded-lg border border-line bg-canvas px-2 text-center metric-inline text-[11px] text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <input
              type="text"
              inputMode="decimal"
              value={newP}
              onChange={(e) => setNewP(e.target.value)}
              placeholder="Б"
              className="min-h-8 rounded-lg border border-line bg-canvas px-2 text-center metric-inline text-[11px] text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <input
              type="text"
              inputMode="decimal"
              value={newF}
              onChange={(e) => setNewF(e.target.value)}
              placeholder="Ж"
              className="min-h-8 rounded-lg border border-line bg-canvas px-2 text-center metric-inline text-[11px] text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <input
              type="text"
              inputMode="decimal"
              value={newC}
              onChange={(e) => setNewC(e.target.value)}
              placeholder="У"
              className="min-h-8 rounded-lg border border-line bg-canvas px-2 text-center metric-inline text-[11px] text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAddingRow(false)}
              className="btn-secondary min-h-9 rounded-xl text-xs font-semibold"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={!newName.trim()}
              onClick={handleAddCustomRow}
              className="btn-primary min-h-9 rounded-xl text-xs font-semibold disabled:opacity-45"
            >
              Добавить строку
            </button>
          </div>
        </div>
      )}

      {note && <p className="text-[11px] text-ink-subtle">{note}</p>}

      <button
        type="button"
        onClick={handleSaveEntry}
        className="btn-contrast flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold"
      >
        <Check className="h-4 w-4 stroke-[2.6]" />
        Добавить в дневник · +{totals.kcal} ккал
      </button>
    </div>
  );
}
