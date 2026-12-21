import { Check, Clock, Moon, RotateCcw, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import type { SleepInputMethod, SleepLog } from '../../types/app';
import {
  adjustSleepBoundary,
  clampSleepSpan,
  DEFAULT_SLEEP_TARGET_MINUTES,
  formatSleepDuration,
  getCurrentTimeHHMM,
  getSleepQualityMeta,
  getSleepStepLimits,
  minutesToTimeHHMM,
  setSleepBoundaryTime,
  snapTo5Minutes,
  timeToMinutes,
} from '../../utils/sleep';
import { SleepRadialClock } from './SleepRadialClock';
import { SleepTimeWheelPicker } from './SleepTimeWheelPicker';

interface SleepTrackerModalProps {
  open: boolean;
  currentSleep?: SleepLog | null;
  onSave: (
    bedTime: string,
    wakeTime: string,
    meta?: { targetMinutes?: number; inputMethod?: SleepInputMethod },
  ) => void;
  onClear: () => void;
  onClose: () => void;
}

/**
 * Трекер сна v6.0 — 0 системных <input type="time">:
 * — 120 Гц радиальные 24-часовые часы (Pointer Events, дуга сна через полночь);
 * — карточки «Лёг» / «Встал» с ±15 мин, «Сейчас» и собственным плавным барабаном.
 */
function normalizeInitialPair(sleep?: SleepLog | null): { bedTime: string; wakeTime: string } {
  const safe = clampSleepSpan(
    timeToMinutes(sleep?.bedTime ?? '22:45'),
    timeToMinutes(sleep?.wakeTime ?? '06:40'),
    'wake',
  );
  return {
    bedTime: minutesToTimeHHMM(safe.bedMinutes),
    wakeTime: minutesToTimeHHMM(safe.wakeMinutes),
  };
}

export function SleepTrackerModal({
  open,
  currentSleep,
  onSave,
  onClear,
  onClose,
}: SleepTrackerModalProps) {
  const { state } = useApp();
  const [bedTime, setBedTime] = useState(() => normalizeInitialPair(currentSleep).bedTime);
  const [wakeTime, setWakeTime] = useState(() => normalizeInitialPair(currentSleep).wakeTime);
  const [inputMethod, setInputMethod] = useState<SleepInputMethod>(
    currentSleep?.inputMethod ?? 'arc',
  );
  const [editingWheel, setEditingWheel] = useState<'bed' | 'wake' | null>(null);

  const targetMinutes = currentSleep?.targetMinutes ?? DEFAULT_SLEEP_TARGET_MINUTES;

  useEffect(() => {
    if (!open) return;
    const normalized = normalizeInitialPair(currentSleep);
    setBedTime(normalized.bedTime);
    setWakeTime(normalized.wakeTime);
    setInputMethod(currentSleep?.inputMethod ?? 'arc');
    setEditingWheel(null);
  }, [open, currentSleep]);

  const limits = getSleepStepLimits(bedTime, wakeTime);
  const durationMinutes = limits.durationMinutes;
  const quality = getSleepQualityMeta(durationMinutes);

  const handleSave = () => {
    onSave(bedTime, wakeTime, { targetMinutes, inputMethod });
    onClose();
  };

  const handleStep = (edge: 'bed' | 'wake', deltaMinutes: number) => {
    const res = adjustSleepBoundary(bedTime, wakeTime, edge, deltaMinutes);
    if (!res.changed) return;
    setBedTime(res.bedTime);
    setWakeTime(res.wakeTime);
    setInputMethod('quick');
  };

  const handleSetEdgeTime = (edge: 'bed' | 'wake', nextVal: string, method: SleepInputMethod) => {
    const res = setSleepBoundaryTime(bedTime, wakeTime, edge, nextVal);
    setBedTime(res.bedTime);
    setWakeTime(res.wakeTime);
    setInputMethod(method);
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Сон за сегодня"
      subtitle="Потяни Луну, Солнце или всю дугу"
    >
      {() => (
        <div className="space-y-4 pb-1">
          {/* Радиальные 120 Гц часы */}
          <div className="surface-card rounded-[24px] px-3 pt-3 pb-3.5">
            <SleepRadialClock
              bedTime={bedTime}
              wakeTime={wakeTime}
              targetMinutes={targetMinutes}
              vibrationEnabled={state.vibrationEnabled}
              onChange={(nextBed, nextWake) => {
                setBedTime(nextBed);
                setWakeTime(nextWake);
                setInputMethod('arc');
              }}
            />
            <p className="mt-1.5 text-center text-[11.5px] leading-snug text-ink-muted">
              {quality.hint}
            </p>
          </div>

          {/* Собственный барабан выбора времени (открывается по нажатию на время) */}
          {editingWheel === 'bed' ? (
            <SleepTimeWheelPicker
              label="Во сколько лёг спать"
              value={bedTime}
              edge="bed"
              otherTime={wakeTime}
              vibrationEnabled={state.vibrationEnabled}
              onConfirm={(val) => {
                handleSetEdgeTime('bed', val, 'wheel');
                setEditingWheel(null);
              }}
              onCancel={() => setEditingWheel(null)}
            />
          ) : editingWheel === 'wake' ? (
            <SleepTimeWheelPicker
              label="Во сколько проснулся"
              value={wakeTime}
              edge="wake"
              otherTime={bedTime}
              vibrationEnabled={state.vibrationEnabled}
              onConfirm={(val) => {
                handleSetEdgeTime('wake', val, 'wheel');
                setEditingWheel(null);
              }}
              onCancel={() => setEditingWheel(null)}
            />
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {/* Карточка «Лёг» */}
              <div className="surface-card space-y-2.5 rounded-[20px] p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                    <Moon className="h-3.5 w-3.5 text-sleep-bright" />
                    Лёг
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleSetEdgeTime(
                        'bed',
                        minutesToTimeHHMM(snapTo5Minutes(timeToMinutes(getCurrentTimeHHMM()))),
                        'quick',
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-surface-raised px-2 py-0.5 text-[10.5px] font-medium text-ink-muted hover:text-ink"
                  >
                    <Clock className="h-2.5 w-2.5" />
                    Сейчас
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setEditingWheel('bed')}
                  aria-label="Изменить время отхода ко сну"
                  className="btn-secondary flex min-h-11 w-full items-center justify-center rounded-xl metric-display text-[22px] font-bold text-ink"
                >
                  {bedTime}
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={!limits.canBedMinus}
                    onClick={() => handleStep('bed', -15)}
                    className="btn-secondary min-h-8 rounded-lg metric-inline text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    −15м
                  </button>
                  <button
                    type="button"
                    disabled={!limits.canBedPlus}
                    onClick={() => handleStep('bed', 15)}
                    className="btn-secondary min-h-8 rounded-lg metric-inline text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    +15м
                  </button>
                </div>
              </div>

              {/* Карточка «Встал» */}
              <div className="surface-card space-y-2.5 rounded-[20px] p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                    <Sun className="h-3.5 w-3.5 text-accent-bright" />
                    Встал
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleSetEdgeTime(
                        'wake',
                        minutesToTimeHHMM(snapTo5Minutes(timeToMinutes(getCurrentTimeHHMM()))),
                        'quick',
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-surface-raised px-2 py-0.5 text-[10.5px] font-medium text-ink-muted hover:text-ink"
                  >
                    <Clock className="h-2.5 w-2.5" />
                    Сейчас
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setEditingWheel('wake')}
                  aria-label="Изменить время пробуждения"
                  className="btn-secondary flex min-h-11 w-full items-center justify-center rounded-xl metric-display text-[22px] font-bold text-ink"
                >
                  {wakeTime}
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={!limits.canWakeMinus}
                    onClick={() => handleStep('wake', -15)}
                    className="btn-secondary min-h-8 rounded-lg metric-inline text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    −15м
                  </button>
                  <button
                    type="button"
                    disabled={!limits.canWakePlus}
                    onClick={() => handleStep('wake', 15)}
                    className="btn-secondary min-h-8 rounded-lg metric-inline text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    +15м
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Кнопки сохранения и сброса */}
          <div className="flex items-center gap-2 pt-0.5">
            {currentSleep && (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  onClose();
                }}
                className="btn-secondary flex min-h-12 shrink-0 items-center justify-center rounded-2xl px-3.5 text-ink-muted hover:text-terracotta"
                aria-label="Сбросить запись сна"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              className="btn-contrast flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold"
            >
              <Check className="h-4 w-4 stroke-[2.75]" />
              Сохранить · {formatSleepDuration(durationMinutes, true)}
            </button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
