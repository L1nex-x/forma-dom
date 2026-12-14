import type { SleepLog } from '../types/app';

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

export function buildSleepLog(bedTime: string, wakeTime: string): SleepLog {
  const bed = normalizeTimeHHMM(bedTime, '23:00');
  const wake = normalizeTimeHHMM(wakeTime, '07:00');
  return {
    bedTime: bed,
    wakeTime: wake,
    durationMinutes: calculateSleepMinutes(bed, wake),
  };
}

/** Форматирует минуты сна: "7 ч 45 мин" или компактно "7ч 45м" */
export function formatSleepDuration(minutes: number, compact = false): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (compact) {
    return m > 0 ? `${h}ч ${m}м` : `${h}ч`;
  }
  return m > 0 ? `${h} ч ${m} мин` : `${h} ч`;
}

/** Оценка качества восстановления по длительности сна */
export function getSleepQualityMeta(durationMinutes: number): SleepQualityMeta {
  if (durationMinutes < 360) {
    return {
      quality: 'low',
      label: 'Недосып',
      hint: 'Меньше 6 ч — сегодня не гонись за рекордами, сделай упор на воду и ранний отбой.',
      badgeClass: 'bg-terracotta-soft text-terracotta',
      textClass: 'text-terracotta',
    };
  }
  if (durationMinutes < 420) {
    return {
      quality: 'fair',
      label: 'Маловато',
      hint: '6–7 ч — рабочий минимум, но для лучшего роста мышц старайся добрать 7,5–8 ч.',
      badgeClass: 'bg-accent-soft text-accent-bright',
      textClass: 'text-accent-bright',
    };
  }
  if (durationMinutes <= 540) {
    return {
      quality: 'optimal',
      label: 'Отлично',
      hint: '7–9 ч — идеальное окно для восстановления нервной системы и силового прогресса.',
      badgeClass: 'bg-sage-soft text-sage',
      textClass: 'text-sage',
    };
  }
  return {
    quality: 'long',
    label: 'Много',
    hint: 'Больше 9 ч — организм хорошо доспал, старайся держать стабильное время подъёма.',
    badgeClass: 'bg-sleep-soft text-sleep-bright',
    textClass: 'text-sleep-bright',
  };
}
