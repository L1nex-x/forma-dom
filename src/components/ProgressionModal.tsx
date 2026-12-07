import { Check, TrendingUp } from 'lucide-react';
import { memo } from 'react';
import { useApp } from '../context/AppContext';
import { PROGRESSION_STAGES } from '../data/workouts';
import { ModalDialog } from './ModalDialog';

interface ProgressionModalProps {
  open: boolean;
  onClose: () => void;
}

export const ProgressionModal = memo(function ProgressionModal({
  open,
  onClose,
}: ProgressionModalProps) {
  const { state, setProgressionStage } = useApp();

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="4 ступени прогрессии дома"
      subtitle="Как расти в силе с мини-штангой и гантелью 6 кг без покупок"
    >
      <div className="space-y-3">
        <p className="rounded-xl border border-amber/25 bg-amber-soft/70 px-3.5 py-2.5 text-xs leading-relaxed text-ink">
          Отметь свою текущую ступень ниже. Переходи на следующую, когда уверенно делаешь верхнюю
          границу повторений во всех подходах без потери техники.
        </p>

        {PROGRESSION_STAGES.map((item) => {
          const isActive = state.progressionStage === item.stage;
          return (
            <button
              key={item.stage}
              type="button"
              onClick={() => setProgressionStage(item.stage)}
              className={`w-full rounded-2xl border p-4 text-left transition-transform duration-100 active:scale-[0.99] ${
                isActive ? 'border-amber bg-amber-soft/80' : 'border-white/10 bg-surface-raised'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-amber-bright' : 'text-ink-muted'}`}
                  />
                  <span className="text-sm font-bold text-ink">{item.title}</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    isActive
                      ? 'bg-amber text-[#14120E]'
                      : 'border border-white/10 bg-surface text-ink-muted'
                  }`}
                >
                  {isActive ? (
                    <>
                      <Check className="h-3 w-3" />
                      Моя ступень
                    </>
                  ) : (
                    item.period
                  )}
                </span>
              </div>

              <p className="mt-2 text-xs font-medium text-ink">{item.summary}</p>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-ink-muted">
                {item.howTo.map((tip) => (
                  <li key={tip} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>
    </ModalDialog>
  );
});
