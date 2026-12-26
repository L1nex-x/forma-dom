import { AlertTriangle, Clock, Pill, ShieldCheck } from 'lucide-react';
import { ModalDialog } from '../../design-system/ModalDialog';
import { WaterDropIcon } from '../../design-system/WaterDropIcon';
import type { SupplementItem } from '../../types/app';
import { getSupplementProtocol } from '../../utils/supplementAdvisor';

interface SupplementProtocolSheetProps {
  item: SupplementItem | null;
  weightKg: number;
  age: number;
  onClose: () => void;
}

/**
 * Шторка «Как правильно пить» для любой активной добавки прямо с вкладки «Сегодня».
 */
export function SupplementProtocolSheet({
  item,
  weightKg,
  age,
  onClose,
}: SupplementProtocolSheetProps) {
  if (!item) return null;
  const protocol = getSupplementProtocol(item, weightKg, age);

  return (
    <ModalDialog
      open={Boolean(item)}
      onClose={onClose}
      title={protocol.name}
      subtitle={protocol.timingBadge}
    >
      {() => (
        <div className="space-y-3 pb-1">
          <div className="rounded-[20px] bg-accent-soft px-3.5 py-3">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent-bright">
              <Pill className="h-3.5 w-3.5" />
              Дозировка
            </p>
            <p className="mt-1 text-xs leading-snug font-semibold text-ink">{protocol.exactDose}</p>
          </div>

          <div className="space-y-2 rounded-[20px] bg-surface-raised/65 p-3.5 text-xs">
            <div>
              <p className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <Clock className="h-3.5 w-3.5 text-accent-bright" />
                Когда пить
              </p>
              <p className="mt-0.5 leading-snug text-ink-muted">{protocol.whenToTake}</p>
            </div>

            <div className="border-t border-line pt-2">
              <p className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <WaterDropIcon className="h-3.5 w-3.5 text-water" />С чем и как усваивается
              </p>
              <p className="mt-0.5 leading-snug text-ink-muted">{protocol.howToTake}</p>
            </div>

            <div className="border-t border-line pt-2">
              <p className="inline-flex items-center gap-1.5 font-semibold text-terracotta">
                <AlertTriangle className="h-3.5 w-3.5" />
                Чего избегать
              </p>
              <p className="mt-0.5 leading-snug text-ink-muted">{protocol.avoidMistakes}</p>
            </div>
          </div>

          {age < 18 && (
            <div className="flex items-start gap-2 rounded-2xl bg-sage-soft/65 px-3 py-2.5 text-[11px] leading-snug text-ink">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage" />
              <span>
                До 18 лет основа результата — обычная еда, вода и сон. Перед курсом любых добавок
                советуйся с родителями или врачом.
              </span>
            </div>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
