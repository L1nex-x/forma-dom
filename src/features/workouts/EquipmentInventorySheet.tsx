import { Camera, Plus, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import type { EquipmentCategory } from '../../types/app';
import { EQUIPMENT_CATEGORY_LABELS, EQUIPMENT_CATEGORY_ORDER } from '../../utils/programBuilder';
import { EquipmentCameraModal } from './EquipmentCameraModal';
import { EquipmentItemRow } from './EquipmentItemRow';

interface EquipmentInventorySheetProps {
  open: boolean;
  onClose: () => void;
  onOpenProgramGenerator?: () => void;
}

/**
 * Шторка управления домашним инвентарём («Мой инвентарь», v5.0):
 * — просмотр и удаление снарядов;
 * — добавление вручную или через умную ИИ-камеру (EquipmentCameraModal);
 * — быстрый переход к пересчёту программы тренировок строго под этот инвентарь.
 */
export function EquipmentInventorySheet({
  open,
  onClose,
  onOpenProgramGenerator,
}: EquipmentInventorySheetProps) {
  const { state, addEquipmentItem, updateEquipmentItem, removeEquipmentItem } = useApp();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraMounted, setCameraMounted] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<EquipmentCategory>('dumbbell');
  const [weightText, setWeightText] = useState('');
  const [isAdjustable, setIsAdjustable] = useState(false);
  const [maxWeightText, setMaxWeightText] = useState('');
  const [quantity, setQuantity] = useState<1 | 2>(1);

  const parseKg = (raw: string): number | undefined => {
    const v = Number.parseFloat(raw.replace(',', '.'));
    return Number.isFinite(v) && v >= 0.5 && v <= 300 ? Math.round(v * 10) / 10 : undefined;
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const w = parseKg(weightText);
    const maxW = isAdjustable ? (parseKg(maxWeightText) ?? w) : undefined;
    const minW = isAdjustable && maxW ? Math.max(1, Math.round(maxW * 0.4 * 2) / 2) : undefined;
    addEquipmentItem({
      name: name.trim(),
      category,
      weightKg: w,
      isAdjustable,
      minWeightKg: minW,
      maxWeightKg: maxW,
      quantity,
    });
    setName('');
    setWeightText('');
    setMaxWeightText('');
    setIsAdjustable(false);
    setQuantity(1);
    setFormOpen(false);
  };

  return (
    <>
      <ModalDialog
        open={open}
        onClose={onClose}
        title="Мой инвентарь"
        subtitle={`Снарядов в списке: ${state.equipmentInventory.length}`}
      >
        <div className="space-y-4">
          {/* Главные действия: ИИ-камера и ручное добавление */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setCameraMounted(true);
                setCameraOpen(true);
              }}
              className="btn-primary flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-accent px-3 text-xs font-semibold text-accent-on"
            >
              <Camera className="h-4 w-4" />
              Снять камерой
            </button>
            <button
              type="button"
              onClick={() => setFormOpen((v) => !v)}
              className="btn-subtle flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-surface-raised px-3 text-xs font-bold text-ink"
            >
              <Plus className="h-4 w-4 text-accent-bright" />
              Вручную
            </button>
          </div>

          {formOpen && (
            <form
              onSubmit={handleAddManual}
              className="animate-reveal space-y-2.5 rounded-3xl bg-surface-raised/75 p-3.5"
            >
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Например: Гантели разборные или Турник"
                className="min-h-10 w-full rounded-xl bg-surface px-3 text-xs font-semibold text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EquipmentCategory)}
                  className="min-h-10 rounded-xl bg-surface px-2.5 text-xs font-bold text-ink"
                >
                  {EQUIPMENT_CATEGORY_ORDER.map((c) => (
                    <option key={c} value={c}>
                      {EQUIPMENT_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  inputMode="decimal"
                  value={weightText}
                  onChange={(e) => setWeightText(e.target.value)}
                  placeholder="Вес, кг (если есть)"
                  className="min-h-10 rounded-xl bg-surface px-3 metric-inline text-xs text-ink placeholder:text-ink-subtle"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
                  {([1, 2] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuantity(q)}
                      className={`rounded-lg py-1.5 text-[11px] font-semibold ${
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

              {isAdjustable && (
                <input
                  type="text"
                  inputMode="decimal"
                  value={maxWeightText}
                  onChange={(e) => setMaxWeightText(e.target.value)}
                  placeholder="Макс. вес в сборе, кг"
                  className="min-h-9 w-full rounded-xl bg-surface px-3 metric-inline text-xs text-ink placeholder:text-ink-subtle"
                />
              )}

              <button
                type="submit"
                disabled={!name.trim()}
                className="btn-primary flex min-h-10 w-full items-center justify-center rounded-xl bg-accent text-xs font-semibold text-accent-on disabled:opacity-45"
              >
                Добавить снаряд
              </button>
            </form>
          )}

          {/* Список реального инвентаря с прямым редактированием веса и параметров */}
          <ul className="divide-y divide-line border-y border-line">
            {state.equipmentInventory.map((item) => (
              <li key={item.id}>
                <EquipmentItemRow
                  item={item}
                  onUpdate={updateEquipmentItem}
                  onRemove={removeEquipmentItem}
                />
              </li>
            ))}
          </ul>

          {onOpenProgramGenerator && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProgramGenerator();
              }}
              className="btn-subtle flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-accent-soft px-4 text-xs font-semibold text-accent-bright"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Подобрать программу под мой инвентарь
            </button>
          )}
        </div>
      </ModalDialog>

      {cameraMounted && (
        <EquipmentCameraModal open={cameraOpen} onClose={() => setCameraOpen(false)} />
      )}
    </>
  );
}
