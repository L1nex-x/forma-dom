import {
  BedDouble,
  Check,
  Clock,
  Minus,
  Moon,
  Pencil,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { SegmentedControl, type SegmentOption } from '../../design-system/SegmentedControl';
import type { SleepInputMethod, SleepLog } from '../../types/app';
import {
  adjustSleepBoundary,
  clampNapMinutes,
  clampSleepSpan,
  DEFAULT_SLEEP_TARGET_MINUTES,
  formatSleepDuration,
  getCurrentTimeHHMM,
  getNapsMinutes,
  getSleepQualityMeta,
  getSleepStepLimits,
  hasMainSleepInterval,
  MAX_NAP_HOURS,
  MAX_NAP_MINUTES,
  MIN_NAP_MINUTES,
  minutesToTimeHHMM,
  NAP_QUICK_PRESETS,
  setSleepBoundaryTime,
  snapTo5Minutes,
  timeToMinutes,
} from '../../utils/sleep';
import { SleepTimeWheelPicker, type SleepTimeWheelPickerHandle } from './SleepTimeWheelPicker';

export type SleepModalMode = 'main' | 'nap';

interface SleepTrackerModalProps {
  open: boolean;
  initialMode?: SleepModalMode;
  currentSleep?: SleepLog | null;
  onSave: (
    bedTime: string,
    wakeTime: string,
    meta?: { targetMinutes?: number; inputMethod?: SleepInputMethod },
  ) => void;
  onAddNap: (durationMinutes: number) => void;
  onUpdateNap: (napId: string, durationMinutes: number) => void;
  onRemoveNap: (napId: string) => void;
  onClear: () => void;
  onClose: () => void;
}

const DURATION_QUICK_PRESETS = [
  { label: '7ч', minutes: 420 },
  { label: '7ч 30м', minutes: 450 },
  { label: '8ч', minutes: 480 },
  { label: '8ч 30м', minutes: 510 },
] as const;

function normalizeInitialPair(sleep?: SleepLog | null): { bedTime: string; wakeTime: string } {
  const hasMain = hasMainSleepInterval(sleep);
  const safe = clampSleepSpan(
    timeToMinutes(hasMain && sleep ? sleep.bedTime : '22:45'),
    timeToMinutes(hasMain && sleep ? sleep.wakeTime : '06:40'),
    'wake',
  );
  return {
    bedTime: minutesToTimeHHMM(safe.bedMinutes),
    wakeTime: minutesToTimeHHMM(safe.wakeMinutes),
  };
}

/**
 * Трекер сна v6.2 — гибридный стиль Концепта B без нативного системного time-пикера:
 * — выразительная editorial-шапка с крупной Oswald-метрикой и разбивкой ночь + досып;
 * — 120 Гц барабан-пикер «Лёг / Встал» с фокусной полосой и степперами ±5м / ±15м / «Сейчас»;
 * — режим «Поспал ещё» с быстрыми чипами, точным выбором часов/минут и списком досыпов дня.
 */
export function SleepTrackerModal({
  open,
  initialMode = 'main',
  currentSleep,
  onSave,
  onAddNap,
  onUpdateNap,
  onRemoveNap,
  onClear,
  onClose,
}: SleepTrackerModalProps) {
  const { state } = useApp();
  const [mode, setMode] = useState<SleepModalMode>(initialMode);
  const [activeEdge, setActiveEdge] = useState<'bed' | 'wake'>('bed');
  const [bedTime, setBedTime] = useState(() => normalizeInitialPair(currentSleep).bedTime);
  const [wakeTime, setWakeTime] = useState(() => normalizeInitialPair(currentSleep).wakeTime);
  const [inputMethod, setInputMethod] = useState<SleepInputMethod>('wheel');
  const [clampedHint, setClampedHint] = useState(false);

  // Состояние конструктора «Поспал ещё»
  const [napMinutes, setNapMinutes] = useState<number>(45);
  const [editingNapId, setEditingNapId] = useState<string | null>(null);

  const targetMinutes = currentSleep?.targetMinutes ?? DEFAULT_SLEEP_TARGET_MINUTES;
  const existingNaps = currentSleep?.naps ?? [];
  const existingNapsTotal = getNapsMinutes(currentSleep);
  const hasSavedMain = hasMainSleepInterval(currentSleep);
  const wasOpenRef = useRef(false);
  const wheelPickerRef = useRef<SleepTimeWheelPickerHandle | null>(null);

  // Инициализируем локальное состояние строго в момент открытия шторки,
  // чтобы добавление/правка досыпа не сбрасывали активную вкладку и черновик
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    const normalized = normalizeInitialPair(currentSleep);
    setMode(initialMode);
    setActiveEdge('bed');
    setBedTime(normalized.bedTime);
    setWakeTime(normalized.wakeTime);
    setInputMethod(currentSleep?.inputMethod === 'quick' ? 'quick' : 'wheel');
    setClampedHint(false);
    setNapMinutes(45);
    setEditingNapId(null);
  }, [open, initialMode, currentSleep]);

  const limits = getSleepStepLimits(bedTime, wakeTime);
  const mainMinutes = limits.durationMinutes;
  const combinedTotalMinutes = mainMinutes + existingNapsTotal;
  const isNapOnlyView = mode === 'nap' && !hasSavedMain;
  const displayedTotalMinutes = isNapOnlyView ? existingNapsTotal : combinedTotalMinutes;
  const qualityMeta = isNapOnlyView
    ? {
        label: existingNapsTotal > 0 ? 'Досып' : 'Без ночного сна',
        badgeClass: 'bg-sleep-soft text-sleep-bright',
      }
    : getSleepQualityMeta(displayedTotalMinutes > 0 ? displayedTotalMinutes : mainMinutes);
  const progressRatio = isNapOnlyView
    ? Math.min(1, existingNapsTotal / Math.max(1, targetMinutes))
    : Math.min(
        1,
        (displayedTotalMinutes > 0 ? displayedTotalMinutes : mainMinutes) /
          Math.max(1, targetMinutes),
      );

  const modeOptions: SegmentOption<SleepModalMode>[] = [
    { id: 'main', label: 'Ночной сон', icon: Moon },
    {
      id: 'nap',
      label: 'Поспал ещё',
      icon: BedDouble,
      badge: existingNaps.length > 0 ? existingNaps.length : undefined,
    },
  ];

  const handleStep = (deltaMinutes: number) => {
    const res = adjustSleepBoundary(bedTime, wakeTime, activeEdge, deltaMinutes);
    if (!res.changed) {
      setClampedHint(true);
      return;
    }
    setClampedHint(false);
    setBedTime(res.bedTime);
    setWakeTime(res.wakeTime);
    setInputMethod('quick');
  };

  const handleWheelChange = useCallback(
    (nextVal: string) => {
      const res = setSleepBoundaryTime(bedTime, wakeTime, activeEdge, nextVal);
      setBedTime(res.bedTime);
      setWakeTime(res.wakeTime);
      setClampedHint(res.wasClamped);
      setInputMethod('wheel');
    },
    [activeEdge, bedTime, wakeTime],
  );

  const handleSetNow = () => {
    const nowSnapped = minutesToTimeHHMM(snapTo5Minutes(timeToMinutes(getCurrentTimeHHMM())));
    const res = setSleepBoundaryTime(bedTime, wakeTime, activeEdge, nowSnapped);
    setBedTime(res.bedTime);
    setWakeTime(res.wakeTime);
    setClampedHint(res.wasClamped);
    setInputMethod('quick');
  };

  const handleApplyDurationPreset = (minutes: number) => {
    setClampedHint(false);
    if (activeEdge === 'bed') {
      const nextBed = minutesToTimeHHMM(timeToMinutes(wakeTime) - minutes);
      setBedTime(nextBed);
    } else {
      const nextWake = minutesToTimeHHMM(timeToMinutes(bedTime) + minutes);
      setWakeTime(nextWake);
    }
    setInputMethod('quick');
  };

  const handleSaveMain = () => {
    // Гарантированный flush: если пользователь нажал «Сохранить» до полной остановки инерции колеса,
    // считываем точное центральное значение прямо сейчас и сохраняем именно его.
    const flushed = wheelPickerRef.current?.flush();
    if (flushed) {
      const res = setSleepBoundaryTime(bedTime, wakeTime, activeEdge, flushed);
      onSave(res.bedTime, res.wakeTime, { targetMinutes, inputMethod });
    } else {
      onSave(bedTime, wakeTime, { targetMinutes, inputMethod });
    }
    onClose();
  };

  const napHours = Math.floor(napMinutes / 60);
  const napMins = napMinutes % 60;

  const setNapHours = (nextH: number) => {
    const clampedH = Math.max(0, Math.min(MAX_NAP_HOURS, nextH));
    const candidate = clampedH * 60 + (clampedH === MAX_NAP_HOURS ? 0 : napMins);
    setNapMinutes(clampNapMinutes(candidate < MIN_NAP_MINUTES ? 5 : candidate));
  };

  const setNapMins = (nextM: number) => {
    let h = napHours;
    let m = nextM;
    if (m >= 60) {
      h = Math.min(MAX_NAP_HOURS, h + 1);
      m = 0;
    } else if (m < 0) {
      if (h > 0) {
        h -= 1;
        m = 55;
      } else {
        m = MIN_NAP_MINUTES;
      }
    }
    const candidate = h * 60 + (h === MAX_NAP_HOURS ? 0 : m);
    setNapMinutes(clampNapMinutes(candidate));
  };

  const handleCommitNap = () => {
    if (editingNapId) {
      onUpdateNap(editingNapId, napMinutes);
      setEditingNapId(null);
      setNapMinutes(45);
      return;
    }
    onAddNap(napMinutes);
    setNapMinutes(45);
  };

  const canMinus = activeEdge === 'bed' ? limits.canBedMinus : limits.canWakeMinus;
  const canPlus = activeEdge === 'bed' ? limits.canBedPlus : limits.canWakePlus;

  return (
    <ModalDialog open={open} onClose={onClose} title="Сон">
      {() => (
        <div className="space-y-3.5 pb-1">
          {/* ==================== ВЫРАЗИТЕЛЬНАЯ EDITORIAL-ШАПКА СНА ==================== */}
          <div className="border-b border-line pb-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.07em] text-ink-muted uppercase">
                  <Moon className="h-3.5 w-3.5 text-sleep-bright" />
                  {isNapOnlyView ? 'Дневной досып' : 'Итого за сутки'}
                </p>

                <p className="metric-display mt-1 text-[44px] leading-[0.94] font-bold text-ink">
                  {isNapOnlyView
                    ? existingNapsTotal > 0
                      ? `+${formatSleepDuration(existingNapsTotal, true)}`
                      : '0м'
                    : formatSleepDuration(
                        displayedTotalMinutes > 0 ? displayedTotalMinutes : mainMinutes,
                        true,
                      )}
                </p>

                {!isNapOnlyView && existingNapsTotal > 0 ? (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-sleep-soft px-2.5 py-0.5 metric-inline text-[11.5px] font-semibold text-sleep-bright">
                    <span>{formatSleepDuration(mainMinutes, true)}</span>
                    <span className="opacity-70">+</span>
                    <span>{formatSleepDuration(existingNapsTotal, true)}</span>
                  </p>
                ) : isNapOnlyView ? (
                  <p className="mt-1.5 text-xs font-medium text-ink-muted">
                    {existingNapsTotal > 0
                      ? 'Сложится с ночным сном, когда запишешь его'
                      : 'Дневной сон прибавляется к ночному'}
                  </p>
                ) : (
                  <p className="mt-1.5 metric-inline text-xs font-medium text-ink-muted">
                    {bedTime} — {wakeTime}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1.5 pt-0.5">
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold ${qualityMeta.badgeClass}`}
                >
                  {qualityMeta.label}
                </span>
                <span className="metric-inline text-[11px] font-medium text-ink-subtle">
                  Цель {formatSleepDuration(targetMinutes, true)}
                </span>
              </div>
            </div>

            <div className="mt-4 h-[3.5px] overflow-hidden rounded-full bg-line">
              <div
                className="bar-scale-smooth h-full w-full rounded-full bg-sleep"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
            </div>
          </div>

          {/* Переключатель: Ночной сон | Поспал ещё */}
          <SegmentedControl
            options={modeOptions}
            value={mode}
            onChange={(next) => {
              setMode(next);
              setEditingNapId(null);
            }}
            ariaLabel="Режим учёта сна"
          />

          {/* ==================== РЕЖИМ 1: НОЧНОЙ СОН (120 Гц БАРАБАН + СТЕППЕРЫ) ==================== */}
          {mode === 'main' && (
            <div key="sleep-main" className="animate-reveal space-y-3">
              {/* Две тактильные карточки выбора границы: Лёг | Встал */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    wheelPickerRef.current?.flush();
                    setActiveEdge('bed');
                    setClampedHint(false);
                  }}
                  aria-pressed={activeEdge === 'bed'}
                  className={`pressable rounded-[18px] border px-3.5 py-3 text-left transition-colors duration-150 ${
                    activeEdge === 'bed'
                      ? 'border-sleep/55 bg-sleep-soft'
                      : 'surface-card border-line text-ink-muted hover:text-ink'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
                      <Moon className="h-3.5 w-3.5 text-sleep-bright" />
                      Лёг
                    </span>
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full ${
                        activeEdge === 'bed' ? 'bg-sleep' : 'bg-line-strong'
                      }`}
                    />
                  </div>
                  <p className="mt-1.5 metric-display text-[30px] leading-none font-bold text-ink">
                    {bedTime}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    wheelPickerRef.current?.flush();
                    setActiveEdge('wake');
                    setClampedHint(false);
                  }}
                  aria-pressed={activeEdge === 'wake'}
                  className={`pressable rounded-[18px] border px-3.5 py-3 text-left transition-colors duration-150 ${
                    activeEdge === 'wake'
                      ? 'border-accent/55 bg-accent-soft'
                      : 'surface-card border-line text-ink-muted hover:text-ink'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
                      <Sun className="h-3.5 w-3.5 text-accent-bright" />
                      Встал
                    </span>
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full ${
                        activeEdge === 'wake' ? 'bg-accent' : 'bg-line-strong'
                      }`}
                    />
                  </div>
                  <p className="mt-1.5 metric-display text-[30px] leading-none font-bold text-ink">
                    {wakeTime}
                  </p>
                </button>
              </div>

              {/* Обрамлённый 120 Гц барабан-пикер + ровная линейка степперов */}
              <div className="rounded-[22px] border border-line bg-canvas px-2.5 pt-2.5 pb-2.5">
                <SleepTimeWheelPicker
                  ref={wheelPickerRef}
                  value={activeEdge === 'bed' ? bedTime : wakeTime}
                  accentTone={activeEdge === 'bed' ? 'sleep' : 'accent'}
                  vibrationEnabled={state.vibrationEnabled}
                  onChange={handleWheelChange}
                />

                {clampedHint && (
                  <p className="mt-1.5 text-center text-[11px] font-medium text-ink-muted">
                    Диапазон ночного сна: 30 мин – 16 ч
                  </p>
                )}

                <div className="mt-2.5 grid grid-cols-[1fr_1fr_1.45fr_1fr_1fr] gap-1.5 border-t border-line pt-2.5">
                  <button
                    type="button"
                    disabled={!canMinus}
                    onClick={() => handleStep(-15)}
                    className="pressable min-h-9 rounded-xl border border-line bg-surface metric-inline text-[11.5px] font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    −15м
                  </button>
                  <button
                    type="button"
                    disabled={!canMinus}
                    onClick={() => handleStep(-5)}
                    className="pressable min-h-9 rounded-xl border border-line bg-surface metric-inline text-[11.5px] font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    −5м
                  </button>
                  <button
                    type="button"
                    onClick={handleSetNow}
                    className={`pressable inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border bg-surface px-1.5 text-[11.5px] font-semibold ${
                      activeEdge === 'bed'
                        ? 'border-sleep/40 text-sleep-bright'
                        : 'border-accent/40 text-accent-bright'
                    }`}
                    title="Поставить текущее время"
                  >
                    <Clock className="hidden h-3 w-3 shrink-0 min-[380px]:inline" />
                    <span className="whitespace-nowrap">Сейчас</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canPlus}
                    onClick={() => handleStep(5)}
                    className="pressable min-h-9 rounded-xl border border-line bg-surface metric-inline text-[11.5px] font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    +5м
                  </button>
                  <button
                    type="button"
                    disabled={!canPlus}
                    onClick={() => handleStep(15)}
                    className="pressable min-h-9 rounded-xl border border-line bg-surface metric-inline text-[11.5px] font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    +15м
                  </button>
                </div>
              </div>

              {/* Быстрые контурные пресеты длительности */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold tracking-[0.06em] text-ink-subtle uppercase">
                  Быстрая длительность
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {DURATION_QUICK_PRESETS.map((preset) => {
                    const active = mainMinutes === preset.minutes;
                    return (
                      <button
                        key={preset.minutes}
                        type="button"
                        onClick={() => handleApplyDurationPreset(preset.minutes)}
                        className={`pressable min-h-10 rounded-full font-display text-[14px] font-semibold tabular-nums ${
                          active
                            ? 'btn-primary bg-sleep text-sleep-on'
                            : 'btn-outline text-ink-muted hover:text-ink'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Капсульные кнопки сохранения и сброса */}
              <div className="flex items-center gap-2 pt-1">
                {currentSleep && (
                  <button
                    type="button"
                    onClick={() => {
                      onClear();
                      onClose();
                    }}
                    className="btn-outline flex h-13 w-13 shrink-0 items-center justify-center rounded-full text-ink-muted hover:text-terracotta-bright"
                    aria-label="Сбросить запись сна"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveMain}
                  className="btn-primary flex min-h-13 flex-1 items-center justify-center gap-2 rounded-full px-5 font-display text-[17px] font-bold tracking-[0.02em] uppercase"
                >
                  <Check className="h-4 w-4 stroke-[2.75]" />
                  Сохранить · {formatSleepDuration(combinedTotalMinutes, true)}
                </button>
              </div>
            </div>
          )}

          {/* ==================== РЕЖИМ 2: ПОСПАЛ ЕЩЁ (ДНЕВНОЙ СОН / ДОСЫП) ==================== */}
          {mode === 'nap' && (
            <div key="sleep-nap" className="animate-reveal space-y-4">
              {/* Быстрые чипы длительности */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
                  {editingNapId ? 'Изменить длительность досыпа' : 'Быстрый выбор'}
                </p>
                <div className="grid grid-cols-5 gap-1.5">
                  {NAP_QUICK_PRESETS.map((presetMin) => {
                    const active = napMinutes === presetMin;
                    return (
                      <button
                        key={presetMin}
                        type="button"
                        onClick={() => setNapMinutes(presetMin)}
                        className={`pressable min-h-10 rounded-full font-display text-[13.5px] font-semibold tabular-nums ${
                          active
                            ? 'btn-primary bg-sleep text-sleep-on'
                            : 'btn-outline text-ink-muted hover:text-ink'
                        }`}
                      >
                        {formatSleepDuration(presetMin, true)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Точный выбор часов и минут в редакционной рамке */}
              <div className="grid grid-cols-2 divide-x divide-line rounded-[22px] border border-line bg-canvas py-4">
                <div className="space-y-2.5 px-3 text-center">
                  <span className="text-[10.5px] font-semibold tracking-[0.08em] text-ink-subtle uppercase">
                    Часы
                  </span>
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      disabled={napHours <= 0}
                      onClick={() => setNapHours(napHours - 1)}
                      aria-label="Уменьшить часы досыпа"
                      className="btn-outline flex h-10 w-10 items-center justify-center rounded-full text-ink disabled:opacity-35"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="metric-display text-[28px] leading-none font-bold text-ink">
                      {napHours}ч
                    </span>
                    <button
                      type="button"
                      disabled={napHours >= MAX_NAP_HOURS}
                      onClick={() => setNapHours(napHours + 1)}
                      aria-label="Увеличить часы досыпа"
                      className="btn-outline flex h-10 w-10 items-center justify-center rounded-full text-ink disabled:opacity-35"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 px-3 text-center">
                  <span className="text-[10.5px] font-semibold tracking-[0.08em] text-ink-subtle uppercase">
                    Минуты
                  </span>
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      disabled={napMinutes <= MIN_NAP_MINUTES}
                      onClick={() => setNapMins(napMins - 5)}
                      aria-label="Уменьшить минуты досыпа"
                      className="btn-outline flex h-10 w-10 items-center justify-center rounded-full text-ink disabled:opacity-35"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="metric-display text-[28px] leading-none font-bold text-ink">
                      {String(napMins).padStart(2, '0')}м
                    </span>
                    <button
                      type="button"
                      disabled={napMinutes >= MAX_NAP_MINUTES}
                      onClick={() => setNapMins(napMins + 5)}
                      aria-label="Увеличить минуты досыпа"
                      className="btn-outline flex h-10 w-10 items-center justify-center rounded-full text-ink disabled:opacity-35"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {editingNapId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNapId(null);
                      setNapMinutes(45);
                    }}
                    className="btn-outline min-h-13 rounded-full px-4 text-xs font-semibold text-ink-muted"
                  >
                    Отмена
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCommitNap}
                  className="btn-primary flex min-h-13 flex-1 items-center justify-center gap-2 rounded-full px-5 font-display text-[16.5px] font-bold tracking-[0.02em] uppercase"
                >
                  {editingNapId ? (
                    <>
                      <Check className="h-4 w-4 stroke-[2.75]" />
                      Обновить · +{formatSleepDuration(napMinutes, true)}
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4 stroke-[2.75]" />
                      Добавить досып · +{formatSleepDuration(napMinutes, true)}
                    </>
                  )}
                </button>
              </div>

              {/* Список всех добавленных сегодня досыпов с мягким редактированием и удалением */}
              {existingNaps.length > 0 && (
                <div className="space-y-2 border-t border-line pt-3.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
                      Досыпы сегодня
                    </span>
                    <span className="metric-inline rounded-full bg-sleep-soft px-2.5 py-0.5 text-[11.5px] font-semibold text-sleep-bright">
                      +{formatSleepDuration(existingNapsTotal, true)}
                    </span>
                  </div>

                  <div className="divide-y divide-line rounded-[20px] border border-line bg-surface-raised/55 px-3.5">
                    {existingNaps.map((nap, idx) => {
                      const isEditing = editingNapId === nap.id;
                      return (
                        <div key={nap.id} className="flex items-center justify-between gap-2 py-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sleep-soft text-sleep-bright">
                              <BedDouble className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="metric-display text-[20px] leading-none font-bold text-ink">
                                +{formatSleepDuration(nap.durationMinutes, true)}
                              </p>
                              <p className="mt-1 metric-inline text-[11px] text-ink-subtle">
                                {nap.addedAt ? `добавлен в ${nap.addedAt}` : `Досып #${idx + 1}`}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNapId(nap.id);
                                setNapMinutes(nap.durationMinutes);
                              }}
                              aria-label={`Изменить досып ${formatSleepDuration(nap.durationMinutes, true)}`}
                              className={`pressable flex h-8 w-8 items-center justify-center rounded-full ${
                                isEditing
                                  ? 'bg-sleep text-sleep-on'
                                  : 'border border-line bg-surface text-ink-muted hover:text-ink'
                              }`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editingNapId === nap.id) setEditingNapId(null);
                                onRemoveNap(nap.id);
                              }}
                              aria-label={`Удалить досып ${formatSleepDuration(nap.durationMinutes, true)}`}
                              className="pressable flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-ink-subtle hover:text-terracotta-bright"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
