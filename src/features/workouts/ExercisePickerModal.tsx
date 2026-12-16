import { Check, Plus, RotateCcw, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  DEFAULT_EYE_SAFETY,
  EQUIPMENT_FILTER_LABELS,
  EQUIPMENT_FILTER_ORDER,
  type EquipmentFilter,
  getAllExercises,
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUP_ORDER,
  matchesEquipmentFilter,
} from '../../data/exercises';
import { ModalDialog } from '../../design-system/ModalDialog';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import type { DiagramKey, Exercise, MuscleGroup } from '../../types/app';

interface ExercisePickerModalProps {
  open: boolean;
  currentExercise: Exercise | null;
  defaultExerciseId: string | null;
  onClose: () => void;
  onSelect: (exerciseId: string, saveForFuture: boolean) => void;
}

const DEFAULT_DIAGRAM_BY_GROUP: Record<MuscleGroup, DiagramKey> = {
  chest: 'pushup',
  back: 'barbell-row',
  shoulders: 'lateral-raise',
  biceps: 'bicep-curl',
  triceps: 'narrow-pushup',
  legs: 'front-squat',
  core: 'plank',
};

export function ExercisePickerModal({
  open,
  currentExercise,
  defaultExerciseId,
  onClose,
  onSelect,
}: ExercisePickerModalProps) {
  const { state, addCustomExercise } = useApp();
  const lastExerciseRef = useRef<Exercise | null>(currentExercise);
  if (currentExercise) lastExerciseRef.current = currentExercise;
  const activeExercise = currentExercise ?? lastExerciseRef.current;

  const [groupFilter, setGroupFilter] = useState<MuscleGroup | 'all'>(
    activeExercise?.muscleGroup ?? 'all',
  );
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentFilter>('all');
  const [search, setSearch] = useState('');
  const [saveForFuture, setSaveForFuture] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [customName, setCustomName] = useState('');
  const [customGroup, setCustomGroup] = useState<MuscleGroup>(
    activeExercise?.muscleGroup ?? 'chest',
  );
  const [customEquipment, setCustomEquipment] = useState('Свой вес');
  const [customSets, setCustomSets] = useState(3);
  const [customReps, setCustomReps] = useState(12);
  const [customIsTimed, setCustomIsTimed] = useState(false);

  useEffect(() => {
    if (open && currentExercise) {
      setGroupFilter(currentExercise.muscleGroup);
      setEquipmentFilter('all');
      setCustomGroup(currentExercise.muscleGroup);
      setSearch('');
      setShowCreateForm(false);
    }
  }, [open, currentExercise]);

  const allExercises = useMemo(
    () => getAllExercises(state.customExercises),
    [state.customExercises],
  );

  const filteredExercises = useMemo(() => {
    if (!open) return [];
    const q = search.trim().toLowerCase();
    const list = allExercises.filter((ex) => {
      if (groupFilter !== 'all' && ex.muscleGroup !== groupFilter) return false;
      if (!matchesEquipmentFilter(ex, equipmentFilter)) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q) ||
        ex.shortCue.toLowerCase().includes(q) ||
        MUSCLE_GROUP_LABELS[ex.muscleGroup].toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (activeExercise) {
        const aSame = a.muscleGroup === activeExercise.muscleGroup ? 0 : 1;
        const bSame = b.muscleGroup === activeExercise.muscleGroup ? 0 : 1;
        if (aSame !== bSame) return aSame - bSame;
      }
      return a.name.localeCompare(b.name, 'ru');
    });
  }, [open, allExercises, groupFilter, equipmentFilter, search, activeExercise]);

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (!trimmed) return;

    const created = addCustomExercise({
      name: trimmed,
      muscleGroup: customGroup,
      equipment: customEquipment.trim() || 'Свой вес',
      defaultLoad: customEquipment.trim() || 'Свой вес',
      loadOptions: [customEquipment.trim() || 'Свой вес', 'Темп 3с', 'Рюкзак +4 кг'],
      sets: Math.max(1, Math.min(6, customSets)),
      repsLabel: customIsTimed
        ? `${customReps} сек`
        : `${Math.max(4, customReps - 2)}–${customReps}`,
      defaultReps: Math.max(4, customReps),
      isTimed: customIsTimed,
      restSeconds: 75,
      diagram: DEFAULT_DIAGRAM_BY_GROUP[customGroup],
      shortCue: 'Подконтрольно, без рывков.',
      technique: {
        steps: ['Выполняй подконтрольно в полной комфортной амплитуде.'],
        mistakes: ['Рывки и задержка дыхания.'],
        breathing: 'Выдох на усилии → вдох на возврате.',
        eyeSafety: DEFAULT_EYE_SAFETY,
      },
    });

    setCustomName('');
    setShowCreateForm(false);
    onSelect(created.id, saveForFuture);
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Заменить упражнение"
      subtitle={
        activeExercise
          ? `${activeExercise.name} · база ${allExercises.length}`
          : `База ${allExercises.length}`
      }
    >
      {() => (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-raised/65 px-3.5 py-2.5">
            <p className="text-xs font-bold text-ink">Запомнить в программе</p>
            <ToggleSwitch
              checked={saveForFuture}
              onChange={() => setSaveForFuture((v) => !v)}
              label="Запомнить замену в программе"
            />
          </div>

          {defaultExerciseId && activeExercise && defaultExerciseId !== activeExercise.id && (
            <button
              type="button"
              onClick={() => {
                onSelect(defaultExerciseId, true);
                onClose();
              }}
              className="btn-subtle flex w-full items-center justify-center gap-1.5 rounded-2xl bg-surface-raised px-3 py-2.5 text-xs font-bold text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Вернуть стандартное
            </button>
          )}

          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Поиск среди ${allExercises.length} упражнений...`}
                className="min-h-10 w-full rounded-xl bg-surface-raised py-2 pr-3 pl-9 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className={`btn-subtle flex min-h-10 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-bold ${
                showCreateForm ? 'bg-accent text-accent-on' : 'bg-surface-raised text-ink'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              Своё
            </button>
          </div>

          {showCreateForm && (
            <form
              onSubmit={handleCreateCustom}
              className="animate-reveal space-y-2.5 rounded-2xl bg-surface-raised/70 p-3.5"
            >
              <p className="text-xs font-semibold text-ink">Новое упражнение</p>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Название..."
                className="min-h-10 w-full rounded-xl bg-surface px-3 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={customGroup}
                  onChange={(e) => setCustomGroup(e.target.value as MuscleGroup)}
                  className="min-h-10 rounded-xl bg-surface px-2.5 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                >
                  {MUSCLE_GROUP_ORDER.map((g) => (
                    <option key={g} value={g}>
                      {MUSCLE_GROUP_LABELS[g]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={customEquipment}
                  onChange={(e) => setCustomEquipment(e.target.value)}
                  placeholder="Инвентарь"
                  className="min-h-10 rounded-xl bg-surface px-2.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="text-[11px] font-semibold text-ink-muted">
                  Подходы
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={customSets}
                    onChange={(e) => setCustomSets(Number(e.target.value) || 3)}
                    className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 metric-inline text-xs text-ink"
                  />
                </label>
                <label className="text-[11px] font-semibold text-ink-muted">
                  {customIsTimed ? 'Секунды' : 'Повторы'}
                  <input
                    type="number"
                    min={4}
                    max={120}
                    value={customReps}
                    onChange={(e) => setCustomReps(Number(e.target.value) || 12)}
                    className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 metric-inline text-xs text-ink"
                  />
                </label>
                <div className="flex flex-col justify-end">
                  <button
                    type="button"
                    onClick={() => setCustomIsTimed((v) => !v)}
                    className={`min-h-9 rounded-xl px-2 text-[11px] font-bold ${
                      customIsTimed ? 'bg-sage-soft text-sage' : 'bg-surface text-ink-muted'
                    }`}
                  >
                    {customIsTimed ? 'Время' : 'Повторы'}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                className="btn-primary flex min-h-10 w-full items-center justify-center rounded-xl bg-accent px-3 text-xs font-semibold text-accent-on"
              >
                Создать и выбрать
              </button>
            </form>
          )}

          {/* Фильтр по мышечной группе */}
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setGroupFilter('all')}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${
                groupFilter === 'all'
                  ? 'bg-accent text-accent-on'
                  : 'bg-surface-raised text-ink-muted'
              }`}
            >
              Все · {allExercises.length}
            </button>
            {MUSCLE_GROUP_ORDER.map((group) => (
              <button
                key={group}
                type="button"
                onClick={() => setGroupFilter(group)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${
                  groupFilter === group
                    ? 'bg-accent text-accent-on'
                    : 'bg-surface-raised text-ink-muted'
                }`}
              >
                {MUSCLE_GROUP_LABELS[group]}
              </button>
            ))}
          </div>

          {/* Фильтр по инвентарю */}
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {EQUIPMENT_FILTER_ORDER.map((eq) => {
              const active = equipmentFilter === eq;
              return (
                <button
                  key={eq}
                  type="button"
                  onClick={() => setEquipmentFilter(eq)}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    active
                      ? 'bg-accent-soft text-accent-bright ring-1 ring-accent/45'
                      : 'bg-surface-raised/65 text-ink-subtle hover:text-ink'
                  }`}
                >
                  {EQUIPMENT_FILTER_LABELS[eq]}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] font-semibold text-ink-subtle">
            <span>
              Показано:{' '}
              <strong className="metric-inline text-ink">{filteredExercises.length}</strong>
            </span>
            {(equipmentFilter !== 'all' || groupFilter !== 'all' || search.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setGroupFilter('all');
                  setEquipmentFilter('all');
                  setSearch('');
                }}
                className="font-bold text-accent-bright"
              >
                Сбросить фильтры
              </button>
            )}
          </div>

          <div className="divide-y divide-line border-y border-line">
            {filteredExercises.map((ex) => {
              const isSelected = activeExercise?.id === ex.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    onSelect(ex.id, saveForFuture);
                    onClose();
                  }}
                  className={`flex w-full items-start justify-between gap-2.5 py-3 text-left transition-transform duration-100 active:scale-[0.99] ${
                    isSelected ? '-mx-2 rounded-2xl bg-accent-soft px-2' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="font-bold text-ink-muted">
                        {MUSCLE_GROUP_LABELS[ex.muscleGroup]}
                      </span>
                      <span className="text-ink-subtle">· {ex.equipment}</span>
                      {ex.isCustom && (
                        <span className="rounded-full bg-steel-soft px-1.5 py-0.5 text-[10px] font-bold text-steel">
                          Своё
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm leading-snug font-bold text-ink">{ex.name}</p>
                    <p className="mt-0.5 metric-inline text-[11px] text-ink-subtle">
                      {ex.sets} × {ex.repsLabel} · {ex.restSeconds}с
                    </p>
                  </div>
                  {isSelected && (
                    <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-on">
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                    </span>
                  )}
                </button>
              );
            })}

            {filteredExercises.length === 0 && (
              <p className="py-6 text-center text-xs text-ink-muted">Ничего не нашлось</p>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
