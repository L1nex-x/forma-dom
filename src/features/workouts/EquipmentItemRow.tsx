import { Check, Dumbbell, Minus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { EquipmentItem } from '../../types/app';
import { EQUIPMENT_CATEGORY_LABELS } from '../../utils/programBuilder';

interface EquipmentItemRowProps {
  item: EquipmentItem;
  onUpdate: (id: string, patch: Partial<Omit<EquipmentItem, 'id'>>) => void;
  onRemove?: (id: string) => void;
  /** Компактная карточка (для вкладки «Инвентарь» в Профиле тела) или строка списка */
  variant?: 'list' | 'card';
}

function parseOptionalKg(raw: string): number | undefined {
  const parsed = Number.parseFloat(raw.replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0.5 || parsed > 300) return undefined;
  return Math.round(parsed * 10) / 10;
}

function formatKgLabel(kg: number): string {
  return String(kg).replace('.', ',');
}

/**
 * Строка снаряда с прямым встроенным редактированием веса, количества и названия
 * без удаления и повторного добавления.
 */
export function EquipmentItemRow({
  item,
  onUpdate,
  onRemove,
  variant = 'list',
}: EquipmentItemRowProps) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [weightText, setWeightText] = useState(
    item.weightKg !== undefined ? String(item.weightKg) : '',
  );
  const [isAdjustable, setIsAdjustable] = useState(Boolean(item.isAdjustable));
  const [minWeightText, setMinWeightText] = useState(
    item.minWeightKg !== undefined ? String(item.minWeightKg) : '',
  );
  const [maxWeightText, setMaxWeightText] = useState(
    item.maxWeightKg !== undefined
      ? String(item.maxWeightKg)
      : item.weightKg !== undefined
        ? String(item.weightKg)
        : '',
  );
  const [quantity, setQuantity] = useState<1 | 2>(item.quantity === 2 ? 2 : 1);

  const canEdit = item.category !== 'bodyweight';

  const openEditor = () => {
    setName(item.name);
    setWeightText(item.weightKg !== undefined ? String(item.weightKg) : '');
    setIsAdjustable(Boolean(item.isAdjustable));
    setMinWeightText(item.minWeightKg !== undefined ? String(item.minWeightKg) : '');
    setMaxWeightText(
      item.maxWeightKg !== undefined
        ? String(item.maxWeightKg)
        : item.weightKg !== undefined
          ? String(item.weightKg)
          : '',
    );
    setQuantity(item.quantity === 2 ? 2 : 1);
    setEditing(true);
  };

  const nudgeWeight = (delta: number) => {
    const current = parseOptionalKg(weightText) ?? item.weightKg ?? 0;
    const next = Math.max(0.5, Math.min(300, Math.round((current + delta) * 10) / 10));
    setWeightText(String(next));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;

    if (isAdjustable) {
      const parsedMax = parseOptionalKg(maxWeightText) ?? parseOptionalKg(weightText);
      const rawMin = parseOptionalKg(minWeightText);
      const parsedMin =
        rawMin !== undefined
          ? parsedMax !== undefined
            ? Math.min(rawMin, parsedMax)
            : rawMin
          : parsedMax !== undefined
            ? Math.max(1, Math.round(parsedMax * 0.4 * 2) / 2)
            : undefined;
      onUpdate(item.id, {
        name: cleanName,
        quantity,
        isAdjustable: true,
        weightKg: parsedMax,
        minWeightKg: parsedMin,
        maxWeightKg: parsedMax,
      });
    } else {
      const parsedWeight = parseOptionalKg(weightText);
      onUpdate(item.id, {
        name: cleanName,
        quantity,
        isAdjustable: false,
        weightKg: parsedWeight,
        minWeightKg: undefined,
        maxWeightKg: undefined,
      });
    }
    setEditing(false);
  };

  const weightBadge =
    item.isAdjustable && item.maxWeightKg
      ? `${formatKgLabel(item.minWeightKg ?? Math.max(1, Math.round(item.maxWeightKg * 0.4)))}–${formatKgLabel(item.maxWeightKg)} кг`
      : item.weightKg
        ? `${formatKgLabel(item.weightKg)} кг`
        : null;

  const wrapperCls = variant === 'card' ? 'rounded-2xl bg-surface px-3 py-2.5' : 'py-2.5';

  return (
    <div className={wrapperCls}>
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {variant === 'list' && (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-raised text-accent-bright">
              <Dumbbell className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-ink">{item.name}</p>
            <p className="mt-0.5 truncate text-[11px] text-ink-muted">
              {EQUIPMENT_CATEGORY_LABELS[item.category]}
              {variant === 'list' && weightBadge && (
                <span className="metric-inline font-bold text-ink"> · {weightBadge}</span>
              )}
              {item.quantity === 2 ? ' · пара' : variant === 'card' ? ' · 1 шт' : ''}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {variant === 'card' && weightBadge && (
            <button
              type="button"
              onClick={canEdit ? () => (editing ? setEditing(false) : openEditor()) : undefined}
              disabled={!canEdit}
              className="pressable rounded-full bg-accent-soft px-2.5 py-0.5 metric-inline text-[11px] font-semibold text-accent-bright disabled:cursor-default"
              aria-label={`Изменить вес: ${item.name}`}
            >
              {weightBadge}
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => (editing ? setEditing(false) : openEditor())}
              aria-expanded={editing}
              aria-label={`Редактировать ${item.name}`}
              className={`pressable flex h-8 w-8 items-center justify-center rounded-full ${
                editing
                  ? 'bg-accent text-accent-on'
                  : 'text-ink-subtle hover:bg-surface-raised hover:text-ink'
              }`}
            >
              {editing ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
            </button>
          )}
          {canEdit && onRemove && (
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-subtle hover:text-terracotta"
              aria-label={`Удалить ${item.name}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="animate-reveal mt-2.5 space-y-2.5 rounded-2xl border border-line bg-surface-raised/70 p-3"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Название снаряда"
            aria-label="Название снаряда"
            className="min-h-9 w-full rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />

          {!isAdjustable ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => nudgeWeight(-0.5)}
                aria-label="Уменьшить вес на 0,5 кг"
                className="btn-secondary flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <label className="flex min-h-9 min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 metric-inline text-xs text-ink-subtle">
                <input
                  type="text"
                  inputMode="decimal"
                  value={weightText}
                  onChange={(e) => setWeightText(e.target.value)}
                  placeholder="Вес (напр. 4.5)"
                  aria-label="Вес снаряда в кг"
                  className="w-full min-w-0 flex-1 bg-transparent font-semibold text-ink placeholder:text-ink-subtle focus:outline-none"
                />
                <span className="shrink-0">кг</span>
              </label>
              <button
                type="button"
                onClick={() => nudgeWeight(0.5)}
                aria-label="Увеличить вес на 0,5 кг"
                className="btn-secondary flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <label className="flex min-h-9 min-w-0 items-center gap-1 rounded-xl border border-line bg-surface px-2.5 metric-inline text-xs text-ink-subtle">
                <input
                  type="text"
                  inputMode="decimal"
                  value={minWeightText}
                  onChange={(e) => setMinWeightText(e.target.value)}
                  placeholder="Мин."
                  aria-label="Минимальный вес в кг"
                  className="w-full min-w-0 flex-1 bg-transparent font-semibold text-ink placeholder:text-ink-subtle focus:outline-none"
                />
                <span className="shrink-0">кг</span>
              </label>
              <label className="flex min-h-9 min-w-0 items-center gap-1 rounded-xl border border-line bg-surface px-2.5 metric-inline text-xs text-ink-subtle">
                <input
                  type="text"
                  inputMode="decimal"
                  value={maxWeightText}
                  onChange={(e) => setMaxWeightText(e.target.value)}
                  placeholder="Макс."
                  aria-label="Максимальный вес в кг"
                  className="w-full min-w-0 flex-1 bg-transparent font-semibold text-ink placeholder:text-ink-subtle focus:outline-none"
                />
                <span className="shrink-0">кг</span>
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
              {([1, 2] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuantity(q)}
                  className={`rounded-lg py-1 text-[11px] font-semibold ${
                    quantity === q ? 'bg-accent text-accent-on' : 'text-ink-muted'
                  }`}
                >
                  {q === 1 ? '1 шт' : 'Пара'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsAdjustable((v) => !v)}
              className={`rounded-xl text-[11px] font-semibold ${
                isAdjustable ? 'bg-accent-soft text-accent-bright' : 'bg-surface text-ink-muted'
              }`}
            >
              {isAdjustable ? 'Разборный ✓' : 'Разборный?'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="btn-outline min-h-9 rounded-full text-xs font-semibold text-ink-muted"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="btn-primary flex min-h-9 items-center justify-center gap-1 rounded-full text-xs font-semibold disabled:opacity-45"
            >
              <Check className="h-3.5 w-3.5 stroke-[2.6]" />
              Сохранить
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
