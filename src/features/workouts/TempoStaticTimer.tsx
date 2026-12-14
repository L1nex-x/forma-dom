import { Check, Gauge, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { triggerHaptic } from '../../storage/native';
import { playSoftTick, playTimerDoneFeedback } from '../../utils/feedback';

interface StaticHoldTimerProps {
  targetSeconds: number;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  onApplySeconds: (seconds: number) => void;
}

/**
 * Встроенный 120 Гц таймер статики (планка, вис, стульчик и т. п.):
 * — плавная полоса прогресса через DOM ref + transform: scaleX в rAF (0 лишних ре-рендеров);
 * — отсчёт 3–2–1 мягким вибро, двойной сигнал на цели и продолжение счёта сверх цели;
 * — фактические секунды подставляются прямо в закрываемый подход.
 */
export const StaticHoldTimer = memo(function StaticHoldTimer({
  targetSeconds,
  soundEnabled,
  vibrationEnabled,
  onApplySeconds,
}: StaticHoldTimerProps) {
  const safeTarget = Math.max(10, Math.min(300, Math.round(targetSeconds)));
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [reachedTarget, setReachedTarget] = useState(false);

  const barRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startMsRef = useRef<number>(0);
  const accMsRef = useRef<number>(0);
  const lastWholeSecRef = useRef<number>(0);
  const targetFiredRef = useRef<boolean>(false);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopLoop();
  }, [stopLoop]);

  const startLoop = useCallback(() => {
    stopLoop();
    startMsRef.current = performance.now();

    const step = (now: number) => {
      const totalMs = accMsRef.current + (now - startMsRef.current);
      const ratio = Math.min(1, totalMs / (safeTarget * 1000));
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${ratio})`;
      }

      const wholeSec = Math.floor(totalMs / 1000);
      if (wholeSec !== lastWholeSecRef.current) {
        lastWholeSecRef.current = wholeSec;
        setElapsedSec(wholeSec);

        const left = safeTarget - wholeSec;
        if (left >= 1 && left <= 3) {
          playSoftTick(soundEnabled, vibrationEnabled);
        } else if (left === 0 && !targetFiredRef.current) {
          targetFiredRef.current = true;
          setReachedTarget(true);
          playTimerDoneFeedback(soundEnabled, vibrationEnabled);
        }
      }

      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
  }, [safeTarget, soundEnabled, vibrationEnabled, stopLoop]);

  const handleToggle = () => {
    if (running) {
      stopLoop();
      accMsRef.current += performance.now() - startMsRef.current;
      setRunning(false);
    } else {
      setRunning(true);
      startLoop();
    }
  };

  const handleReset = () => {
    stopLoop();
    accMsRef.current = 0;
    lastWholeSecRef.current = 0;
    targetFiredRef.current = false;
    setRunning(false);
    setElapsedSec(0);
    setReachedTarget(false);
    if (barRef.current) {
      barRef.current.style.transform = 'scaleX(0)';
    }
  };

  const handleCommit = () => {
    const finalMs = running
      ? accMsRef.current + (performance.now() - startMsRef.current)
      : accMsRef.current;
    const secs = Math.max(1, Math.round(finalMs / 1000));
    handleReset();
    onApplySeconds(secs);
  };

  const overtime = Math.max(0, elapsedSec - safeTarget);

  return (
    <div className="mb-2.5 rounded-2xl bg-sage-soft/75 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Timer className="h-4 w-4 text-sage" />
          <span className="font-mono text-lg leading-none font-extrabold text-ink tabular-nums">
            {elapsedSec}с
          </span>
          <span className="font-mono text-xs font-bold text-ink-muted tabular-nums">
            / {safeTarget}с
          </span>
          {reachedTarget && (
            <span className="rounded-full bg-sage px-2 py-0.5 font-mono text-[10px] font-extrabold text-sage-on tabular-nums">
              {overtime > 0 ? `+${overtime}с` : 'Цель!'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggle}
            className="btn-primary inline-flex h-8 items-center gap-1 rounded-full bg-sage px-3 text-xs font-extrabold text-sage-on"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? 'Пауза' : elapsedSec > 0 ? 'Дальше' : 'Старт'}
          </button>

          {elapsedSec > 0 && (
            <>
              <button
                type="button"
                onClick={handleCommit}
                className="btn-subtle inline-flex h-8 items-center gap-1 rounded-full bg-surface px-2.5 text-xs font-extrabold text-sage"
                title="Записать время в текущий подход"
              >
                <Check className="h-3.5 w-3.5 stroke-[3]" />В сет
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-surface text-ink-muted hover:text-ink"
                aria-label="Сбросить секундомер"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface/80">
        <div
          ref={barRef}
          className="h-full w-full origin-left rounded-full bg-sage will-change-transform"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>
    </div>
  );
});

type TempoPresetId = '3-1-1' | '3-2-1' | '4-1-1';

const TEMPO_PRESETS: Record<
  TempoPresetId,
  { label: string; down: number; pause: number; up: number }
> = {
  '3-1-1': { label: '3–1–1', down: 3, pause: 1, up: 1 },
  '3-2-1': { label: '3–2–1', down: 3, pause: 2, up: 1 },
  '4-1-1': { label: '4–1–1', down: 4, pause: 1, up: 1 },
};

interface TempoMetronomeProps {
  defaultPreset?: TempoPresetId;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  onApplyReps: (reps: number) => void;
}

type TempoPhase = 'down' | 'pause' | 'up';

const PHASE_LABELS: Record<TempoPhase, string> = {
  down: 'Вниз',
  pause: 'Пауза',
  up: 'Вверх',
};

/**
 * 120 Гц визуальный + вибро метроном темпа (Вниз 3с → Пауза 1–2с → Вверх 1с)
 * с автоматическим счётчиком выполненных повторений.
 */
export const TempoMetronome = memo(function TempoMetronome({
  defaultPreset = '3-1-1',
  soundEnabled,
  vibrationEnabled,
  onApplyReps,
}: TempoMetronomeProps) {
  const [preset, setPreset] = useState<TempoPresetId>(defaultPreset);
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState<TempoPhase>('down');
  const [phaseSecLeft, setPhaseSecLeft] = useState<number>(TEMPO_PRESETS[defaultPreset].down);
  const [repsDone, setRepsDone] = useState(0);

  const barRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const lastPhaseKeyRef = useRef<string>('');
  const lastRepRef = useRef<number>(0);

  const cfg = TEMPO_PRESETS[preset];
  const cycleSec = cfg.down + cfg.pause + cfg.up;

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopLoop();
  }, [stopLoop]);

  const startLoop = useCallback(
    (selectedCfg: { down: number; pause: number; up: number }) => {
      stopLoop();
      startedAtRef.current = performance.now();
      lastPhaseKeyRef.current = '';
      lastRepRef.current = 0;

      const totalCycleMs = (selectedCfg.down + selectedCfg.pause + selectedCfg.up) * 1000;
      const downMs = selectedCfg.down * 1000;
      const pauseEndMs = (selectedCfg.down + selectedCfg.pause) * 1000;

      const tick = (now: number) => {
        const elapsedMs = Math.max(0, now - startedAtRef.current);
        const completedReps = Math.floor(elapsedMs / totalCycleMs);
        const inCycleMs = elapsedMs % totalCycleMs;

        let curPhase: TempoPhase = 'down';
        let phaseDurMs = downMs;
        let phasePosMs = inCycleMs;

        if (inCycleMs < downMs) {
          curPhase = 'down';
          phaseDurMs = downMs;
          phasePosMs = inCycleMs;
        } else if (inCycleMs < pauseEndMs) {
          curPhase = 'pause';
          phaseDurMs = selectedCfg.pause * 1000;
          phasePosMs = inCycleMs - downMs;
        } else {
          curPhase = 'up';
          phaseDurMs = selectedCfg.up * 1000;
          phasePosMs = inCycleMs - pauseEndMs;
        }

        if (barRef.current) {
          barRef.current.style.transform = `scaleX(${Math.min(1, phasePosMs / Math.max(1, phaseDurMs))})`;
        }

        const secLeft = Math.max(1, Math.ceil((phaseDurMs - phasePosMs) / 1000));
        const phaseKey = `${completedReps}-${curPhase}-${secLeft}`;

        if (completedReps !== lastRepRef.current) {
          lastRepRef.current = completedReps;
          setRepsDone(completedReps);
        }

        if (phaseKey !== lastPhaseKeyRef.current) {
          const prevPhase = lastPhaseKeyRef.current.split('-')[1];
          lastPhaseKeyRef.current = phaseKey;
          setPhase(curPhase);
          setPhaseSecLeft(secLeft);
          if (prevPhase !== curPhase) {
            if (curPhase === 'up') {
              triggerHaptic('medium', vibrationEnabled);
            } else {
              playSoftTick(soundEnabled, vibrationEnabled);
            }
          }
        }

        rafRef.current = window.requestAnimationFrame(tick);
      };

      rafRef.current = window.requestAnimationFrame(tick);
    },
    [soundEnabled, vibrationEnabled, stopLoop],
  );

  const handleToggle = () => {
    if (running) {
      stopLoop();
      setRunning(false);
    } else {
      setRepsDone(0);
      setPhase('down');
      setPhaseSecLeft(cfg.down);
      setRunning(true);
      startLoop(cfg);
    }
  };

  const handleSelectPreset = (next: TempoPresetId) => {
    stopLoop();
    setRunning(false);
    setPreset(next);
    setPhase('down');
    setPhaseSecLeft(TEMPO_PRESETS[next].down);
    setRepsDone(0);
    if (barRef.current) barRef.current.style.transform = 'scaleX(0)';
  };

  const handleApply = () => {
    stopLoop();
    setRunning(false);
    if (repsDone > 0) {
      onApplyReps(repsDone);
      setRepsDone(0);
      if (barRef.current) barRef.current.style.transform = 'scaleX(0)';
    }
  };

  return (
    <div className="mb-2.5 rounded-2xl bg-accent-soft/75 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Gauge className="h-3.5 w-3.5 text-accent-bright" />
          <span className="text-xs font-extrabold text-ink">
            {running ? `${PHASE_LABELS[phase]} · ${phaseSecLeft}с` : `Темп ${cfg.label}`}
          </span>
          <span className="font-mono text-[11px] font-extrabold text-accent-bright tabular-nums">
            · Повт: {repsDone}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {!running &&
            (Object.keys(TEMPO_PRESETS) as TempoPresetId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectPreset(id)}
                className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-extrabold tabular-nums ${
                  preset === id
                    ? 'bg-accent text-accent-on'
                    : 'bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                {TEMPO_PRESETS[id].label}
              </button>
            ))}

          <button
            type="button"
            onClick={handleToggle}
            className="btn-primary ml-1 inline-flex h-8 items-center gap-1 rounded-full bg-accent px-3 text-xs font-extrabold text-accent-on"
          >
            {running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {running ? 'Стоп' : 'Старт'}
          </button>

          {!running && repsDone > 0 && (
            <button
              type="button"
              onClick={handleApply}
              className="btn-subtle inline-flex h-8 items-center gap-1 rounded-full bg-surface px-2.5 text-xs font-extrabold text-sage"
            >
              <Check className="h-3.5 w-3.5 stroke-[3]" />В сет
            </button>
          )}
        </div>
      </div>

      <div className="mt-2 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface/80">
          <div
            ref={barRef}
            className={`h-full w-full origin-left rounded-full will-change-transform ${
              phase === 'up' ? 'bg-sage' : phase === 'pause' ? 'bg-water' : 'bg-accent'
            }`}
            style={{ transform: 'scaleX(0)' }}
          />
        </div>
        <span className="shrink-0 font-mono text-[10px] font-bold text-ink-subtle tabular-nums">
          цикл {cycleSec}с
        </span>
      </div>
    </div>
  );
});
