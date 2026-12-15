import { Award, Check, Dumbbell, RefreshCw, Sparkles, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { getExerciseById } from '../../data/exercises';
import { ModalDialog } from '../../design-system/ModalDialog';
import type { GeneratedProgram } from '../../types/app';
import { generateAiWorkoutProgram } from '../../utils/aiProgramCoach';
import { analyzeAthleticBackground } from '../../utils/athleticBackgroundEngine';
import {
  EXPERIENCE_LEVEL_LABELS,
  FITNESS_GOAL_META,
  getLatestWeightKg,
} from '../../utils/autoNorms';
import { buildOfflineProgram } from '../../utils/programBuilder';

interface ProgramGeneratorSheetProps {
  open: boolean;
  onClose: () => void;
  onOpenInventory?: () => void;
}

/**
 * Шторка подбора персональной программы тренировок (v5.0):
 * — использует реальную цель, вес/рост/возраст, уровень и ТОЛЬКО имеющийся equipmentInventory;
 * — гибрид: ИИ-подбор (gemini-3.5-flash-lite + веб-поиск) или мгновенный офлайн-расчёт;
 * — превью дней, упражнений, сетов и рабочих весов + применение в 1 тап без потери истории.
 */
export function ProgramGeneratorSheet({
  open,
  onClose,
  onOpenInventory,
}: ProgramGeneratorSheetProps) {
  const { state, applyGeneratedProgram } = useApp();
  const [preview, setPreview] = useState<GeneratedProgram | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);

  const currentWeight = useMemo(
    () => getLatestWeightKg(state.weightEntries, state.profile.startWeightKg),
    [state.weightEntries, state.profile.startWeightKg],
  );

  const goalMeta = FITNESS_GOAL_META[state.profile.goal];
  const bg = useMemo(() => analyzeAthleticBackground(state.profile), [state.profile]);

  const handleBuildOffline = () => {
    setStatusNote(null);
    setApplied(false);
    const prog = buildOfflineProgram(
      state.profile,
      state.equipmentInventory,
      state.customExercises,
    );
    setPreview(prog);
  };

  const handleBuildAi = async () => {
    setLoadingAi(true);
    setStatusNote(null);
    setApplied(false);
    try {
      const res = await generateAiWorkoutProgram(
        state.profile,
        state.equipmentInventory,
        currentWeight,
        state.customExercises,
      );
      setPreview(res.program);
      if (res.note) setStatusNote(res.note);
    } finally {
      setLoadingAi(false);
    }
  };

  const handleApply = () => {
    if (!preview) return;
    applyGeneratedProgram(preview);
    setApplied(true);
    window.setTimeout(() => {
      setApplied(false);
      onClose();
    }, 600);
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Программа под тебя"
      subtitle="Строго под твою цель, параметры и реальный инвентарь"
    >
      <div className="space-y-4">
        {/* Сводка исходных данных */}
        <div className="rounded-3xl bg-surface-raised/70 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-extrabold text-ink">{goalMeta.label}</span>
            <span className="font-mono text-[11px] font-bold text-accent-bright tabular-nums">
              {state.profile.workoutsPerWeek} дн/нед ·{' '}
              {EXPERIENCE_LEVEL_LABELS[state.profile.experienceLevel]}
            </span>
          </div>
          <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
            {currentWeight.toFixed(1).replace('.', ',')} кг · {state.profile.heightCm} см ·{' '}
            {state.profile.age} лет
            {state.profile.age < 18 ? ' · бережная техника (<18)' : ''}
          </p>
          {bg.summaryBadge && (
            <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[10.5px] font-bold text-accent-bright">
              <Award className="h-3 w-3 shrink-0" />
              {bg.summaryBadge}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
            <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
              <Dumbbell className="h-3.5 w-3.5 text-accent-bright" />
              Снарядов: <strong className="text-ink">{state.equipmentInventory.length}</strong>
            </span>
            {onOpenInventory && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenInventory();
                }}
                className="text-[11px] font-extrabold text-accent-bright hover:underline"
              >
                Изменить инвентарь
              </button>
            )}
          </div>
        </div>

        {/* Кнопки генерации: ИИ (с веб-поиском) и офлайн */}
        <div className="grid grid-cols-1 gap-2">
          <button
            type="button"
            disabled={loadingAi}
            onClick={() => void handleBuildAi()}
            className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-xs font-extrabold text-accent-on disabled:opacity-60"
          >
            {loadingAi ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                Подбираю программу (ИИ + научные протоколы)...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Подобрать программу под меня (ИИ)
              </>
            )}
          </button>

          <button
            type="button"
            disabled={loadingAi}
            onClick={handleBuildOffline}
            className="btn-subtle flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-surface-raised px-4 text-xs font-bold text-ink"
          >
            <Zap className="h-3.5 w-3.5 text-sage" />
            Собрать мгновенно офлайн
          </button>
        </div>

        {statusNote && <p className="text-center text-[11px] text-ink-muted">{statusNote}</p>}

        {/* Превью собранного плана */}
        {preview && (
          <div className="animate-reveal space-y-3 border-t border-line pt-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-ink">
                {preview.source === 'ai' ? 'План от ИИ-тренера' : 'Персональный офлайн-план'}
              </p>
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[10.5px] font-extrabold text-accent-bright">
                {preview.days.length} дн/нед
              </span>
            </div>
            <p className="text-[11.5px] leading-snug text-ink-muted">{preview.summary}</p>

            {/* Прозрачный блок «Как учтён твой опыт» */}
            {preview.backgroundAdaptations && preview.backgroundAdaptations.length > 0 && (
              <div className="space-y-1.5 rounded-2xl bg-accent-soft/65 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-extrabold text-accent-bright">
                  <Award className="h-3.5 w-3.5 shrink-0" />
                  Как учтён твой опыт
                </p>
                <ul className="space-y-1 text-[11px] leading-snug text-ink">
                  {preview.backgroundAdaptations.map((line) => (
                    <li key={line} className="flex items-start gap-1.5">
                      <span
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                        aria-hidden="true"
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="max-h-64 space-y-2.5 overflow-y-auto pr-0.5">
              {preview.days.map((day) => (
                <div
                  key={`${day.workoutId}-${day.weekdayIndex}`}
                  className="rounded-2xl bg-surface-raised/70 p-3"
                >
                  <p className="text-xs font-extrabold text-ink">{day.title}</p>
                  <p className="text-[10.5px] text-ink-muted">{day.subtitle}</p>
                  <ul className="mt-2 space-y-1 border-t border-line pt-1.5 text-[11px]">
                    {day.exerciseIds.map((exId) => {
                      const ex = getExerciseById(exId, state.customExercises);
                      if (!ex) return null;
                      const sets = day.targetSetsMap?.[exId] ?? ex.sets;
                      const reps = day.targetRepsMap?.[exId] ?? ex.repsLabel;
                      const load = day.targetLoadMap?.[exId] ?? ex.defaultLoad;
                      return (
                        <li key={exId} className="flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate font-semibold text-ink">{ex.name}</span>
                          <span className="shrink-0 font-mono text-[10.5px] text-ink-muted tabular-nums">
                            {sets}×{reps} · {load}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleApply}
              className={`btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-extrabold ${
                applied ? 'bg-sage text-sage-on' : 'bg-accent text-accent-on'
              }`}
            >
              <Check className="h-4 w-4 stroke-[2.75]" />
              {applied ? 'Программа применена!' : 'Применить программу (история сохранится)'}
            </button>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
