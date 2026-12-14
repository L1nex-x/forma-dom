import { getExerciseById } from '../data/exercises';
import type { CompletedWorkoutLog, EffortRating, Exercise } from '../types/app';
import { daysBetween, toDateKey } from './dates';

export type AnatomyZoneId =
  | 'chest'
  | 'lats'
  | 'upperBack'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'core'
  | 'quads'
  | 'glutesHams'
  | 'calves';

export type MuscleRecoveryStatus = 'fresh' | 'recovering' | 'loaded';

export interface AnatomyZoneRecentExercise {
  exerciseId: string;
  name: string;
  dateKey: string;
  setsSummary: string;
}

export interface AnatomyZoneStat {
  id: AnatomyZoneId;
  label: string;
  shortLabel: string;
  sets7d: number;
  /** 0 (нет), 1 (лёгкий), 2 (средний), 3 (плотный), 4 (максимум) */
  volumeLevel: 0 | 1 | 2 | 3 | 4;
  lastTrainedDateKey: string | null;
  daysSinceTrained: number | null;
  lastEffort: EffortRating | null;
  recoveryStatus: MuscleRecoveryStatus;
  recoveryLabel: string;
  recentExercises: AnatomyZoneRecentExercise[];
}

export const ANATOMY_ZONE_META: Record<
  AnatomyZoneId,
  { label: string; shortLabel: string; weeklyTarget: number }
> = {
  chest: { label: 'Грудь', shortLabel: 'Грудь', weeklyTarget: 10 },
  lats: { label: 'Широчайшие', shortLabel: 'Спина', weeklyTarget: 10 },
  upperBack: { label: 'Верх спины и трапеции', shortLabel: 'Трапеции', weeklyTarget: 8 },
  shoulders: { label: 'Плечи', shortLabel: 'Плечи', weeklyTarget: 9 },
  biceps: { label: 'Бицепс', shortLabel: 'Бицепс', weeklyTarget: 8 },
  triceps: { label: 'Трицепс', shortLabel: 'Трицепс', weeklyTarget: 8 },
  core: { label: 'Пресс и кор', shortLabel: 'Пресс', weeklyTarget: 9 },
  quads: { label: 'Квадрицепсы', shortLabel: 'Квадры', weeklyTarget: 10 },
  glutesHams: { label: 'Ягодицы и заднее бедро', shortLabel: 'Ягодицы', weeklyTarget: 10 },
  calves: { label: 'Икры', shortLabel: 'Икры', weeklyTarget: 6 },
};

export const ANATOMY_ZONE_ORDER: AnatomyZoneId[] = [
  'chest',
  'shoulders',
  'lats',
  'upperBack',
  'biceps',
  'triceps',
  'core',
  'quads',
  'glutesHams',
  'calves',
];

/**
 * Точный маппинг каждого из 85+ упражнений на 10 анатомических зон тела
 * (первичные + вторичные мышцы).
 */
export function mapExerciseToAnatomyZones(exercise: Exercise): {
  primary: AnatomyZoneId[];
  secondary: AnatomyZoneId[];
} {
  const hay = `${exercise.id} ${exercise.name}`.toLowerCase();

  switch (exercise.muscleGroup) {
    case 'chest': {
      if (/(развед|сведен|fly|пуловер)/i.test(hay)) {
        return { primary: ['chest'], secondary: ['shoulders'] };
      }
      return { primary: ['chest'], secondary: ['triceps', 'shoulders'] };
    }
    case 'back': {
      if (
        /(шраг|shrug|лиц|face|задн.*дельт|rear|развед.*наклон|лопат|супермен|superman|гиперэкстенз)/i.test(
          hay,
        )
      ) {
        return { primary: ['upperBack'], secondary: ['lats', 'shoulders'] };
      }
      if (/(тяга.*подбород|upright)/i.test(hay)) {
        return { primary: ['upperBack', 'shoulders'], secondary: ['biceps'] };
      }
      return { primary: ['lats'], secondary: ['upperBack', 'biceps'] };
    }
    case 'shoulders': {
      if (/(задн|rear|лиц|face|развед.*наклон)/i.test(hay)) {
        return { primary: ['shoulders', 'upperBack'], secondary: [] };
      }
      if (/(жим|press|домик|pike|армейск)/i.test(hay)) {
        return { primary: ['shoulders'], secondary: ['triceps', 'upperBack'] };
      }
      return { primary: ['shoulders'], secondary: ['upperBack'] };
    }
    case 'biceps':
      return { primary: ['biceps'], secondary: [] };
    case 'triceps':
      return { primary: ['triceps'], secondary: ['chest'] };
    case 'core':
      return { primary: ['core'], secondary: [] };
    case 'legs': {
      if (/(икр|носк|calf)/i.test(hay)) {
        return { primary: ['calves'], secondary: [] };
      }
      if (
        /(румын|rdl|ягодиц|glute|мостик|bridge|бицепс.*бедр|сгибани.*ног|гуд.*морн|мертв|становая)/i.test(
          hay,
        )
      ) {
        return { primary: ['glutesHams'], secondary: ['core', 'upperBack'] };
      }
      if (/(сумо|sumo|болгар|bulgarian|выпад|lunge|зашаг|step)/i.test(hay)) {
        return { primary: ['quads', 'glutesHams'], secondary: ['calves'] };
      }
      return { primary: ['quads'], secondary: ['glutesHams'] };
    }
  }
}

function resolveRecoveryStatus(
  daysAgo: number | null,
  effort: EffortRating | null,
): { status: MuscleRecoveryStatus; label: string } {
  if (daysAgo === null) {
    return { status: 'fresh', label: 'Свежая' };
  }
  const heavy = effort === 'hard' || effort === 'limit';
  if (daysAgo === 0) {
    return { status: 'loaded', label: 'Под нагрузкой' };
  }
  if (daysAgo === 1) {
    return {
      status: heavy ? 'loaded' : 'recovering',
      label: heavy ? 'Под нагрузкой' : 'Восстанавливается',
    };
  }
  if (daysAgo === 2 && heavy) {
    return { status: 'recovering', label: 'Восстанавливается' };
  }
  return { status: 'fresh', label: 'Свежая' };
}

function toVolumeLevel(sets: number, target: number): 0 | 1 | 2 | 3 | 4 {
  if (sets <= 0.1) return 0;
  const ratio = sets / Math.max(4, target);
  if (ratio < 0.35) return 1;
  if (ratio < 0.7) return 2;
  if (ratio < 1.05) return 3;
  return 4;
}

/**
 * Вычисляет статистику по 10 анатомическим зонам за последние 7 дней + статус восстановления.
 */
export function computeAnatomyMuscleMap(
  workoutHistory: CompletedWorkoutLog[],
  customExercises: Exercise[],
  todayKey: string = toDateKey(),
): Record<AnatomyZoneId, AnatomyZoneStat> {
  const accum = new Map<
    AnatomyZoneId,
    {
      sets7d: number;
      lastDateKey: string | null;
      lastDaysAgo: number | null;
      lastEffort: EffortRating | null;
      recent: AnatomyZoneRecentExercise[];
    }
  >();

  for (const id of ANATOMY_ZONE_ORDER) {
    accum.set(id, {
      sets7d: 0,
      lastDateKey: null,
      lastDaysAgo: null,
      lastEffort: null,
      recent: [],
    });
  }

  // Проходим историю (она отсортирована от новых к старым)
  for (const log of workoutHistory) {
    const dAgo = Math.max(0, daysBetween(log.dateKey, todayKey));
    const inLast7d = dAgo < 7;

    for (const [exId, sets] of Object.entries(log.exercises)) {
      const completed = sets.filter((s) => s.completed);
      if (completed.length === 0) continue;

      const ex = getExerciseById(exId, customExercises);
      if (!ex) continue;

      const mapped = mapExerciseToAnatomyZones(ex);
      const effort =
        log.exerciseEffort?.[exId] ??
        (log.sessionEffort === 'too-hard'
          ? 'limit'
          : log.sessionEffort === 'hard'
            ? 'hard'
            : log.sessionEffort === 'easy'
              ? 'easy'
              : 'normal');

      const summary = `${completed.length}×${Math.round(
        completed.reduce((s, x) => s + x.reps, 0) / completed.length,
      )}${ex.isTimed ? 'с' : ''}`;

      for (const zoneId of mapped.primary) {
        const entry = accum.get(zoneId);
        if (!entry) continue;
        if (inLast7d) {
          entry.sets7d += completed.length;
        }
        if (entry.lastDaysAgo === null || dAgo < entry.lastDaysAgo) {
          entry.lastDaysAgo = dAgo;
          entry.lastDateKey = log.dateKey;
          entry.lastEffort = effort;
        }
        if (
          entry.recent.length < 3 &&
          !entry.recent.some((r) => r.exerciseId === ex.id && r.dateKey === log.dateKey)
        ) {
          entry.recent.push({
            exerciseId: ex.id,
            name: ex.name,
            dateKey: log.dateKey,
            setsSummary: summary,
          });
        }
      }

      if (inLast7d) {
        for (const zoneId of mapped.secondary) {
          const entry = accum.get(zoneId);
          if (!entry) continue;
          entry.sets7d += completed.length * 0.4;
        }
      }
    }
  }

  const result = {} as Record<AnatomyZoneId, AnatomyZoneStat>;
  for (const id of ANATOMY_ZONE_ORDER) {
    const meta = ANATOMY_ZONE_META[id];
    const entry = accum.get(id) ?? {
      sets7d: 0,
      lastDateKey: null,
      lastDaysAgo: null,
      lastEffort: null,
      recent: [],
    };
    const roundedSets = Math.round(entry.sets7d);
    const rec = resolveRecoveryStatus(entry.lastDaysAgo, entry.lastEffort);

    result[id] = {
      id,
      label: meta.label,
      shortLabel: meta.shortLabel,
      sets7d: roundedSets,
      volumeLevel: toVolumeLevel(entry.sets7d, meta.weeklyTarget),
      lastTrainedDateKey: entry.lastDateKey,
      daysSinceTrained: entry.lastDaysAgo,
      lastEffort: entry.lastEffort,
      recoveryStatus: rec.status,
      recoveryLabel: rec.label,
      recentExercises: entry.recent,
    };
  }

  return result;
}
