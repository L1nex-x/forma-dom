import { ArrowDown, ArrowUp, Check, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  EQUIPMENT_FILTER_LABELS,
  EQUIPMENT_FILTER_ORDER,
  type EquipmentFilter,
  EXERCISES_LIBRARY,
  getExerciseById,
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUP_ORDER,
  matchesEquipmentFilter,
} from '../../data/exercises';
import { ModalDialog } from '../../design-system/ModalDialog';
import type { CustomWorkoutTemplate, MuscleGroup } from '../../types/app';

interface CustomWorkoutModalProps {
  open: boolean;
  editingTemplate: CustomWorkoutTemplate | null;
  onClose: () => void;
  onSaved: (template: CustomWorkoutTemplate, startImmediately: boolean) => void;
  onDeleted?: (templateId: string) => void;
}

const WARMUP_OPTIONS: { id: 'upper' | 'lower' | 'full'; label: string }[] = [
  { id: 'upper', label: 'Плечи и руки' },
  { id: 'lower', label: 'Ноги и кор' },
  { id: 'full', label: 'Быстрая (3 мин)' },
];

/**
 * Конструктор пользовательского шаблона тренировки (Hevy / Strong):
 * позволяет собрать свою программу из 85 домашних упражнений и запускать в любой день.
 */
export function CustomWorkoutModal({
  open,
  editingTemplate,
  onClose,
  onSaved,
  onDeleted,
}: CustomWorkoutModalProps) {
  const { state, saveCustomWorkout, deleteCustomWorkout } = useApp();

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [warmupType, setWarmupType] = useState<'upper' | 'lower' | 'full'>('upper');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<MuscleGroup | 'all'>('all');
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentFilter>('all');

  useEffect(() => {
    if (!open) return;
    if (editingTemplate) {
      setTitle(editingTemplate.title);
      setSubtitle(editingTemplate.subtitle);
      setWarmupType(editingTemplate.warmupType);
      setSelectedIds(editingTemplate.exerciseIds);
    } else {
      setTitle('');
      setSubtitle('');
      setWarmupType('upper');
      setSelectedIds([]);
    }
    setSearch('');
    setGroupFilter('all');
    setEquipmentFilter('all');
  }, [open, editingTemplate]);

  const allExercises = useMemo(
    () => [...EXERCISES_LIBRARY, ...state.customExercises],
    [state.customExercises],
  );

  const filteredExercises = useMemo(() => {
    if (!open) return [];
    const q = search.trim().toLowerCase();
    return allExercises.filter((ex) => {
      if (groupFilter !== 'all' && ex.muscleGroup !== groupFilter) return false;
      if (!matchesEquipmentFilter(ex, equipmentFilter)) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q) ||
        MUSCLE_GROUP_LABELS[ex.muscleGroup].toLowerCase().includes(q)
      );
    });
  }, [open, allExercises, groupFilter, equipmentFilter, search]);

  const toggleExercise = (exId: string) => {
    setSelectedIds((prev) =>
      prev.includes(exId) ? prev.filter((id) => id !== exId) : [...prev, exId],
    );
  };

  const moveExercise = (index: number, delta: -1 | 1) => {
    setSelectedIds((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleSave = (startImmediately: boolean) => {
    if (selectedIds.length === 0) return;
    const saved = saveCustomWorkout({
      id: editingTemplate?.id,
      title: title.trim() || `Своя тренировка (${selectedIds.length})`,
      subtitle: subtitle.trim() || `${selectedIds.length} упр. · своя сборка`,
      warmupType,
      exerciseIds: selectedIds,
    });
    onSaved(saved, startImmediately);
    onClose();
  };

  const handleDelete = () => {
    if (!editingTemplate) return;
    deleteCustomWorkout(editingTemplate.id);
    onDeleted?.(editingTemplate.id);
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingTemplate ? 'Изменить шаблон' : 'Собрать тренировку'}
      subtitle={`Выбрано: ${selectedIds.length} из ${allExercises.length} упражнений`}
    >
      {() => (
        <div className="space-y-4">
          {/* Название и тип разминки */}
          <div className="space-y-2.5">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Название, напр. Руки + Плечи дома"
              className="min-h-11 w-full rounded-2xl bg-surface-raised px-3.5 text-sm font-bold text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
            />
            <div className="grid grid-cols-3 gap-1.5">
              {WARMUP_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setWarmupType(opt.id)}
                  className={`min-h-9 rounded-xl text-[11px] font-bold ${
                    warmupType === opt.id
                      ? 'btn-primary bg-accent text-accent-on'
                      : 'btn-subtle bg-surface-raised text-ink-muted'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Выбранные упражнения с сортировкой ↑/↓ */}
          {selectedIds.length > 0 && (
            <section className="space-y-1.5 rounded-2xl bg-surface-raised/65 p-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-extrabold text-ink">
                  Порядок в тренировке ({selectedIds.length})
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-[11px] font-bold text-ink-subtle hover:text-terracotta"
                >
                  Очистить
                </button>
              </div>
              <ul className="divide-y divide-line">
                {selectedIds.map((exId, idx) => {
                  const ex = getExerciseById(exId, state.customExercises);
                  if (!ex) return null;
                  return (
                    <li key={exId} className="flex items-center justify-between gap-2 py-1.5">
                      <div className="min-w-0 flex-1">
                        <span className="mr-1.5 font-mono text-[11px] font-extrabold text-accent-bright">
                          {idx + 1}.
                        </span>
                        <span className="truncate text-xs font-bold text-ink">{ex.name}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveExercise(idx, -1)}
                          disabled={idx === 0}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted disabled:opacity-30"
                          aria-label="Выше"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveExercise(idx, 1)}
                          disabled={idx === selectedIds.length - 1}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted disabled:opacity-30"
                          aria-label="Ниже"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleExercise(exId)}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-ink-subtle hover:text-terracotta"
                          aria-label="Убрать"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Поиск и фильтры по базе 85 упражнений */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Найти упражнение из ${allExercises.length}...`}
                className="min-h-10 w-full rounded-xl bg-surface-raised py-2 pr-3 pl-9 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setGroupFilter('all')}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                  groupFilter === 'all'
                    ? 'bg-accent text-accent-on'
                    : 'bg-surface-raised text-ink-muted'
                }`}
              >
                Все
              </button>
              {MUSCLE_GROUP_ORDER.map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => setGroupFilter(group)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                    groupFilter === group
                      ? 'bg-accent text-accent-on'
                      : 'bg-surface-raised text-ink-muted'
                  }`}
                >
                  {MUSCLE_GROUP_LABELS[group]}
                </button>
              ))}
            </div>

            <div className="no-scrollbar flex gap-1 overflow-x-auto pb-0.5">
              {EQUIPMENT_FILTER_ORDER.map((eq) => (
                <button
                  key={eq}
                  type="button"
                  onClick={() => setEquipmentFilter(eq)}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-bold ${
                    equipmentFilter === eq
                      ? 'bg-accent-soft text-accent-bright'
                      : 'bg-surface-raised/60 text-ink-subtle'
                  }`}
                >
                  {EQUIPMENT_FILTER_LABELS[eq]}
                </button>
              ))}
            </div>
          </div>

          {/* Список упражнений для выбора */}
          <div className="max-h-56 divide-y divide-line overflow-y-auto rounded-2xl border border-line bg-surface-raised/35 px-3">
            {filteredExercises.slice(0, 45).map((ex) => {
              const picked = selectedIds.includes(ex.id);
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => toggleExercise(ex.id)}
                  className="flex w-full items-center justify-between gap-2.5 py-2.5 text-left"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-ink">{ex.name}</p>
                    <p className="truncate text-[10.5px] text-ink-subtle">
                      {MUSCLE_GROUP_LABELS[ex.muscleGroup]} · {ex.equipment} · {ex.sets}×
                      {ex.repsLabel}
                    </p>
                  </div>
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                      picked ? 'bg-accent text-accent-on' : 'bg-surface text-ink-muted'
                    }`}
                  >
                    {picked ? (
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Действия сохранения / запуска */}
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => handleSave(false)}
                className="btn-subtle min-h-11 rounded-2xl bg-surface-raised px-3 text-xs font-extrabold text-ink disabled:opacity-40"
              >
                Сохранить шаблон
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => handleSave(true)}
                className="btn-primary min-h-11 rounded-2xl bg-accent px-3 text-xs font-extrabold text-accent-on disabled:opacity-40"
              >
                Сохранить и начать
              </button>
            </div>

            {editingTemplate && (
              <button
                type="button"
                onClick={handleDelete}
                className="btn-subtle flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-terracotta-soft text-xs font-bold text-terracotta"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Удалить шаблон
              </button>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
