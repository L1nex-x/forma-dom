import type { SleepInputMethod, SleepLog, SleepNapEntry } from '../types/app';

export const DEFAULT_SLEEP_TARGET_MINUTES = 480;
export const MIN_SLEEP_MINUTES = 30;
export const MAX_SLEEP_MINUTES = 960;
export const MIN_NAP_MINUTES = 5;
export const MAX_NAP_MINUTES = 1440;
export const MAX_NAP_HOURS = Math.floor(MAX_NAP_MINUTES / 60);
export const MAX_NAPS_PER_DAY = 8;

export const NAP_QUICK_PRESETS: readonly number[] = [20, 30, 45, 60, 90];

export type SleepQuality = 'low' | 'fair' | 'optimal' | 'long';

export interface SleepQualityMeta {
  quality: SleepQuality;
  label: string;
  hint: string;
  badgeClass: string;
  textClass: string;
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Проверяет и нормализует строку времени HH:MM */
export function normalizeTimeHHMM(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (TIME_RE.test(trimmed)) return trimmed;
  const m = trimmed.match(/^(\d{1,2})[:.](\d{1,2})$/);
  if (!m) return fallback;
  const h = Number.parseInt(m[1], 10);
  const min = Number.parseInt(m[2], 10);
  if (h < 0 || h > 23 || min < 0 || min > 59) return fallback;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number.parseInt(hStr ?? '0', 10) || 0;
  const m = Number.parseInt(mStr ?? '0', 10) || 0;
  return h * 60 + m;
}

export function minutesToTimeHHMM(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Сдвигает время HH:MM на deltaMinutes (например ±15 мин) с переносом через 00:00 */
export function shiftTimeHHMM(hhmm: string, deltaMinutes: number): string {
  return minutesToTimeHHMM(timeToMinutes(hhmm) + deltaMinutes);
}

/** Текущее локальное время в формате HH:MM */
export function getCurrentTimeHHMM(now: Date = new Date()): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/**
 * Считает длительность сна в минутах, корректно обрабатывая переход через полночь.
 * Например: 23:30 → 07:15 = 465 мин (7 ч 45 мин).
 */
export function calculateSleepMinutes(bedTime: string, wakeTime: string): number {
  const bed = timeToMinutes(normalizeTimeHHMM(bedTime, '23:00'));
  const wake = timeToMinutes(normalizeTimeHHMM(wakeTime, '07:00'));
  let diff = wake - bed;
  if (diff <= 0) diff += 1440;
  return Math.max(15, Math.min(1440, diff));
}

/** Округляет минуты суток к ближайшим 5 минутам (0..1435) */
export function snapTo5Minutes(totalMinutes: number): number {
  const snapped = Math.round(totalMinutes / 5) * 5;
  return ((snapped % 1440) + 1440) % 1440;
}

/**
 * Ограничивает длительность сна в пределах 30 мин – 16 ч, фиксируя anchor-край.
 * В запрещённой зоне [0, min) ∪ (max, 1440) выбирает ближайшую границу по кругу,
 * чтобы перетягивание через 0 мин не телепортировало к 16 ч.
 */
export function clampSleepSpan(
  bedMinutes: number,
  wakeMinutes: number,
  anchor: 'bed' | 'wake' = 'wake',
  minMinutes = MIN_SLEEP_MINUTES,
  maxMinutes = MAX_SLEEP_MINUTES,
): { bedMinutes: number; wakeMinutes: number; durationMinutes: number } {
  const wrappedBed = ((Math.round(bedMinutes) % 1440) + 1440) % 1440;
  const wrappedWake = ((Math.round(wakeMinutes) % 1440) + 1440) % 1440;
  const diff = (((wrappedWake - wrappedBed) % 1440) + 1440) % 1440;

  if (diff >= minMinutes && diff <= maxMinutes) {
    return { bedMinutes: wrappedBed, wakeMinutes: wrappedWake, durationMinutes: diff };
  }

  const forbiddenMid = (maxMinutes + 1440 + minMinutes) / 2;
  const targetDuration = diff > maxMinutes && diff <= forbiddenMid ? maxMinutes : minMinutes;

  if (anchor === 'wake') {
    const nextBed = (((wrappedWake - targetDuration) % 1440) + 1440) % 1440;
    return { bedMinutes: nextBed, wakeMinutes: wrappedWake, durationMinutes: targetDuration };
  }
  const nextWake = (((wrappedBed + targetDuration) % 1440) + 1440) % 1440;
  return { bedMinutes: wrappedBed, wakeMinutes: nextWake, durationMinutes: targetDuration };
}

/**
 * Линейный шаг ±N минут для одного края («Лёг» или «Встал») с жёстким упором в 30 мин – 16 ч.
 * Противоположный край никогда не сдвигается; если до лимита меньше |deltaMinutes|, доводит точно до границы.
 */
export function adjustSleepBoundary(
  bedTime: string,
  wakeTime: string,
  edge: 'bed' | 'wake',
  deltaMinutes: number,
  minMinutes = MIN_SLEEP_MINUTES,
  maxMinutes = MAX_SLEEP_MINUTES,
): { bedTime: string; wakeTime: string; durationMinutes: number; changed: boolean } {
  const current = clampSleepSpan(
    timeToMinutes(normalizeTimeHHMM(bedTime, '23:00')),
    timeToMinutes(normalizeTimeHHMM(wakeTime, '07:00')),
    'wake',
    minMinutes,
    maxMinutes,
  );
  const durationDelta = edge === 'bed' ? -deltaMinutes : deltaMinutes;
  const nextDuration = Math.max(
    minMinutes,
    Math.min(maxMinutes, current.durationMinutes + durationDelta),
  );
  const applied = nextDuration - current.durationMinutes;

  const nextBed =
    edge === 'bed' ? (((current.bedMinutes - applied) % 1440) + 1440) % 1440 : current.bedMinutes;
  const nextWake =
    edge === 'wake'
      ? (((current.wakeMinutes + applied) % 1440) + 1440) % 1440
      : current.wakeMinutes;

  return {
    bedTime: minutesToTimeHHMM(nextBed),
    wakeTime: minutesToTimeHHMM(nextWake),
    durationMinutes: nextDuration,
    changed: applied !== 0,
  };
}

/**
 * Устанавливает произвольное время одного края (барабан / «Сейчас»), фиксируя противоположный край
 * и предсказуемо клампя итог к ближайшей границе диапазона 30 мин – 16 ч.
 */
export function setSleepBoundaryTime(
  bedTime: string,
  wakeTime: string,
  edge: 'bed' | 'wake',
  nextTime: string,
  minMinutes = MIN_SLEEP_MINUTES,
  maxMinutes = MAX_SLEEP_MINUTES,
): { bedTime: string; wakeTime: string; durationMinutes: number; wasClamped: boolean } {
  const normBed = normalizeTimeHHMM(bedTime, '23:00');
  const normWake = normalizeTimeHHMM(wakeTime, '07:00');
  const normNext = normalizeTimeHHMM(nextTime, edge === 'bed' ? normBed : normWake);

  const rawBedMin = edge === 'bed' ? timeToMinutes(normNext) : timeToMinutes(normBed);
  const rawWakeMin = edge === 'wake' ? timeToMinutes(normNext) : timeToMinutes(normWake);
  const anchor = edge === 'bed' ? 'wake' : 'bed';

  const clamped = clampSleepSpan(rawBedMin, rawWakeMin, anchor, minMinutes, maxMinutes);
  const finalBed = minutesToTimeHHMM(clamped.bedMinutes);
  const finalWake = minutesToTimeHHMM(clamped.wakeMinutes);

  return {
    bedTime: finalBed,
    wakeTime: finalWake,
    durationMinutes: clamped.durationMinutes,
    wasClamped: (edge === 'bed' ? finalBed : finalWake) !== normNext,
  };
}

/** Единый расчёт доступности кнопок ±5м/±15м и валидной длительности */
export function getSleepStepLimits(
  bedTime: string,
  wakeTime: string,
  minMinutes = MIN_SLEEP_MINUTES,
  maxMinutes = MAX_SLEEP_MINUTES,
): {
  durationMinutes: number;
  canBedMinus: boolean;
  canBedPlus: boolean;
  canWakeMinus: boolean;
  canWakePlus: boolean;
} {
  const safe = clampSleepSpan(
    timeToMinutes(normalizeTimeHHMM(bedTime, '23:00')),
    timeToMinutes(normalizeTimeHHMM(wakeTime, '07:00')),
    'wake',
    minMinutes,
    maxMinutes,
  );
  return {
    durationMinutes: safe.durationMinutes,
    canBedMinus: safe.durationMinutes < maxMinutes,
    canBedPlus: safe.durationMinutes > minMinutes,
    canWakeMinus: safe.durationMinutes > minMinutes,
    canWakePlus: safe.durationMinutes < maxMinutes,
  };
}

/* ==================== ДОСЫП / ДНЕВНОЙ СОН (v18) ==================== */

export function clampNapMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return 30;
  return Math.max(MIN_NAP_MINUTES, Math.min(MAX_NAP_MINUTES, Math.round(minutes)));
}

export function normalizeSleepNaps(raw: unknown): SleepNapEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: SleepNapEntry[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<SleepNapEntry>;
    const dur =
      typeof obj.durationMinutes === 'number' && Number.isFinite(obj.durationMinutes)
        ? Math.round(obj.durationMinutes)
        : 0;
    if (dur < MIN_NAP_MINUTES) continue;
    const clampedDur = Math.min(MAX_NAP_MINUTES, dur);
    const addedAt =
      typeof obj.addedAt === 'string' && TIME_RE.test(obj.addedAt.trim())
        ? obj.addedAt.trim()
        : undefined;
    const label =
      typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim().slice(0, 32) : undefined;
    out.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `nap-${i + 1}`,
      durationMinutes: clampedDur,
      ...(addedAt ? { addedAt } : {}),
      ...(label ? { label } : {}),
    });
    if (out.length >= MAX_NAPS_PER_DAY) break;
  }
  return out;
}

export function hasMainSleepInterval(sleep?: SleepLog | null): boolean {
  if (!sleep) return false;
  return Boolean(sleep.bedTime?.trim() && sleep.wakeTime?.trim());
}

export function getNapsMinutes(sleep?: SleepLog | null): number {
  if (!sleep?.naps || sleep.naps.length === 0) return 0;
  return sleep.naps.reduce((sum, n) => sum + Math.max(0, Math.round(n.durationMinutes)), 0);
}

export function getMainSleepMinutes(sleep?: SleepLog | null): number {
  if (!sleep) return 0;
  if (!hasMainSleepInterval(sleep)) return 0;
  if (typeof sleep.mainDurationMinutes === 'number' && Number.isFinite(sleep.mainDurationMinutes)) {
    return Math.max(0, Math.round(sleep.mainDurationMinutes));
  }
  const napsMin = getNapsMinutes(sleep);
  return Math.max(0, Math.round(sleep.durationMinutes - napsMin));
}

export function getTotalSleepMinutes(sleep?: SleepLog | null): number {
  if (!sleep) return 0;
  return getMainSleepMinutes(sleep) + getNapsMinutes(sleep);
}

export function buildSleepLog(
  bedTime: string,
  wakeTime: string,
  meta?: {
    targetMinutes?: number;
    inputMethod?: SleepInputMethod;
    naps?: SleepNapEntry[];
  },
): SleepLog {
  const rawBed = normalizeTimeHHMM(bedTime, '23:00');
  const rawWake = normalizeTimeHHMM(wakeTime, '07:00');
  const safe = clampSleepSpan(timeToMinutes(rawBed), timeToMinutes(rawWake), 'wake');
  const cleanNaps = normalizeSleepNaps(meta?.naps);
  const napsTotal = cleanNaps.reduce((sum, n) => sum + n.durationMinutes, 0);

  const log: SleepLog = {
    bedTime: minutesToTimeHHMM(safe.bedMinutes),
    wakeTime: minutesToTimeHHMM(safe.wakeMinutes),
    durationMinutes: safe.durationMinutes + napsTotal,
  };
  if (cleanNaps.length > 0) {
    log.mainDurationMinutes = safe.durationMinutes;
    log.naps = cleanNaps;
  }
  if (
    typeof meta?.targetMinutes === 'number' &&
    Number.isFinite(meta.targetMinutes) &&
    meta.targetMinutes >= 240 &&
    meta.targetMinutes <= 720
  ) {
    log.targetMinutes = Math.round(meta.targetMinutes);
  }
  if (
    meta?.inputMethod === 'arc' ||
    meta?.inputMethod === 'wheel' ||
    meta?.inputMethod === 'quick'
  ) {
    log.inputMethod = meta.inputMethod;
  }
  return log;
}

export function buildNapOnlySleepLog(
  naps: SleepNapEntry[],
  targetMinutes?: number,
): SleepLog | null {
  const cleanNaps = normalizeSleepNaps(naps);
  if (cleanNaps.length === 0) return null;
  const napsTotal = cleanNaps.reduce((sum, n) => sum + n.durationMinutes, 0);
  const log: SleepLog = {
    bedTime: '',
    wakeTime: '',
    mainDurationMinutes: 0,
    durationMinutes: napsTotal,
    naps: cleanNaps,
    inputMethod: 'quick',
  };
  if (
    typeof targetMinutes === 'number' &&
    Number.isFinite(targetMinutes) &&
    targetMinutes >= 240 &&
    targetMinutes <= 720
  ) {
    log.targetMinutes = Math.round(targetMinutes);
  }
  return log;
}

/** Добавляет запись досыпа («Поспал ещё») к текущему сну за день */
export function addNapToSleepLog(
  current: SleepLog | null | undefined,
  durationMinutes: number,
  addedAt: string = getCurrentTimeHHMM(),
  label?: string,
): SleepLog {
  const safeDur = clampNapMinutes(durationMinutes);
  const existingNaps = normalizeSleepNaps(current?.naps);
  const newEntry: SleepNapEntry = {
    id: `nap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    durationMinutes: safeDur,
    addedAt: TIME_RE.test(addedAt.trim()) ? addedAt.trim() : getCurrentTimeHHMM(),
    ...(label?.trim() ? { label: label.trim().slice(0, 32) } : {}),
  };
  const nextNaps = [...existingNaps, newEntry].slice(-MAX_NAPS_PER_DAY);

  if (current && hasMainSleepInterval(current)) {
    return buildSleepLog(current.bedTime, current.wakeTime, {
      targetMinutes: current.targetMinutes,
      inputMethod: current.inputMethod,
      naps: nextNaps,
    });
  }
  return buildNapOnlySleepLog(nextNaps, current?.targetMinutes) as SleepLog;
}

/** Редактирует длительность конкретного досыпа */
export function updateNapInSleepLog(
  current: SleepLog | null | undefined,
  napId: string,
  durationMinutes: number,
): SleepLog | null {
  if (!current) return null;
  const safeDur = clampNapMinutes(durationMinutes);
  const nextNaps = normalizeSleepNaps(current.naps).map((n) =>
    n.id === napId ? { ...n, durationMinutes: safeDur } : n,
  );
  if (hasMainSleepInterval(current)) {
    return buildSleepLog(current.bedTime, current.wakeTime, {
      targetMinutes: current.targetMinutes,
      inputMethod: current.inputMethod,
      naps: nextNaps,
    });
  }
  return buildNapOnlySleepLog(nextNaps, current.targetMinutes);
}

/** Удаляет конкретный досып (если ночного сна не было и досыпов не осталось — возвращает null) */
export function removeNapFromSleepLog(
  current: SleepLog | null | undefined,
  napId: string,
): SleepLog | null {
  if (!current) return null;
  const nextNaps = normalizeSleepNaps(current.naps).filter((n) => n.id !== napId);
  if (hasMainSleepInterval(current)) {
    return buildSleepLog(current.bedTime, current.wakeTime, {
      targetMinutes: current.targetMinutes,
      inputMethod: current.inputMethod,
      naps: nextNaps,
    });
  }
  return buildNapOnlySleepLog(nextNaps, current.targetMinutes);
}

/** Форматирует минуты сна: "7 ч 45 мин" или компактно "7ч 45м" (для < 1ч — "45м" / "45 мин") */
export function formatSleepDuration(minutes: number, compact = false): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (compact) {
    if (h === 0) return `${m}м`;
    return m > 0 ? `${h}ч ${m}м` : `${h}ч`;
  }
  if (h === 0) return `${m} мин`;
  return m > 0 ? `${h} ч ${m} мин` : `${h} ч`;
}

/** Компактная формула сна для отображения: "7ч 15м + 45м", "7ч 15м" или "Досып 45м" */
export function formatSleepFormula(sleep: SleepLog): string {
  const mainMin = getMainSleepMinutes(sleep);
  const napsMin = getNapsMinutes(sleep);
  if (mainMin > 0 && napsMin > 0) {
    return `${formatSleepDuration(mainMin, true)} + ${formatSleepDuration(napsMin, true)}`;
  }
  if (mainMin > 0) {
    return formatSleepDuration(mainMin, true);
  }
  return `Досып ${formatSleepDuration(napsMin, true)}`;
}

/** Компактная подпись интервала: "23:30 – 06:45", "23:30 – 06:45 · +45м" или "Дневной сон" */
export function formatSleepIntervalLabel(sleep: SleepLog): string {
  const napsMin = getNapsMinutes(sleep);
  const napsCount = sleep.naps?.length ?? 0;
  if (hasMainSleepInterval(sleep)) {
    return napsMin > 0
      ? `${sleep.bedTime} – ${sleep.wakeTime} · +${formatSleepDuration(napsMin, true)}`
      : `${sleep.bedTime} – ${sleep.wakeTime}`;
  }
  if (napsCount > 1) return `${napsCount} досыпа`;
  return 'Дневной сон';
}

/** Оценка качества восстановления по суммарной длительности сна */
export function getSleepQualityMeta(durationMinutes: number): SleepQualityMeta {
  if (durationMinutes < 360) {
    return {
      quality: 'low',
      label: 'Недосып',
      hint: 'Меньше 6 ч · береги силы',
      badgeClass: 'bg-terracotta-soft text-terracotta-bright',
      textClass: 'text-terracotta-bright',
    };
  }
  if (durationMinutes < 420) {
    return {
      quality: 'fair',
      label: 'Маловато',
      hint: '6–7 ч · цель 7,5–8 ч',
      badgeClass: 'bg-accent-soft text-accent-bright',
      textClass: 'text-accent-bright',
    };
  }
  if (durationMinutes <= 540) {
    return {
      quality: 'optimal',
      label: 'Отлично',
      hint: 'Норма 7–9 ч',
      badgeClass: 'bg-sage-soft text-sage-bright',
      textClass: 'text-sage-bright',
    };
  }
  return {
    quality: 'long',
    label: 'Много',
    hint: 'Больше 9 ч · стабильный подъём',
    badgeClass: 'bg-sleep-soft text-sleep-bright',
    textClass: 'text-sleep-bright',
  };
}
