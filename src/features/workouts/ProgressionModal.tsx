import { Check, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PROGRESSION_STAGES } from '../../data/workouts';
import { ModalDialog } from '../../design-system/ModalDialog';

interface ProgressionModalProps {
  open: boolean;
  onClose: () => void;
}

export function ProgressionModal({ open, onClose }: ProgressionModalProps) {
  const { state, setProgressionStage } = useApp();

  return (
    <ModalDialog open={open} onClose={onClose} title="Ступени прогрессии">
      {() => (
        <div className="space-y-2.5">
          {PROGRESSION_STAGES.map((stage) => {
            const isCurrent = state.progressionStage === stage.stage;
            return (
              <button
                key={stage.stage}
                type="button"
                onClick={() => setProgressionStage(stage.stage)}
                className={`w-full rounded-2xl p-3.5 text-left transition-transform duration-100 active:scale-[0.985] ${
                  isCurrent ? 'bg-accent-soft ring-1 ring-accent/55' : 'bg-surface-raised/65'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="metric-inline text-[11px] font-bold text-accent-bright">
                        {stage.period}
                      </span>
                      {isCurrent && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-on">
                          <Check className="h-3 w-3" /> Текущая
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-ink">{stage.title}</h3>
                  </div>
                  <TrendingUp
                    className={`h-4 w-4 shrink-0 ${isCurrent ? 'text-accent-bright' : 'text-ink-subtle'}`}
                  />
                </div>

                <p className="mt-1 text-xs leading-relaxed text-ink-muted">{stage.summary}</p>
                <ul className="mt-2 space-y-1">
                  {stage.howTo.map((line) => (
                    <li key={line} className="flex gap-2 text-xs leading-snug text-ink/90">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent-bright" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>
      )}
    </ModalDialog>
  );
}
