import type {
  AthleticBackground,
  BodyFactorId,
  Exercise,
  SportExperienceEntry,
  SportKind,
  SportStatus,
  UserProfile,
} from '../types/app';
import type { SmartWarmupMovement } from './smartWarmup';

export const SPORT_KIND_LABELS: Record<SportKind, string> = {
  football: 'Футбол',
  basketball: 'Баскетбол',
  volleyball: 'Волейбол',
  swimming: 'Плавание',
  martial_arts: 'Единоборства / Борьба',
  running: 'Бег / Лёгкая атлетика',
  calisthenics: 'Воркаут / Турники',
  gym: 'Тренажёрный зал',
  cycling: 'Велоспорт',
  tennis: 'Теннис',
  gymnastics: 'Гимнастика / Танцы',
  custom: 'Свой вариант',
};

export const SPORT_KIND_ORDER: SportKind[] = [
  'football',
  'basketball',
  'volleyball',
  'swimming',
  'martial_arts',
  'running',
  'calisthenics',
  'gym',
  'cycling',
  'tennis',
  'gymnastics',
  'custom',
];

export const SPORT_STATUS_LABELS: Record<SportStatus, string> = {
  active: 'Занимаюсь сейчас',
  recent_break: 'Небольшой перерыв (до 6 мес)',
  medium_break: 'Перерыв в занятиях (6–18 мес)',
  long_break: 'Занимался ранее (перерыв более 1,5 лет)',
};

export const SPORT_STATUS_SHORT: Record<SportStatus, string> = {
  active: 'Сейчас',
  recent_break: 'Перерыв до 6 мес',
  medium_break: 'Перерыв 6–18 мес',
  long_break: 'Ранее (> 1,5 лет)',
};

export const SPORT_STATUS_ORDER: SportStatus[] = [
  'active',
  'recent_break',
  'medium_break',
  'long_break',
];

export const BODY_FACTOR_LABELS: Record<BodyFactorId, string> = {
  strong_legs_focus_upper: 'Сильные ноги / укрепление верха',
  sensitive_knees: 'Чувствительные колени',
  sensitive_ankles: 'Чувствительный голеностоп',
  sensitive_shoulders: 'Чувствительные плечи',
  sensitive_lower_back: 'Чувствительная поясница',
  sensitive_wrists: 'Чувствительные запястья',
  good_cardio: 'Хорошая выносливость',
  long_break_gentle_return: 'Длинный перерыв — плавный возврат',
};

export const BODY_FACTOR_ORDER: BodyFactorId[] = [
  'strong_legs_focus_upper',
  'sensitive_knees',
  'sensitive_ankles',
  'sensitive_shoulders',
  'sensitive_lower_back',
  'sensitive_wrists',
  'good_cardio',
  'long_break_gentle_return',
];

export function createEmptyAthleticBackground(): AthleticBackground {
  return {
    sportHistory: [],
    bodyFactors: [],
    experienceNote: '',
  };
}

export function formatSportDuration(months: number): string {
  const safe = Math.max(1, Math.round(months));
  if (safe < 12) return `${safe} мес`;
  const years = Math.round((safe / 12) * 10) / 10;
  if (Number.isInteger(years)) {
    const mod10 = years % 10;
    const mod100 = years % 100;
    if (mod10 === 1 && mod100 !== 11) return `${years} год`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${years} года`;
    return `${years} лет`;
  }
  return `${String(years).replace('.', ',')} г`;
}

const SPORT_KIND_GENITIVE: Record<SportKind, string> = {
  football: 'футбола',
  basketball: 'баскетбола',
  volleyball: 'волейбола',
  swimming: 'плавания',
  martial_arts: 'единоборств',
  running: 'бега',
  calisthenics: 'воркаута',
  gym: 'тренажёрного зала',
  cycling: 'велоспорта',
  tennis: 'тенниса',
  gymnastics: 'гимнастики',
  custom: 'спорта',
};

export function getSportGenitiveName(entry: SportExperienceEntry): string {
  if (entry.sport === 'custom' && entry.customName?.trim()) {
    return `спорта (${entry.customName.trim()})`;
  }
  return SPORT_KIND_GENITIVE[entry.sport] ?? 'спорта';
}

export function getSportDisplayName(entry: SportExperienceEntry): string {
  if (entry.sport === 'custom' && entry.customName?.trim()) {
    return entry.customName.trim();
  }
  return SPORT_KIND_LABELS[entry.sport] ?? 'Спорт';
}

export interface SensitiveJointFlags {
  knees: boolean;
  ankles: boolean;
  shoulders: boolean;
  lowerBack: boolean;
  wrists: boolean;
}

export interface AthleticAdaptationProfile {
  hasBackground: boolean;
  /** Активна мышечная память (был стаж 1+ год, сейчас возврат после перерыва) */
  muscleMemoryActive: boolean;
  /** Нужен бережный вход на первые 1–2 недели без сильной мышечной усталости */
  gentleReturnSuggested: boolean;
  /** Есть активный спорт сейчас (добавляет расход энергии и воды) */
  hasActiveSport: boolean;
  activeSportBonusKcal: number;
  activeSportBonusWaterMl: number;
  /** Сильные ноги / база кардио (футбол, бег, вело, баскетбол) → подтягиваем верх + заднюю цепь */
  upperBodyEmphasis: boolean;
  /** Сильный верх (плавание, воркаут, гимнастика) → подтягиваем ноги и стабильность плеч */
  lowerBodyEmphasis: boolean;
  /** Приоритет задней поверхности бедра, ягодиц и стабильности коленей/голеностопа */
  posteriorChainPriority: boolean;
  /** Нужен подконтрольный силовой темп (единоборства / взрывной спорт) */
  controlledTempoPriority: boolean;
  /** Нужна стабильность вращательной манжеты плеча (плавание, теннис, волейбол, единоборства) */
  rotatorCuffPriority: boolean;
  sensitiveJoints: SensitiveJointFlags;
  /** Короткий бейдж для Паспорта тела (например: «Футбол 5 лет · возврат») */
  summaryBadge: string | null;
  /** Конкретные понятные пункты для блока «Как учтён твой опыт» */
  programInsights: string[];
  /** Целевые разминочные движения под спортивный фон и суставы */
  extraWarmupMovements: SmartWarmupMovement[];
  /** Короткая текстовая сводка для промпта ИИ-тренера и «Итога недели» */
  promptSummary: string;
}

/**
 * Разбирает структурированный спортивный опыт, теги и свободную заметку пользователя
 * (например: «5 лет занимался футболом, затем был перерыв — хочу вернуть форму и укрепить верх тела»)
 * в конкретные правила для программ, прогрессии, разминки и авто-норм.
 */
export function analyzeAthleticBackground(
  profile: Pick<UserProfile, 'athleticBackground'>,
): AthleticAdaptationProfile {
  const bg = profile.athleticBackground ?? createEmptyAthleticBackground();
  const note = (bg.experienceNote ?? '').toLowerCase();
  const factors = new Set<BodyFactorId>(bg.bodyFactors ?? []);
  const sports = bg.sportHistory ?? [];

  // 1. Распознаём упоминания спорта и перерыва даже из свободной заметки
  const noteMentionsFootballRunCycle = /(футбол|бег|легк.*атлет|вело|хоккей|баскетбол)/i.test(note);
  const noteMentionsSwimPull = /(плаван|гребл|воркаут|турник|гимнаст|скалолаз)/i.test(note);
  const noteMentionsMartial = /(бокс|борьб|единобор|самбо|дзюдо|мма|карат|тхэквонд)/i.test(note);
  const noteMentionsBreak = /(перерыв|давно не|вернут|после пауз|не занима|брос)/i.test(note);
  const noteMentionsActiveNow =
    /(сейчас.*трениру|хожу на секц|играю сейчас|занимаюсь сейчас)/i.test(note);
  const noteMentionsUpperFocus =
    /(подтянуть верх|укрепить верх|слаб.*верх|сильн.*ног|акцент.*верх)/i.test(note);

  const legDominantSports: SportKind[] = [
    'football',
    'running',
    'cycling',
    'basketball',
    'volleyball',
  ];
  const upperDominantSports: SportKind[] = ['swimming', 'calisthenics', 'gymnastics'];
  const rotatorSports: SportKind[] = ['swimming', 'volleyball', 'tennis', 'martial_arts'];

  const hasLegDominantSport =
    sports.some((s) => legDominantSports.includes(s.sport) && s.durationMonths >= 12) ||
    noteMentionsFootballRunCycle;
  const hasUpperDominantSport =
    sports.some((s) => upperDominantSports.includes(s.sport) && s.durationMonths >= 12) ||
    noteMentionsSwimPull;
  const hasMartialArts =
    sports.some((s) => s.sport === 'martial_arts' && s.durationMonths >= 6) || noteMentionsMartial;
  const hasRotatorSport =
    sports.some((s) => rotatorSports.includes(s.sport) && s.durationMonths >= 6) ||
    noteMentionsSwimPull ||
    noteMentionsMartial;

  const activeSports = sports.filter((s) => s.status === 'active');
  const breakSports = sports.filter((s) => s.status !== 'active');
  const maxBreakMonths = breakSports.reduce((m, s) => Math.max(m, s.durationMonths), 0);
  const hasLongBreak =
    sports.some((s) => s.status === 'medium_break' || s.status === 'long_break') ||
    factors.has('long_break_gentle_return') ||
    noteMentionsBreak;

  const muscleMemoryActive =
    (breakSports.length > 0 && maxBreakMonths >= 12) ||
    (noteMentionsBreak &&
      (noteMentionsFootballRunCycle ||
        noteMentionsSwimPull ||
        noteMentionsMartial ||
        /(\d+\s*(год|лет)|спорт|зал|секц)/i.test(note)));

  const gentleReturnSuggested =
    hasLongBreak || sports.some((s) => s.status === 'recent_break' && s.durationMonths >= 12);

  const hasActiveSport = activeSports.length > 0 || noteMentionsActiveNow;
  const activeSportBonusKcal = hasActiveSport
    ? Math.min(300, Math.max(150, activeSports.length * 180))
    : 0;
  const activeSportBonusWaterMl = hasActiveSport
    ? Math.min(500, Math.max(300, activeSports.length * 350))
    : 0;

  // 2. Чувствительные зоны суставов (из тегов И из текста)
  const sensitiveJoints: SensitiveJointFlags = {
    knees: factors.has('sensitive_knees') || /(колен|мениск|связк.*ног)/i.test(note),
    ankles: factors.has('sensitive_ankles') || /(голеностоп|лодыжк|ахилл)/i.test(note),
    shoulders: factors.has('sensitive_shoulders') || /(плеч|ротатор|сустав.*плеч)/i.test(note),
    lowerBack:
      factors.has('sensitive_lower_back') || /(поясниц|спина бол|протруз|грыж)/i.test(note),
    wrists: factors.has('sensitive_wrists') || /(запяст|кист.*бол)/i.test(note),
  };

  const upperBodyEmphasis =
    (hasLegDominantSport && !hasUpperDominantSport) ||
    factors.has('strong_legs_focus_upper') ||
    noteMentionsUpperFocus;

  const lowerBodyEmphasis = hasUpperDominantSport && !hasLegDominantSport;
  const posteriorChainPriority =
    hasLegDominantSport || sensitiveJoints.knees || sensitiveJoints.ankles;
  const controlledTempoPriority = hasMartialArts;
  const rotatorCuffPriority = hasRotatorSport || sensitiveJoints.shoulders;

  const hasBackground = sports.length > 0 || factors.size > 0 || note.trim().length >= 3;

  // 3. Короткий бейдж для Паспорта тела
  let summaryBadge: string | null = null;
  if (sports.length > 0) {
    const primary = [...sports].sort((a, b) => b.durationMonths - a.durationMonths)[0];
    const name = getSportDisplayName(primary);
    const dur = formatSportDuration(primary.durationMonths);
    const suffix = primary.status === 'active' ? 'активно' : 'возврат';
    summaryBadge = `${name} ${dur} · ${suffix}`;
  } else if (factors.size > 0) {
    const first = [...factors][0];
    summaryBadge = BODY_FACTOR_LABELS[first];
  } else if (note.trim().length >= 3) {
    summaryBadge = muscleMemoryActive ? 'Возврат после спорта' : 'Учтён личный опыт';
  }

  // 4. Конкретные понятные пункты «Как учтён твой опыт»
  const programInsights: string[] = [];

  if (upperBodyEmphasis) {
    const legSportEntry = sports.find((s) => legDominantSports.includes(s.sport));
    const sportLabel = legSportEntry
      ? getSportGenitiveName(legSportEntry)
      : 'бегового/игрового спорта';
    programInsights.push(
      `Сильная база ног после ${sportLabel} — добавили акцент на развитие верха тела (спина, грудь, плечи, руки).`,
    );
  }
  if (posteriorChainPriority) {
    programInsights.push(
      'В дни ног вместо избыточных многоповторных приседаний — силовая база, задняя поверхность бедра, ягодицы и стабилизация коленей и голеностопа.',
    );
  }
  if (lowerBodyEmphasis) {
    programInsights.push(
      'Развитый верх тела уже есть — сбалансировали программу акцентом на ноги и мобильность плечевого пояса.',
    );
  }
  if (muscleMemoryActive) {
    programInsights.push(
      'Учтена мышечная память: на первые 1–2 недели заложен умеренный объём (3 рабочих подхода) для уверенного возврата к рабочим весам.',
    );
  } else if (gentleReturnSuggested) {
    programInsights.push(
      'После перерыва заложен плавный возврат с запасом 2–3 повторения в подходе, чтобы избежать сильной мышечной усталости.',
    );
  }
  if (controlledTempoPriority) {
    programInsights.push(
      'Опыт единоборств учтён: акцент на подконтрольный силовой темп и баланс мышц-антагонистов.',
    );
  }
  if (rotatorCuffPriority && !sensitiveJoints.shoulders) {
    programInsights.push('Добавлена профилактика плечевого пояса и задних дельт в разминку.');
  }

  const jointLabels: string[] = [];
  if (sensitiveJoints.knees)
    jointLabels.push('колени (без ударных и болезненных глубоких выпадов)');
  if (sensitiveJoints.ankles) jointLabels.push('голеностоп (устойчивые стойки и мобилизация)');
  if (sensitiveJoints.shoulders)
    jointLabels.push('плечи (исключены травмоопасные тяги к подбородку и глубокие брусья)');
  if (sensitiveJoints.lowerBack) jointLabels.push('поясница (приоритет опоры и стабилизации кора)');
  if (sensitiveJoints.wrists) jointLabels.push('запястья (щадящий хват и меньше узких упоров)');
  if (jointLabels.length > 0) {
    programInsights.push(`Щадящий подбор под суставы: ${jointLabels.join('; ')}.`);
  }

  if (hasActiveSport) {
    programInsights.push(
      `Учтена текущая спортивная нагрузка: +${activeSportBonusKcal} ккал и +${activeSportBonusWaterMl} мл воды в авто-нормах.`,
    );
  }

  // 5. Целевые разминочные движения под спортивный фон и суставы
  const extraWarmupMovements: SmartWarmupMovement[] = [];
  if (posteriorChainPriority || sensitiveJoints.knees || sensitiveJoints.ankles) {
    extraWarmupMovements.push({
      id: 'wu-bg-ankle-knee-hip',
      title: 'Мобилизация голеностопа, коленей и таза',
      cue: 'Плавные круги стопой, мягкие перекаты колена по носку и раскрытие тазобедренных (под игровой/беговой фон)',
      durationSec: 40,
      group: 'legs',
    });
  }
  if (rotatorCuffPriority || sensitiveJoints.shoulders) {
    extraWarmupMovements.push({
      id: 'wu-bg-rotators',
      title: 'Активация ротаторов и лопаток',
      cue: 'Внешние вращения плеч с прижатыми локтями + круги лопатками (бережно для плечевых суставов)',
      durationSec: 35,
      group: 'shoulders',
    });
  }
  if (sensitiveJoints.lowerBack) {
    extraWarmupMovements.push({
      id: 'wu-bg-pelvic-tilt',
      title: 'Мягкая разминка поясницы и таза',
      cue: 'Кошка-корова + плавные наклоны таза без резких прогибов',
      durationSec: 35,
      group: 'core',
    });
  }
  if (sensitiveJoints.wrists) {
    extraWarmupMovements.push({
      id: 'wu-bg-wrists',
      title: 'Разминка и мобилизация запястий',
      cue: 'Круги кистями, мягкая волна в замке и лёгкая опора ладонями',
      durationSec: 30,
      group: 'general',
    });
  }

  // 6. Короткая сводка для ИИ-промптов
  const sportText = sports
    .map(
      (s) =>
        `${getSportDisplayName(s)} (${formatSportDuration(s.durationMonths)}, ${SPORT_STATUS_LABELS[s.status]})`,
    )
    .join('; ');
  const factorText = [...factors].map((f) => BODY_FACTOR_LABELS[f]).join(', ');
  const promptParts = [
    sportText ? `Спортивный опыт: ${sportText}` : '',
    factorText ? `Особенности тела: ${factorText}` : '',
    bg.experienceNote.trim() ? `Заметка пользователя: «${bg.experienceNote.trim()}»` : '',
  ].filter(Boolean);

  return {
    hasBackground,
    muscleMemoryActive,
    gentleReturnSuggested,
    hasActiveSport,
    activeSportBonusKcal,
    activeSportBonusWaterMl,
    upperBodyEmphasis,
    lowerBodyEmphasis,
    posteriorChainPriority,
    controlledTempoPriority,
    rotatorCuffPriority,
    sensitiveJoints,
    summaryBadge,
    programInsights: programInsights.slice(0, 4),
    extraWarmupMovements: extraWarmupMovements.slice(0, 2),
    promptSummary: promptParts.join('. '),
  };
}

/**
 * Оценивает, конфликтует ли упражнение с отмеченными чувствительными суставами пользователя.
 * Используется в генераторе программ, авто-регрессии и быстрой 1-тап замене.
 */
export function checkExerciseJointSafety(
  exercise: Exercise,
  joints: SensitiveJointFlags,
): { avoid: boolean; penalty: number; reason?: string } {
  const n = exercise.name.toLowerCase();
  const d = exercise.diagram;

  if (joints.knees) {
    if (/(прыж|пистолет|выпрыг)/i.test(n)) {
      return { avoid: true, penalty: 100, reason: 'Высокая ударная нагрузка на колени' };
    }
    if (d === 'bulgarian-split' || d === 'wall-sit' || /болгар|сисси|глубок.*выпад/i.test(n)) {
      return {
        avoid: true,
        penalty: 60,
        reason: 'Щадим колени — выбираем заднюю цепь или устойчивую базу',
      };
    }
  }

  if (joints.ankles) {
    if (/(прыж|выпрыг|на одной ноге)/i.test(n)) {
      return { avoid: true, penalty: 70, reason: 'Нестабильная опора для голеностопа' };
    }
  }

  if (joints.shoulders) {
    if (
      d === 'upright-row' ||
      d === 'bench-dip' ||
      /подбородк|обратн.*отжим|брусь|за голову/i.test(n)
    ) {
      return { avoid: true, penalty: 80, reason: 'Повышенная нагрузка на передний отдел плеча' };
    }
  }

  if (joints.lowerBack) {
    if (d === 'superman' || /(гиперэкстенз|доброе утро|наклон.*штангой.*спин)/i.test(n)) {
      return { avoid: true, penalty: 65, reason: 'Бережём поясницу от лишнего разгибания' };
    }
  }

  if (joints.wrists) {
    if (d === 'narrow-pushup' || d === 'pike-pushup' || /алмаз|узк.*отжим|на кулак/i.test(n)) {
      return { avoid: true, penalty: 60, reason: 'Сильный изгиб запястья в упоре' };
    }
  }

  return { avoid: false, penalty: 0 };
}
