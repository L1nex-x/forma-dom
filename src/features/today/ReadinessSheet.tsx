import { Activity, Droplets, Dumbbell, Moon, ShieldCheck } from 'lucide-react';
import { ActivityRings } from '../../design-system/ActivityRings';
import { ModalDialog } from '../../design-system/ModalDialog';
import type { DailyReadinessReport, ReadinessFactor } from '../../utils/readinessEngine';

interface ReadinessSheetProps {
  open: boolean;
  report: DailyReadinessReport;
  onClose: () => void;
}

const FACTOR_ICONS: Record<ReadinessFactor['id'], typeof Moon> = {
  sleep: Moon,
  load: Dumbbell,
  mode: ShieldCheck,
  hydration: Droplets,
};

const TIER_RING_COLOR: Record<DailyReadinessReport['tier'], string> = {
  peak: 'var(--sage)',
  steady: 'var(--accent)',
  gentle: 'var(--pause)',
  recover: 'var(--water)',
};

const TIER_BADGE_CLS: Record<DailyReadinessReport['tier'], string> = {
  peak: 'bg-sage-soft text-sage',
  steady: 'bg-accent-soft text-accent-bright',
  gentle: 'bg-pause-soft text-pause-bright',
  recover: 'bg-water-soft text-water-bright',
};

/**
 * Компактная шторка расшифровки индекса готовности дня:
 * 3–4 реальных фактора с их вкладом и 1-строчный конкретный совет.
 */
export function ReadinessSheet({ open, report, onClose }: ReadinessSheetProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Готовность дня"
      subtitle="На основе сна, тяжести тренировок и восстановления"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-4 rounded-3xl bg-surface-raised/70 p-4">
          <ActivityRings
            size={76}
            strokeWidth={7}
            gap={3}
            ariaLabel={`Индекс готовности ${report.score} из 100`}
            rings={[
              {
                id: 'readiness',
                progress: report.score / 100,
                color: TIER_RING_COLOR[report.tier],
              },
            ]}
            center={
              <span className="font-mono text-xl font-extrabold text-ink tabular-nums">
                {report.score}
              </span>
            }
          />
          <div className="min-w-0 flex-1">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                TIER_BADGE_CLS[report.tier]
              }`}
            >
              <Activity className="h-3 w-3" />
              {report.statusLabel}
            </span>
            <p className="mt-2 text-xs leading-snug font-medium text-ink">{report.advice}</p>
          </div>
        </div>

        <ul className="divide-y divide-line border-y border-line">
          {report.factors.map((factor) => {
            const Icon = FACTOR_ICONS[factor.id];
            const deltaText =
              factor.delta > 0 ? `+${factor.delta}` : factor.delta < 0 ? `${factor.delta}` : '0';
            return (
              <li
                key={factor.id}
                className="flex items-center justify-between gap-2.5 py-3 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                      factor.tone === 'good'
                        ? 'bg-sage-soft text-sage'
                        : factor.tone === 'caution'
                          ? 'bg-water-soft text-water-bright'
                          : 'bg-surface-raised text-ink-muted'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-ink">{factor.label}</p>
                    <p className="truncate text-[11px] text-ink-muted">{factor.valueLabel}</p>
                  </div>
                </div>
                <span
                  className={`shrink-0 font-mono text-xs font-extrabold tabular-nums ${
                    factor.delta > 0
                      ? 'text-sage'
                      : factor.delta < 0
                        ? 'text-water-bright'
                        : 'text-ink-subtle'
                  }`}
                >
                  {deltaText}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </ModalDialog>
  );
}
