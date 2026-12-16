import { HeartPulse, ShieldCheck, Sparkles } from 'lucide-react';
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
      subtitle={isActive ? 'Возврат к тренировкам' : 'Режим восстановления'}
    >
      {isActive ? (
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-2xl bg-sage-soft p-3.5">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-sage" />
            <p className="text-xs leading-relaxed text-ink">
              Серия сохранена. Рекомендуется начать с 2 тренировок плавного возврата (50–60%
              объёма).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onResumeWithRampUp();
              onClose();
            }}
            className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-sm font-extrabold text-accent-on"
          >
            Плавный возврат к нагрузкам
          </button>
          <button
            type="button"
            onClick={() => {
              onResumeNormal();
              onClose();
            }}
            className="btn-subtle flex min-h-11 w-full items-center justify-center rounded-2xl bg-surface-raised px-4 text-xs font-bold text-ink"
          >
            В обычный режим сразу
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          <div className="flex items-start gap-3 rounded-2xl bg-pause-soft p-3.5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-pause-bright" />
            <div className="space-y-1 text-xs leading-relaxed text-ink">
              <p className="font-bold">Серия недель не сгорит</p>
              <p className="text-ink-muted">
                Тренировки скроются, в календаре отметится пауза, а после возврата включится плавный
                возврат к нагрузкам.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onConfirmFreeze();
              onClose();
            }}
            className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-sm font-extrabold text-accent-on"
          >
            <HeartPulse className="h-4 w-4" />
            Включить паузу
          </button>
          <button
            type="button"
            onClick={onClose}
            className="btn-subtle flex min-h-11 w-full items-center justify-center rounded-2xl bg-surface-raised px-4 text-xs font-bold text-ink-muted hover:text-ink"
          >
            Отмена
          </button>
        </div>
      )}
    </ModalDialog>
  );
}
