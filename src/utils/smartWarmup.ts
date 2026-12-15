import type { Exercise, MuscleGroup, UserProfile } from '../types/app';
import { analyzeAthleticBackground } from './athleticBackgroundEngine';

export interface SmartWarmupMovement {
  id: string;
  title: string;
  cue: string;
  durationSec: number;
  group: MuscleGroup | 'general';
}

const GROUP_WARMUP_BANK: Record<MuscleGroup, SmartWarmupMovement[]> = {
  chest: [
    {
      id: 'wu-chest-openers',
      title: 'Разведение рук с раскрытием груди',
      cue: 'Своди лопатки, раскрывай грудную клетку',
      durationSec: 30,
      group: 'chest',
    },
    {
      id: 'wu-chest-scap-pushup',
      title: 'Лопаточные отжимания от опоры',
      cue: 'Прямые руки, мягко своди и разводи лопатки',
      durationSec: 30,
      group: 'chest',
    },
  ],
  back: [
    {
      id: 'wu-back-cat-cow',
      title: 'Кошка-корова + сведение лопаток',
      cue: 'Плавная волна в грудном отделе на выдохе',
      durationSec: 30,
      group: 'back',
    },
    {
      id: 'wu-back-hinge',
      title: 'Наклоны с ровной спиной (без веса)',
      cue: 'Отводи таз назад, разогрей поясницу и бицепс бедра',
      durationSec: 30,
      group: 'back',
    },
  ],
  shoulders: [
    {
      id: 'wu-sh-circles',
      title: 'Круги плечами и руками вперёд/назад',
      cue: 'Постепенно увеличивай амплитуду без рывков',
      durationSec: 30,
      group: 'shoulders',
    },
    {
      id: 'wu-sh-rotations',
      title: 'Наружные вращения плеч (ротаторы)',
      cue: 'Локти у корпуса 90°, мягко раскрывай предплечья',
      durationSec: 30,
      group: 'shoulders',
    },
  ],
  biceps: [
    {
      id: 'wu-bi-elbows',
      title: 'Вращения в локтях и кистях',
      cue: 'Разогрей локтевые суставы и связки предплечий',
      durationSec: 30,
      group: 'biceps',
    },
  ],
  triceps: [
    {
      id: 'wu-tri-ext',
      title: 'Махи руками и разогрев локтей',
      cue: 'Мягкие разгибания без веса для локтевого сустава',
      durationSec: 30,
      group: 'triceps',
    },
  ],
  legs: [
    {
      id: 'wu-legs-hips',
      title: 'Круги тазом и раскрытие тазобедренных',
      cue: 'Плавные круги коленом наружу и внутрь',
      durationSec: 30,
      group: 'legs',
    },
    {
      id: 'wu-legs-bw-squat',
      title: '12 плавных приседаний с весом тела',
      cue: 'Колени по носкам, разогрей колени и голеностоп',
      durationSec: 30,
      group: 'legs',
    },
    {
      id: 'wu-legs-hinge-lunge',
      title: 'Выпады на месте с мягкой пружиной',
      cue: 'Растяни переднюю поверхность бедра и ягодицы',
      durationSec: 30,
      group: 'legs',
    },
  ],
  core: [
    {
      id: 'wu-core-deadbug',
      title: 'Повороты корпуса + активация пресса',
      cue: 'Собери живот на выдохе, мягкие ротации грудного отдела',
      durationSec: 30,
      group: 'core',
    },
  ],
};

const GENERAL_FALLBACK: SmartWarmupMovement[] = [
  {
    id: 'wu-gen-march',
    title: 'Лёгкий шаг на месте с махами рук',
    cue: 'Подними пульс и согрей тело за полминуты',
    durationSec: 30,
    group: 'general',
  },
  {
    id: 'wu-gen-thoracic',
    title: 'Вращения плеч и грудного отдела',
    cue: 'Ровное дыхание, снимаем зажатость после дня',
    durationSec: 30,
    group: 'general',
  },
];

/**
 * Умная 2–3 минутная разминка, собранная динамически под реальные мышечные группы
 * упражнений текущей тренировки + целевые акценты из спортивного опыта и суставов пользователя.
 */
export function buildSmartWarmupForExercises(
  exercises: Exercise[],
  profile?: Pick<UserProfile, 'athleticBackground'>,
): {
  movements: SmartWarmupMovement[];
  totalMinutes: number;
} {
  // Считаем приоритет мышечных групп по числу упражнений в тренировке
  const counts = new Map<MuscleGroup, number>();
  for (const ex of exercises) {
    counts.set(ex.muscleGroup, (counts.get(ex.muscleGroup) ?? 0) + 1);
  }

  const sortedGroups = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([g]) => g);

  const picked: SmartWarmupMovement[] = [];
  const usedIds = new Set<string>();
  const bgExtras = profile ? analyzeAthleticBackground(profile).extraWarmupMovements : [];
  const maxItems = bgExtras.length > 0 ? 5 : 4;

  const tryAdd = (m: SmartWarmupMovement) => {
    if (picked.length >= maxItems || usedIds.has(m.id)) return;
    usedIds.add(m.id);
    picked.push(m);
  };

  // Профильные движения из спортивного опыта/суставов (например, голеностоп/колени для футбола)
  for (const extra of bgExtras) {
    tryAdd(extra);
  }

  // Первый проход: по 1 ключевому движению на каждую ведущую группу мышц
  for (const group of sortedGroups) {
    const bank = GROUP_WARMUP_BANK[group];
    if (bank?.[0]) tryAdd(bank[0]);
  }

  // Второй проход: добираем до 4 движений из ведущих групп
  for (const group of sortedGroups) {
    const bank = GROUP_WARMUP_BANK[group];
    for (const item of bank ?? []) {
      tryAdd(item);
    }
  }

  // Фолбэк для совсем коротких шаблонов
  for (const item of GENERAL_FALLBACK) {
    tryAdd(item);
  }

  const totalSec = picked.reduce((sum, item) => sum + item.durationSec, 0);
  return {
    movements: picked,
    totalMinutes: Math.max(2, Math.round(totalSec / 60)),
  };
}
