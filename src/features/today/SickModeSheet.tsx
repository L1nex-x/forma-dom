import { HeartPulse, Leaf, ShieldCheck } from 'lucide-react';
import { ModalDialog } from '../../design-system/ModalDialog';

interface SickModeSheetProps {
  open: boolean;
  isActive: boolean;
  onClose: () => void;
  onConfirmFreeze: () => void;
  onResumeWithRampUp: () => void;
  onResumeNormal: () => void;
}

/**
 * Плавная шторка подтверждения режима «Пауза / Восстановление» (кнопка «Заморозить серию»):
 * устраняет резкую перерисовку экрана и даёт понятный, спокойный контроль.
 */
export function SickModeSheet({
  open,
  isActive,
  onClose,
  onConfirmFreeze,
  onResumeWithRampUp,
  onResumeNormal,
}: SickModeSheetProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isActive ? 'Выйти из паузы' : 'Заморозить серию'}
    >
      {isActive ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-2xl bg-sage-soft p-3.5">
            <Leaf className="h-4.5 w-4.5 shrink-0 text-sage" />
            <p className="text-xs leading-snug text-ink">
              Серия сохранена · первые 2 тренировки в облегчённом режиме (50–60%).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onResumeWithRampUp();
              onClose();
            }}
            className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold"
          >
            Плавный возврат
          </button>
          <button
            type="button"
            onClick={() => {
              onResumeNormal();
              onClose();
            }}
            className="btn-secondary flex min-h-11 w-full items-center justify-center rounded-2xl px-4 text-xs font-semibold text-ink"
          >
            Обычный режим
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          <div className="flex items-center gap-3 rounded-2xl bg-pause-soft p-3.5">
            <ShieldCheck className="h-4.5 w-4.5 shrink-0 text-pause-bright" />
            <p className="text-xs leading-snug text-ink">
              Серия не сгорит · тренировки скроются до возврата.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              onConfirmFreeze();
              onClose();
            }}
            className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold"
          >
            <HeartPulse className="h-4 w-4" />
            Включить паузу
          </button>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary flex min-h-11 w-full items-center justify-center rounded-2xl px-4 text-xs font-semibold text-ink-muted hover:text-ink"
          >
            Отмена
          </button>
        </div>
      )}
    </ModalDialog>
  );
}
