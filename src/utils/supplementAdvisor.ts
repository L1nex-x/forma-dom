import { calculateDailyNutritionTotals } from '../data/nutrition';
import { getSupplementTimingDetail } from '../data/supplements';
import type { AppState, SupplementItem, SupplementTiming } from '../types/app';
import { computeAutoCreatineGrams, getLatestWeightKg } from './autoNorms';
import { parseDateKey, toDateKey } from './dates';

export interface SupplementProtocol {
  id: string;
  name: string;
  /** Короткий бейдж времени приёма прямо в списке (например: «Утром · с завтраком») */
  timingBadge: string;
  /** Точная дозировка под вес и возраст пользователя */
  exactDose: string;
  /** Когда лучше принимать */
  whenToTake: string;
  /** С чем пить и как лучше усваивается */
  howToTake: string;
  /** Чего избегать и частые ошибки */
  avoidMistakes: string;
}

export interface SupplementRecommendation {
  supplementId: string;
  title: string;
  priority: 'core' | 'helpful';
  priorityLabel: string;
  reason: string;
  protocol: SupplementProtocol;
}

export interface SupplementAdviceReport {
  isTeen: boolean;
  ageSafetyNote: string | null;
  avgProtein7d: number | null;
  proteinGapG: number;
  avgSleep7dMin: number | null;
  recommendations: SupplementRecommendation[];
}

/**
 * Полный протокол «Как правильно пить» для каждой добавки в каталоге
 * (адаптируется под актуальный вес и возраст пользователя).
 */
export function getSupplementProtocol(
  item: Pick<SupplementItem, 'id' | 'name' | 'dose'> & { timing?: SupplementTiming },
  weightKg: number,
  age: number,
): SupplementProtocol {
  const creatineG = computeAutoCreatineGrams(weightKg);
  const timingBadge = getSupplementTimingDetail({
    id: item.id,
    timing: item.timing ?? 'any',
  });

  switch (item.id) {
    case 'creatine':
      return {
        id: item.id,
        name: item.name,
        timingBadge,
        exactDose: `${creatineG} г / день (авторасчёт на ${weightKg.toFixed(0)} кг)`,
        whenToTake:
          'Каждый день, включая дни отдыха — лучше после тренировки или после плотного приёма пищи.',
        howToTake:
          'Размешай моногидрат в 200–300 мл тёплой воды, сока или с едой (углеводы помогают усвоению). Фаза «загрузки» по 20 г НЕ нужна.',
        avoidMistakes:
          'Не пропускай дни отдыха (эффект накопительный за 2–3 недели) и держи дневную норму воды — иначе возможна сухость и спазмы.',
      };

    case 'vitamin-d3':
      return {
        id: item.id,
        name: item.name,
        timingBadge,
        exactDose:
          age < 18
            ? '1000–2000 МЕ / день (профилактика)'
            : '2000 МЕ / день (выше — только по анализу 25(OH)D)',
        whenToTake: 'Утром или в обед во время самого сытного приёма пищи.',
        howToTake:
          'Витамин жирорастворимый — принимай строго с едой, где есть жиры (сыр, яйца, орехи, оливковое масло или Омега-3).',
        avoidMistakes:
          'Не пей натощак (усвоится слабо) и не пей поздно вечером — у части людей бодрит и ухудшает засыпание.',
      };

    case 'omega-3':
      return {
        id: item.id,
        name: item.name,
        timingBadge,
        exactDose: '1000 мг рыбьего жира (~300–600 мг EPA+DHA в день)',
        whenToTake: 'Во время обеда или ужина вместе с основной едой.',
        howToTake:
          'Запивай водой прямо в середине приёма пищи (отлично сочетается с витамином D3). Храни банку в прохладном тёмном месте.',
        avoidMistakes:
          'Не принимай на пустой желудок — это частая причина рыбной отрыжки и дискомфорта.',
      };

    case 'magnesium':
      return {
        id: item.id,
        name: item.name,
        timingBadge,
        exactDose: age < 18 ? '200–300 мг элементарного магния' : '300–400 мг элементарного магния',
        whenToTake: 'Вечером после ужина или за 40–60 минут до сна.',
        howToTake:
          'Лучше всего усваиваются глицинат (для сна и нервной системы) или цитрат (для мышц). Запивай стаканом воды.',
        avoidMistakes:
          'Избегай дешёвого оксида магния (слабое усвоение) и не совмещай в один приём с высокими дозами кальция или железа.',
      };

    case 'protein':
      return {
        id: item.id,
        name: item.name,
        timingBadge,
        exactDose: '1 мерная ложка (25–30 г порошка ≈ 20–24 г чистого белка)',
        whenToTake:
          'В любой момент дня, когда не удаётся добрать белок обычной едой (после тренировки или на перекус).',
        howToTake:
          'Размешай в 250–300 мл воды, молока или добавь прямо в овсянку / творог. Это обычная концентрированная еда, не «химия».',
        avoidMistakes:
          'Не заменяй им полноценные приёмы пищи целиком — держи минимум 70% белка из обычных продуктов (курица, творог, сыр, йогурт).',
      };

    case 'multivitamin':
      return {
        id: item.id,
        name: item.name,
        timingBadge,
        exactDose: '1 таблетка / капсула в день строго по инструкции на банке',
        whenToTake: 'Утром сразу после завтрака.',
        howToTake:
          'Запивай чистой водой, а не крепким чаем или кофе (танины ухудшают усвоение железа и части минералов).',
        avoidMistakes:
          'Не совмещай с отдельными высокими дозами тех же витаминов (A, D, цинк), чтобы не допустить передозировки.',
      };

    case 'zinc':
      return {
        id: item.id,
        name: item.name,
        timingBadge,
        exactDose:
          age < 18 ? '10–15 мг / день курсом 4–6 недель' : '15 мг / день курсом 1–2 месяца',
        whenToTake: 'После плотного ужина или обеда.',
        howToTake:
          'Предпочтительны хелатные формы (пиколинат, бисглицинат, цитрат) — они мягче для желудка и лучше усваиваются.',
        avoidMistakes:
          'Никогда не пей цинк натощак — почти гарантированно вызывает тошноту. Не превышай дозу и не пей без перерывов месяцами.',
      };

    case 'vitamin-c':
      return {
        id: item.id,
        name: item.name,
        timingBadge,
        exactDose: '250–500 мг / день в сезон простуд или при нехватке овощей/фруктов',
        whenToTake: 'Утром или днём после еды.',
        howToTake:
          'Запивай достаточным количеством воды; при чувствительном желудке выбирай буферизованную форму (аскорбат натрия).',
        avoidMistakes:
          'Не пей мегадозы 2000+ мг без назначения врача — лишнее просто выводится и раздражает ЖКТ.',
      };

    case 'electrolytes':
      return {
        id: item.id,
        name: item.name,
        timingBadge,
        exactDose: '1 порция (саше / шипучая таблетка) на 500–700 мл воды',
        whenToTake: 'Во время длинной жаркой тренировки (> 60 мин) или при сильном потоотделении.',
        howToTake:
          'Пей небольшими глотками в течение тренировки — восполняет натрий, калий и магний без тяжести в желудке.',
        avoidMistakes:
          'На коротких спокойных домашних тренировках 30–40 мин достаточно обычной чистой воды.',
      };

    default:
      return {
        id: item.id,
        name: item.name,
        timingBadge,
        exactDose: item.dose || 'По инструкции на упаковке',
        whenToTake: 'В стабильное время каждый день, чтобы не забывать.',
        howToTake:
          'Большинство витаминов и минералов лучше усваиваются после еды со стаканом обычной чистой воды.',
        avoidMistakes:
          'Не запивай добавки крепким чаем/кофе и не превышай рекомендованную производителем или врачом дозировку.',
      };
  }
}

/**
 * Советник добавок (v5.0):
 * оценивает цель, возраст, вес, 7-дневный дневник белка, сна и нелюбимые продукты.
 * Жёсткое правило безопасности для < 18 лет: никаких стимуляторов, предтренов, жиросжигателей и бустеров.
 */
export function computeSupplementAdvice(
  state: AppState,
  todayKey: string = toDateKey(),
): SupplementAdviceReport {
  const age = state.profile.age;
  const isTeen = age < 18;
  const weightKg = getLatestWeightKg(state.weightEntries, state.profile.startWeightKg);
  const today = parseDateKey(todayKey);

  // Анализируем последние 7 дней питания и сна
  let proteinDays = 0;
  let proteinSum = 0;
  let sleepDays = 0;
  let sleepSum = 0;

  for (let i = 0; i < 7; i += 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const dk = toDateKey(d);
    const dayLog = state.dailyLogs[dk];
    if (!dayLog) continue;

    const totals = calculateDailyNutritionTotals(
      dayLog.selectedMealPlanId,
      dayLog.mealsDone,
      dayLog.freeFoodEntries,
    );
    if (totals.kcal >= 400) {
      proteinDays += 1;
      proteinSum += totals.protein;
    }
    if (dayLog.sleep?.durationMinutes && dayLog.sleep.durationMinutes >= 180) {
      sleepDays += 1;
      sleepSum += dayLog.sleep.durationMinutes;
    }
  }

  const avgProtein7d = proteinDays >= 2 ? Math.round(proteinSum / proteinDays) : null;
  const proteinTarget = state.profile.proteinMin;
  const proteinGapG = avgProtein7d !== null ? Math.max(0, proteinTarget - avgProtein7d) : 0;
  const avgSleep7dMin = sleepDays >= 2 ? Math.round(sleepSum / sleepDays) : null;

  const dislikesFish = state.dislikedFoods.some((f) => /рыб|лосос|тунец|скумбр|сельдь/i.test(f));
  const goal = state.profile.goal ?? 'tone';

  const recs: SupplementRecommendation[] = [];

  // 1. Креатин моногидрат — база с самым сильным доказанным эффектом для силы и массы
  if (goal === 'bulk' || goal === 'strength' || goal === 'recomp' || goal === 'tone') {
    const creatineItem = state.supplements.find((s) => s.id === 'creatine') ?? {
      id: 'creatine',
      name: 'Креатин',
      dose: `${computeAutoCreatineGrams(weightKg)} г`,
    };
    recs.push({
      supplementId: 'creatine',
      title: 'Креатин моногидрат',
      priority: 'core',
      priorityLabel: 'База №1',
      reason: `Безопасная доказанная добавка для роста силы и выносливости подходов. Твоя норма на ${weightKg.toFixed(0)} кг — ${computeAutoCreatineGrams(weightKg)} г/день.`,
      protocol: getSupplementProtocol(creatineItem, weightKg, age),
    });
  }

  // 2. Протеин — если реально не добирается белок по дневнику за 7 дней (или цель набор/рельеф)
  if (proteinGapG >= 18 || (avgProtein7d === null && (goal === 'bulk' || goal === 'cut'))) {
    const proteinItem = state.supplements.find((s) => s.id === 'protein') ?? {
      id: 'protein',
      name: 'Протеин / Гейнер',
      dose: '1 порция',
    };
    recs.push({
      supplementId: 'protein',
      title: 'Сывороточный протеин',
      priority: proteinGapG >= 25 ? 'core' : 'helpful',
      priorityLabel: proteinGapG >= 25 ? 'Закроет дефицит белка' : 'Удобный добор белка',
      reason:
        proteinGapG >= 18 && avgProtein7d !== null
          ? `За 7 дней в среднем ${avgProtein7d} г белка при цели от ${proteinTarget} г (не хватает ~${proteinGapG} г). 1 порция легко закрывает пробел.`
          : 'Удобный быстрый способ добрать 20–24 г белка в загруженные дни без готовки.',
      protocol: getSupplementProtocol(proteinItem, weightKg, age),
    });
  }

  // 3. Витамин D3 — базовая профилактика в РФ/СНГ осенью-весной
  const d3Item = state.supplements.find((s) => s.id === 'vitamin-d3') ?? {
    id: 'vitamin-d3',
    name: 'Витамин D3',
    dose: '2000 МЕ',
  };
  recs.push({
    supplementId: 'vitamin-d3',
    title: 'Витамин D3',
    priority: 'core',
    priorityLabel: 'База для тонуса',
    reason:
      'Поддерживает иммунитет, энергию и усвоение кальция — особенно при учёбе/работе в помещении и малосолнечном климате.',
    protocol: getSupplementProtocol(d3Item, weightKg, age),
  });

  // 4. Омега-3 — особенно актуально, если пользователь не ест рыбу!
  if (dislikesFish || recs.length < 4) {
    const omegaItem = state.supplements.find((s) => s.id === 'omega-3') ?? {
      id: 'omega-3',
      name: 'Омега-3',
      dose: '1000 мг',
    };
    recs.push({
      supplementId: 'omega-3',
      title: 'Омега-3 (EPA + DHA)',
      priority: dislikesFish ? 'core' : 'helpful',
      priorityLabel: dislikesFish ? 'Вместо рыбы в рационе' : 'Для суставов и сердца',
      reason: dislikesFish
        ? 'В твоём списке исключений есть рыба — капсулы Омега-3 спокойно закрывают потребность в полезных жирных кислотах.'
        : 'Снижает фоновое воспаление после тренировок и поддерживает сосуды и суставы.',
      protocol: getSupplementProtocol(omegaItem, weightKg, age),
    });
  }

  // 5. Магний — если сон проседает или высокая тренировочная нагрузка
  if ((avgSleep7dMin !== null && avgSleep7dMin < 440) || state.profile.workoutsPerWeek >= 4) {
    const mgItem = state.supplements.find((s) => s.id === 'magnesium') ?? {
      id: 'magnesium',
      name: 'Магний',
      dose: '400 мг',
    };
    recs.push({
      supplementId: 'magnesium',
      title: 'Магний (глицинат / цитрат)',
      priority: avgSleep7dMin !== null && avgSleep7dMin < 420 ? 'core' : 'helpful',
      priorityLabel: 'Сон и восстановление',
      reason:
        avgSleep7dMin !== null && avgSleep7dMin < 440
          ? `Средний сон за неделю ${(avgSleep7dMin / 60).toFixed(1).replace('.', ',')} ч — магний вечером помогает нервной системе быстрее расслабиться.`
          : 'Поддерживает нервную систему и снижает мышечное напряжение при 4+ тренировках в неделю.',
      protocol: getSupplementProtocol(mgItem, weightKg, age),
    });
  }

  return {
    isTeen,
    ageSafetyNote: isTeen
      ? 'До 18 лет главный приоритет — обычная еда, вода и сон. Никаких стимуляторов, предтренов и жиросжигателей; перед приёмом добавок обсуди выбор с родителями или врачом.'
      : null,
    avgProtein7d,
    proteinGapG,
    avgSleep7dMin,
    recommendations: recs.slice(0, 4),
  };
}
