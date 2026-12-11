import { Check, Plus, RotateCcw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  DEFAULT_EYE_SAFETY,
  getAllExercises,
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUP_ORDER,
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
  const [groupFilter, setGroupFilter] = useState<MuscleGroup | 'all'>(
    currentExercise?.muscleGroup ?? 'all',
  );
  const [search, setSearch] = useState('');
  const [saveForFuture, setSaveForFuture] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Поля для своего упражнения
  const [customName, setCustomName] = useState('');
  const [customGroup, setCustomGroup] = useState<MuscleGroup>(
    currentExercise?.muscleGroup ?? 'chest',
  );
  const [customEquipment, setCustomEquipment] = useState('Свой вес');
  const [customSets, setCustomSets] = useState(3);
  const [customReps, setCustomReps] = useState(12);
  const [customIsTimed, setCustomIsTimed] = useState(false);

  const allExercises = useMemo(
    () => getAllExercises(state.customExercises),
    [state.customExercises],
  );

  const filteredExercises = useMemo(() => {
    if (!open) return [];
    const q = search.trim().toLowerCase();
    const list = allExercises.filter((ex) => {
      if (groupFilter !== 'all' && ex.muscleGroup !== groupFilter) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q) ||
        MUSCLE_GROUP_LABELS[ex.muscleGroup].toLowerCase().includes(q)
      );
    });

    // Сортируем так, чтобы текущая мышечная группа была сверху
    return list.sort((a, b) => {
      if (currentExercise) {
        const aSame = a.muscleGroup === currentExercise.muscleGroup ? 0 : 1;
        const bSame = b.muscleGroup === currentExercise.muscleGroup ? 0 : 1;
        if (aSame !== bSame) return aSame - bSame;
      }
      return a.name.localeCompare(b.name, 'ru');
    });
  }, [open, allExercises, groupFilter, search, currentExercise]);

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
      shortCue: 'Работай в чистой технике без рывков.',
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
      subtitle={currentExercise ? `Вместо: ${currentExercise.name}` : undefined}
    >
      <div className="space-y-3">
        {/* Настройка: заменить насовсем или только сегодня */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-raised/70 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">Запомнить замену в программе</p>
            <p className="text-[11px] text-ink-subtle">
              Если выключить — замена сработает только сегодня
            </p>
          </div>
          <ToggleSwitch
            checked={saveForFuture}
            onChange={() => setSaveForFuture((v) => !v)}
            label="Запомнить замену в программе"
          />
        </div>

        {/* Вернуть исходное упражнение, если уже заменено */}
        {defaultExerciseId && currentExercise && defaultExerciseId !== currentExercise.id && (
          <button
            type="button"
            onClick={() => {
              onSelect(defaultExerciseId, true);
              onClose();
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface-raised px-3 py-2 text-xs font-semibold text-ink active:scale-[0.98]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Вернуть стандартное упражнение дня
          </button>
        )}

        {/* Кнопка переключения на добавление своего упражнения */}
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск упражнения или инвентаря..."
              className="min-h-10 w-full rounded-xl border border-line bg-surface-raised py-2 pr-3 pl-9 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className={`flex min-h-10 shrink-0 items-center gap-1 rounded-xl border px-3 text-xs font-semibold transition-transform duration-100 active:scale-[0.97] ${
              showCreateForm
                ? 'border-accent bg-accent-soft text-accent-bright'
                : 'border-line-strong bg-surface-raised text-ink'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Своё
          </button>
        </div>

        {/* Форма добавления пользовательского упражнения */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateCustom}
            className="space-y-2.5 rounded-2xl border border-accent/40 bg-accent-soft/45 p-3"
          >
            <p className="text-xs font-bold text-ink">Новое упражнение</p>
            <input
              type="text"
              required
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Название (например, Отжимания на кулаках)"
              className="min-h-10 w-full rounded-xl border border-line bg-surface px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={customGroup}
                onChange={(e) => setCustomGroup(e.target.value as MuscleGroup)}
                className="min-h-10 rounded-xl border border-line bg-surface px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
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
                className="min-h-10 rounded-xl border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] text-ink-muted">
                Подходы
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={customSets}
                  onChange={(e) => setCustomSets(Number(e.target.value) || 3)}
                  className="mt-1 min-h-9 w-full rounded-xl border border-line bg-surface px-2.5 font-mono text-xs text-ink"
                />
              </label>
              <label className="text-[11px] text-ink-muted">
                {customIsTimed ? 'Секунды' : 'Повторы'}
                <input
                  type="number"
                  min={4}
                  max={120}
                  value={customReps}
                  onChange={(e) => setCustomReps(Number(e.target.value) || 12)}
                  className="mt-1 min-h-9 w-full rounded-xl border border-line bg-surface px-2.5 font-mono text-xs text-ink"
                />
              </label>
              <div className="flex flex-col justify-end">
                <button
                  type="button"
                  onClick={() => setCustomIsTimed((v) => !v)}
                  className={`min-h-9 rounded-xl border px-2 text-[11px] font-semibold ${
                    customIsTimed
                      ? 'border-sage bg-sage-soft text-sage'
                      : 'border-line bg-surface text-ink-muted'
                  }`}
                >
                  {customIsTimed ? 'На время' : 'Повторы'}
                </button>
              </div>
            </div>
            <button
              type="submit"
              className="flex min-h-10 w-full items-center justify-center rounded-xl bg-accent px-3 text-xs font-bold text-accent-on active:scale-[0.98]"
            >
              Создать и поставить в тренировку
            </button>
          </form>
        )}

        {/* Фильтр по мышечной группе */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setGroupFilter('all')}
            className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
              groupFilter === 'all'
                ? 'border-accent bg-accent-soft text-accent-bright'
                : 'border-line bg-surface-raised text-ink-muted'
            }`}
          >
            Все ({allExercises.length})
          </button>
          {MUSCLE_GROUP_ORDER.map((group) => (
            <button
              key={group}
              type="button"
              onClick={() => setGroupFilter(group)}
              className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                groupFilter === group
                  ? 'border-accent bg-accent-soft text-accent-bright'
                  : 'border-line bg-surface-raised text-ink-muted'
              }`}
            >
              {MUSCLE_GROUP_LABELS[group]}
            </button>
          ))}
        </div>

        {/* Список упражнений */}
        <div className="space-y-2">
          {filteredExercises.map((ex) => {
            const isSelected = currentExercise?.id === ex.id;
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => {
                  onSelect(ex.id, saveForFuture);
                  onClose();
                }}
                className={`flex w-full items-start justify-between gap-2.5 rounded-xl border p-3 text-left transition-transform duration-100 active:scale-[0.99] ${
                  isSelected
                    ? 'border-accent/55 bg-accent-soft'
                    : 'border-line bg-surface-raised/50 hover:border-line-strong'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-ghost px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                      {MUSCLE_GROUP_LABELS[ex.muscleGroup]}
                    </span>
                    <span className="text-[11px] text-ink-subtle">{ex.equipment}</span>
                    {ex.isCustom && (
                      <span className="rounded bg-steel-soft px-1.5 py-0.5 text-[10px] font-semibold text-steel">
                        Своё
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm leading-snug font-semibold text-ink">{ex.name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                    {ex.sets} × {ex.repsLabel} · отдых {ex.restSeconds}с
                  </p>
                </div>
                {isSelected && (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-on">
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  </span>
                )}
              </button>
            );
          })}

          {filteredExercises.length === 0 && (
            <p className="py-6 text-center text-xs text-ink-muted">
              Ничего не нашлось — попробуй сбросить фильтр или создай своё упражнение.
            </p>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
