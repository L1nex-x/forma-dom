import { BedDouble, Check, Clock, Moon, RotateCcw, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ModalDialog } from '../../design-system/ModalDialog';
import type { SleepLog } from '../../types/app';
import {
  calculateSleepMinutes,
  formatSleepDuration,
  getCurrentTimeHHMM,
  getSleepQualityMeta,
  shiftTimeHHMM,
} from '../../utils/sleep';

interface SleepTrackerModalProps {
  open: boolean;
  currentSleep?: SleepLog | null;
  onSave: (bedTime: string, wakeTime: string) => void;
  onClear: () => void;
  onClose: () => void;
}

const BED_PRESETS = ['22:30', '22:45', '23:30', '00:00'];
const WAKE_PRESETS = ['06:40', '07:15', '08:00', '09:00'];

/**
 * Трекер сна (v4.2):
 * — ввод времени отхода ко сну и пробуждения (нативный time-picker + шаги ±15 мин + пресеты + «Сейчас»);
 * — автоматический расчёт длительности через полночь и цветной индикатор качества восстановления.
 */
export function SleepTrackerModal({
  open,
  currentSleep,
  onSave,
  onClear,
  onClose,
}: SleepTrackerModalProps) {
  const [bedTime, setBedTime] = useState(currentSleep?.bedTime ?? '22:45');
  const [wakeTime, setWakeTime] = useState(currentSleep?.wakeTime ?? '06:40');

  useEffect(() => {
    if (!open) return;
    setBedTime(currentSleep?.bedTime ?? '22:45');
    setWakeTime(currentSleep?.wakeTime ?? '06:40');
  }, [open, currentSleep]);

  const durationMinutes = calculateSleepMinutes(bedTime, wakeTime);
  const quality = getSleepQualityMeta(durationMinutes);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(bedTime, wakeTime);
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Сон за сегодня"
      subtitle="Во сколько лёг и во сколько проснулся"
    >
      {() => (
        <form onSubmit={handleSave} className="space-y-4 pb-1">
          {/* Живой итог длительности и качества сна */}
          <div className="rounded-[24px] bg-surface-raised/75 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-ink-muted">
                <BedDouble className="h-4 w-4 text-sleep-bright" />
                <span className="font-mono tabular-nums">
                  {bedTime} → {wakeTime}
                </span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${quality.badgeClass}`}
              >
                {quality.label}
              </span>
            </div>

            <p className="font-mono mt-2 text-[34px] leading-none font-extrabold tracking-[-0.03em] text-ink tabular-nums">
              {formatSleepDuration(durationMinutes)}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">{quality.hint}</p>
          </div>

          {/* 1. Во сколько лёг спать */}
          <div className="space-y-2.5 rounded-[22px] bg-surface-raised/55 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sleep-bed-time"
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-ink"
              >
                <Moon className="h-4 w-4 text-sleep-bright" />
                Лёг спать
              </label>
              <button
                type="button"
                onClick={() => setBedTime(getCurrentTimeHHMM())}
                className="btn-subtle inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[11px] font-bold text-ink-muted hover:text-ink"
              >
                <Clock className="h-3 w-3 text-sleep-bright" />
                Лёг сейчас
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBedTime((t) => shiftTimeHHMM(t, -15))}
                className="btn-subtle h-11 shrink-0 rounded-2xl bg-surface px-3 font-mono text-xs font-bold text-ink"
              >
                −15м
              </button>
              <input
                id="sleep-bed-time"
                type="time"
                value={bedTime}
                onChange={(e) => {
                  if (e.target.value) setBedTime(e.target.value);
                }}
                className="h-11 min-w-0 flex-1 rounded-2xl bg-surface px-3 text-center font-mono text-lg font-extrabold text-ink tabular-nums focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <button
                type="button"
                onClick={() => setBedTime((t) => shiftTimeHHMM(t, 15))}
                className="btn-subtle h-11 shrink-0 rounded-2xl bg-surface px-3 font-mono text-xs font-bold text-ink"
              >
                +15м
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {BED_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBedTime(preset)}
                  className={`rounded-xl py-1.5 font-mono text-[11px] font-bold tabular-nums ${
                    bedTime === preset
                      ? 'bg-sleep text-sleep-on'
                      : 'bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Во сколько проснулся */}
          <div className="space-y-2.5 rounded-[22px] bg-surface-raised/55 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sleep-wake-time"
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-ink"
              >
                <Sun className="h-4 w-4 text-accent-bright" />
                Проснулся
              </label>
              <button
                type="button"
                onClick={() => setWakeTime(getCurrentTimeHHMM())}
                className="btn-subtle inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[11px] font-bold text-ink-muted hover:text-ink"
              >
                <Clock className="h-3 w-3 text-accent-bright" />
                Проснулся сейчас
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setWakeTime((t) => shiftTimeHHMM(t, -15))}
                className="btn-subtle h-11 shrink-0 rounded-2xl bg-surface px-3 font-mono text-xs font-bold text-ink"
              >
                −15м
              </button>
              <input
                id="sleep-wake-time"
                type="time"
                value={wakeTime}
                onChange={(e) => {
                  if (e.target.value) setWakeTime(e.target.value);
                }}
                className="h-11 min-w-0 flex-1 rounded-2xl bg-surface px-3 text-center font-mono text-lg font-extrabold text-ink tabular-nums focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <button
                type="button"
                onClick={() => setWakeTime((t) => shiftTimeHHMM(t, 15))}
                className="btn-subtle h-11 shrink-0 rounded-2xl bg-surface px-3 font-mono text-xs font-bold text-ink"
              >
                +15м
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {WAKE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setWakeTime(preset)}
                  className={`rounded-xl py-1.5 font-mono text-[11px] font-bold tabular-nums ${
                    wakeTime === preset
                      ? 'bg-accent text-accent-on'
                      : 'bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Кнопки сохранения и сброса */}
          <div className="flex items-center gap-2 pt-0.5">
            {currentSleep && (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  onClose();
                }}
                className="btn-subtle flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-surface-raised px-3.5 text-xs font-bold text-ink-muted hover:text-terracotta"
                aria-label="Сбросить запись сна"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
            <button
              type="submit"
              className="btn-primary flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-accent px-5 text-sm font-extrabold text-accent-on"
            >
              <Check className="h-4 w-4 stroke-[2.75]" />
              Сохранить · {formatSleepDuration(durationMinutes, true)}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
