import { Check, Pill, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  getSupplementColorMeta,
  SUPPLEMENT_COLOR_OPTIONS,
  SUPPLEMENT_TIMING_LABELS,
} from '../../data/supplements';
import { ModalDialog } from '../../design-system/ModalDialog';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import type { SupplementColor, SupplementTiming } from '../../types/app';

interface SupplementsCatalogModalProps {
  open: boolean;
  onClose: () => void;
}

const TIMING_OPTIONS: SupplementTiming[] = ['morning', 'day', 'evening', 'any'];

/**
 * Шторка настройки ежедневных добавок (v4.2):
 * — встроенный каталог популярных добавок (Креатин, Витамин D3, Омега-3, Магний и др.);
 * — быстрая форма добавления своей добавки с дозировкой, временем приёма и цветовым маркером.
 */
export function SupplementsCatalogModal({ open, onClose }: SupplementsCatalogModalProps) {
  const { state, toggleSupplementEnabled, addCustomSupplement, removeCustomSupplement } = useApp();

  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [timing, setTiming] = useState<SupplementTiming>('morning');
  const [color, setColor] = useState<SupplementColor>('sage');

  const enabledCount = state.supplements.filter((s) => s.enabled).length;

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addCustomSupplement({
      name: name.trim(),
      dose: dose.trim() || '1 порц.',
      timing,
      color,
    });
    setName('');
    setDose('');
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Ежедневные добавки"
      subtitle={`Активно в чек-листе: ${enabledCount}`}
    >
      {() => (
        <div className="space-y-4 pb-1">
          {/* Каталог встроенных и пользовательских добавок */}
          <section className="divide-y divide-line rounded-[22px] bg-surface-raised/65 px-3.5">
            {state.supplements.map((item) => {
              const colorMeta = getSupplementColorMeta(item.color);
              return (
                <div key={item.id} className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${colorMeta.softClass}`}
                    >
                      <Pill className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-ink">{item.name}</p>
                      <p className="truncate text-[11px] text-ink-muted">
                        <span className="font-mono font-semibold tabular-nums">{item.dose}</span>
                        {' · '}
                        {SUPPLEMENT_TIMING_LABELS[item.timing]}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {item.isCustom && (
                      <button
                        type="button"
                        onClick={() => removeCustomSupplement(item.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-ink-subtle hover:text-terracotta"
                        aria-label={`Удалить ${item.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <ToggleSwitch
                      checked={item.enabled}
                      onChange={() => toggleSupplementEnabled(item.id)}
                      label={`Включить ${item.name}`}
                    />
                  </div>
                </div>
              );
            })}
          </section>

          {/* Форма добавления своей добавки */}
          <form
            onSubmit={handleAddCustom}
            className="space-y-3 rounded-[22px] bg-surface-raised/65 p-3.5"
          >
            <p className="text-xs font-extrabold text-ink">Добавить свою добавку</p>

            <div className="grid grid-cols-5 gap-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Название (напр. Коллаген)"
                aria-label="Название добавки"
                className="col-span-3 min-h-10 rounded-xl bg-surface px-3 text-xs font-semibold text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <input
                type="text"
                value={dose}
                onChange={(e) => setDose(e.target.value)}
                placeholder="Доза (10 г)"
                aria-label="Дозировка добавки"
                className="col-span-2 min-h-10 rounded-xl bg-surface px-3 font-mono text-xs font-semibold text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            {/* Время приёма */}
            <div className="grid grid-cols-4 gap-1.5">
              {TIMING_OPTIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTiming(t)}
                  className={`rounded-xl py-1.5 text-[11px] font-bold ${
                    timing === t
                      ? 'bg-accent text-accent-on'
                      : 'bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  {t === 'any' ? 'Любое' : SUPPLEMENT_TIMING_LABELS[t]}
                </button>
              ))}
            </div>

            {/* Выбор цветового маркера */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-ink-muted">Цвет маркера</span>
              <div className="flex items-center gap-2">
                {SUPPLEMENT_COLOR_OPTIONS.map((opt) => {
                  const selected = color === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setColor(opt.id)}
                      aria-label={`Цвет ${opt.label}`}
                      aria-pressed={selected}
                      className={`flex h-7 w-7 items-center justify-center rounded-full ${opt.swatchClass} ${
                        selected ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5 stroke-[3] text-canvas" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={!name.trim()}
              className="btn-primary flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-extrabold text-accent-on disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
              Добавить в ежедневный список
            </button>
          </form>
        </div>
      )}
    </ModalDialog>
  );
}
