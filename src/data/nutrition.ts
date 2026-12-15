import type { MealPlan, MealPlanId } from '../types/app';

export const MACRO_TARGETS = {
  kcal: '2700–2850',
  kcalNumeric: 2775,
  protein: '100–115 г',
  proteinNumeric: 110,
  fat: '70–85 г',
  carbs: '370–415 г',
  waterLiters: 2.5,
  creatineGrams: '3–5 г',
};

/** Предзаполненный список нелюбимых продуктов — можно свободно менять в настройках */
export const DEFAULT_DISLIKED_FOODS: string[] = [
  'рыба',
  'сосиски',
  'колбаса',
  'красное мясо',
  'печень',
];

function fmtKcal(n: number): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function buildPlan(
  id: MealPlanId,
  weekdayIndex: number,
  name: string,
  shortName: string,
  meals: MealPlan['meals'],
): MealPlan {
  const totalKcal = meals.reduce((s, m) => s + m.approxKcal, 0);
  const totalProtein = meals.reduce((s, m) => s + m.approxProtein, 0);
  return {
    id,
    weekdayIndex,
    name,
    shortName,
    totalKcal,
    totalProtein,
    totals: `${fmtKcal(totalKcal)} ккал · ${totalProtein} г Б`,
    meals,
  };
}

/**
 * 7-дневная сетка рационов по чистым дням недели (Пн–Вс):
 * — без вычурных названий пресетов;
 * — сохранены ID приёмов (cl-*, lv-*, hm-*, wk-*) для 100% совместимости со старой историей;
 * — базовый набор исключает рыбу, красное мясо, колбасу, сосиски и печень, и дополнительно проверяется фильтром нелюбимых продуктов.
 */
export const MEAL_PLANS: Record<MealPlanId, MealPlan> = {
  mon: buildPlan('mon', 1, 'Понедельник', 'Пн', [
    {
      id: 'cl-1',
      time: '07:10',
      label: 'Завтрак',
      description:
        'Овсянка (60 г хлопьев) на молоке (200 мл) + 10 г сливочного масла + 1 ч. л. мёда + горячий бутерброд с сыром (1 кусок хлеба + 35 г сыра).',
      approxMacros: '~720 ккал · 26 г Б',
      approxKcal: 720,
      approxProtein: 26,
    },
    {
      id: 'cl-2',
      time: '11:00',
      label: 'Перекус',
      description: 'Питьевой йогурт (280–300 мл) + 1 банан (или 30 г арахиса).',
      approxMacros: '~350 ккал · 11 г Б',
      approxKcal: 350,
      approxProtein: 11,
      tip: 'Удобно взять с собой без контейнеров.',
    },
    {
      id: 'cl-3',
      time: '13:30',
      label: 'Обед',
      description:
        'Гарнир (макароны / рис / гречка / пюре) + куриное блюдо + суп или салат + кусок хлеба + чай/компот.',
      approxMacros: '~650 ккал · 25 г Б',
      approxKcal: 650,
      approxProtein: 25,
    },
    {
      id: 'cl-4',
      time: '17:00',
      label: 'Полдник',
      description:
        'Макароны (80 г сухих ≈ 220 г варёных) + 150 г готовой курицы + 20 г тёртого сыра + огурец/помидор.',
      approxMacros: '~600 ккал · 45 г Б',
      approxKcal: 600,
      approxProtein: 45,
    },
    {
      id: 'cl-5',
      time: '20:30',
      label: 'Ужин',
      description: 'Греческий йогурт (200 г) + банан + 2–3 овсяных печенья или 1 ч. л. мёда.',
      approxMacros: '~440 ккал · 20 г Б',
      approxKcal: 440,
      approxProtein: 20,
      hasCreatine: true,
    },
  ]),

  tue: buildPlan('tue', 2, 'Вторник', 'Вт', [
    {
      id: 'lv-1',
      time: '07:10',
      label: 'Завтрак',
      description:
        '2 горячих бутерброда с сыром (2 куска хлеба + 50 г сыра + 10 г масла) + йогурт (150 г) + банан + какао на молоке или чай.',
      approxMacros: '~740 ккал · 27 г Б',
      approxKcal: 740,
      approxProtein: 27,
    },
    {
      id: 'lv-2',
      time: '11:00',
      label: 'Перекус',
      description: '40 г арахиса или орехов + 1 творожный сырок (или яблоко).',
      approxMacros: '~380 ккал · 13 г Б',
      approxKcal: 380,
      approxProtein: 13,
    },
    {
      id: 'lv-3',
      time: '13:30',
      label: 'Обед',
      description: 'Первое + гарнир + курица/запеканка + кусок хлеба + напиток.',
      approxMacros: '~650 ккал · 25 г Б',
      approxKcal: 650,
      approxProtein: 25,
    },
    {
      id: 'lv-4',
      time: '17:00',
      label: 'Полдник',
      description:
        'Горячие конвертики из лаваша: 1 лист лаваша (75 г) + 120 г готовой курицы + 40 г сыра + 1 ст. л. сметаны/греческого йогурта + огурец.',
      approxMacros: '~615 ккал · 42 г Б',
      approxKcal: 615,
      approxProtein: 42,
    },
    {
      id: 'lv-5',
      time: '20:30',
      label: 'Ужин',
      description:
        'Рис или гречка (~200 г готового) с 10 г масла + 90 г курицы (либо 2 сырных тоста + стакан ряженки/молока 250 мл).',
      approxMacros: '~470 ккал · 23 г Б',
      approxKcal: 470,
      approxProtein: 23,
      hasCreatine: true,
    },
  ]),

  wed: buildPlan('wed', 3, 'Среда', 'Ср', [
    {
      id: 'hm-1',
      time: '07:10',
      label: 'Завтрак',
      description:
        'Гречка с молоком (70 г сухой гречки + 200 мл молока + 10 г масла) + 35 г сыра + кусок хлеба с мёдом или яблоко.',
      approxMacros: '~680 ккал · 25 г Б',
      approxKcal: 680,
      approxProtein: 25,
    },
    {
      id: 'hm-2',
      time: '11:00',
      label: 'Перекус',
      description: 'Питьевой йогурт или ряженка (300 мл) + 2–3 овсяных печенья.',
      approxMacros: '~360 ккал · 11 г Б',
      approxKcal: 360,
      approxProtein: 11,
    },
    {
      id: 'hm-3',
      time: '13:30',
      label: 'Обед',
      description: 'Гарнир (рис/картофель/гречка) + куриное блюдо + суп или овощной салат + хлеб.',
      approxMacros: '~650 ккал · 25 г Б',
      approxKcal: 650,
      approxProtein: 25,
    },
    {
      id: 'hm-4',
      time: '17:00',
      label: 'Полдник',
      description:
        'Варёный или запечённый картофель (270 г) с 1 ст. л. сметаны + 150 г тушёного куриного бедра + свежие овощи.',
      approxMacros: '~630 ккал · 36 г Б',
      approxKcal: 630,
      approxProtein: 36,
    },
    {
      id: 'hm-5',
      time: '20:30',
      label: 'Ужин',
      description:
        'Греческий йогурт или мягкий творог (200 г) + 1 банан + 20 г орехов + 1 ч. л. мёда.',
      approxMacros: '~480 ккал · 22 г Б',
      approxKcal: 480,
      approxProtein: 22,
      hasCreatine: true,
    },
  ]),

  thu: buildPlan('thu', 4, 'Четверг', 'Чт', [
    {
      id: 'th-1',
      time: '07:10',
      label: 'Завтрак',
      description:
        'Творог 5% (180 г) + 2 ст. л. сметаны/йогурта + 1 банан + 1 ч. л. мёда + кусок хлеба с сыром (30 г).',
      approxMacros: '~670 ккал · 38 г Б',
      approxKcal: 670,
      approxProtein: 38,
    },
    {
      id: 'th-2',
      time: '11:00',
      label: 'Перекус',
      description: 'Банан + 35 г жареного арахиса или грецких орехов + вода/чай.',
      approxMacros: '~340 ккал · 10 г Б',
      approxKcal: 340,
      approxProtein: 10,
    },
    {
      id: 'th-3',
      time: '13:30',
      label: 'Обед',
      description: 'Макароны или рис + куриная грудка/котлета + овощной салат + кусок хлеба.',
      approxMacros: '~660 ккал · 28 г Б',
      approxKcal: 660,
      approxProtein: 28,
    },
    {
      id: 'th-4',
      time: '17:00',
      label: 'Полдник',
      description:
        'Рис (80 г сухого) с куриным филе в сливочном соусе (140 г курицы + 1 ст. л. сметаны + щепотка сыра) + помидор.',
      approxMacros: '~640 ккал · 42 г Б',
      approxKcal: 640,
      approxProtein: 42,
    },
    {
      id: 'th-5',
      time: '20:30',
      label: 'Ужин',
      description:
        'Питьевой йогурт/кефир (300 мл) + 2 тоста с творожным сыром или твёрдым сыром (35 г).',
      approxMacros: '~430 ккал · 19 г Б',
      approxKcal: 430,
      approxProtein: 19,
      hasCreatine: true,
    },
  ]),

  fri: buildPlan('fri', 5, 'Пятница', 'Пт', [
    {
      id: 'fr-1',
      time: '07:10',
      label: 'Завтрак',
      description:
        'Овсяноблин или овсянка (65 г) на молоке (200 мл) + 40 г тёртого сыра + яблоко или банан.',
      approxMacros: '~690 ккал · 27 г Б',
      approxKcal: 690,
      approxProtein: 27,
    },
    {
      id: 'fr-2',
      time: '11:00',
      label: 'Перекус',
      description: 'Бутылочка йогурта (280 мл) + булочка/2 хлебца с сыром (25 г).',
      approxMacros: '~370 ккал · 14 г Б',
      approxKcal: 370,
      approxProtein: 14,
    },
    {
      id: 'fr-3',
      time: '13:30',
      label: 'Обед',
      description: 'Суп + гречка или картофель + куриное блюдо + хлеб + напиток.',
      approxMacros: '~650 ккал · 26 г Б',
      approxKcal: 650,
      approxProtein: 26,
    },
    {
      id: 'fr-4',
      time: '17:00',
      label: 'Полдник',
      description:
        'Шаурма домашняя: 1 тонкий лаваш + 140 г курицы + 30 г сыра + греческий йогурт + капуста и огурец.',
      approxMacros: '~610 ккал · 44 г Б',
      approxKcal: 610,
      approxProtein: 44,
    },
    {
      id: 'fr-5',
      time: '20:30',
      label: 'Ужин',
      description: 'Мягкий творог (180 г) + горсть ягод или банан + 2 овсяных печенья.',
      approxMacros: '~440 ккал · 21 г Б',
      approxKcal: 440,
      approxProtein: 21,
      hasCreatine: true,
    },
  ]),

  sat: buildPlan('sat', 6, 'Суббота', 'Сб', [
    {
      id: 'wk-1',
      time: '09:30',
      label: 'Завтрак',
      description:
        'Овсянка (70 г) на молоке с бананом и 20 г орехов + 40 г сыра (либо сырный омлет из 2 яиц + 2 тоста + йогурт 150 г).',
      approxMacros: '~750 ккал · 28 г Б',
      approxKcal: 750,
      approxProtein: 28,
    },
    {
      id: 'wk-2',
      time: '13:30',
      label: 'Обед',
      description:
        'Рис в сливочно-сырном соусе с курицей (100 г сухого риса + 150 г курицы + 1 ст. л. сметаны/масла + овощи).',
      approxMacros: '~730 ккал · 40 г Б',
      approxKcal: 730,
      approxProtein: 40,
    },
    {
      id: 'wk-3',
      time: '17:00',
      label: 'Полдник',
      description:
        '2 горячих сэндвича с сыром и курицей (или с сыром и помидором) + стакан молока/йогурта + фрукт.',
      approxMacros: '~580 ккал · 24 г Б',
      approxKcal: 580,
      approxProtein: 24,
    },
    {
      id: 'wk-4',
      time: '20:30',
      label: 'Ужин',
      description: 'Макароны (80 г сухих) с 35 г тёртого сыра + 100 г курицы + свежие овощи.',
      approxMacros: '~660 ккал · 38 г Б',
      approxKcal: 660,
      approxProtein: 38,
      hasCreatine: true,
    },
  ]),

  sun: buildPlan('sun', 0, 'Воскресенье', 'Вс', [
    {
      id: 'su-1',
      time: '09:30',
      label: 'Завтрак',
      description:
        'Творожная запеканка или сырники (200 г) со сметаной и мёдом + стакан молока или какао.',
      approxMacros: '~680 ккал · 34 г Б',
      approxKcal: 680,
      approxProtein: 34,
    },
    {
      id: 'su-2',
      time: '13:30',
      label: 'Обед',
      description:
        'Запечённый картофель (300 г) + 160 г запечённой курицы + салат из свежих огурцов/помидоров с 1 ч. л. масла.',
      approxMacros: '~700 ккал · 42 г Б',
      approxKcal: 700,
      approxProtein: 42,
    },
    {
      id: 'su-3',
      time: '17:00',
      label: 'Полдник',
      description: 'Греческий йогурт (200 г) + 30 г арахиса/орехов + 1 банан или яблоко.',
      approxMacros: '~470 ккал · 20 г Б',
      approxKcal: 470,
      approxProtein: 20,
    },
    {
      id: 'su-4',
      time: '20:30',
      label: 'Ужин',
      description:
        'Гречка (80 г сухой) с 10 г сливочного масла + 120 г курицы + 25 г сыра + овощи.',
      approxMacros: '~650 ккал · 36 г Б',
      approxKcal: 650,
      approxProtein: 36,
      hasCreatine: true,
    },
  ]),
};

export const MEAL_PLAN_ORDER: MealPlanId[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export const SUBSTITUTIONS = {
  carbs: [
    '80 г сухих макарон',
    '80 г сухого риса',
    '80 г сухой гречки',
    '280–300 г картофеля',
    '1,5 листа тонкого лаваша',
  ],
  proteins: [
    '120–150 г готовой курицы (грудка, бедро или домашние котлеты)',
    '200 г греческого йогурта + 40 г твёрдого сыра',
    '180 г творога 5% + горсть арахиса (30 г)',
  ],
  quickCalories: [
    'Горсть жареного арахиса (35–40 г) + банан → +340 ккал за 1 минуту',
    '2 горячих бутерброда с сыром + стакан молока/йогурта → +420 ккал без тяжести',
    '2 куска хлеба с арахисовой пастой + сладкий чай → +380 ккал',
  ],
};

/** Считает примерные ккал, Б, Ж, У за день (отмеченные приёмы плана + записанная еда) */
export function calculateDailyNutritionTotals(
  selectedMealPlanId: MealPlanId,
  mealsDone: Record<string, boolean>,
  freeFoodEntries: { kcal: number; protein: number; fat: number; carbs: number }[] = [],
): {
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  mealsCount: number;
  totalMeals: number;
} {
  const plan = MEAL_PLANS[selectedMealPlanId] ?? MEAL_PLANS.mon;

  let kcal = 0;
  let protein = 0;
  let fat = 0;
  let carbs = 0;
  let mealsCount = 0;

  for (const meal of plan.meals) {
    if (mealsDone[meal.id]) {
      mealsCount += 1;
      kcal += meal.approxKcal;
      protein += meal.approxProtein;
      const estFat = Math.round((meal.approxKcal * 0.27) / 9);
      const estCarbs = Math.max(
        0,
        Math.round((meal.approxKcal - meal.approxProtein * 4 - estFat * 9) / 4),
      );
      fat += estFat;
      carbs += estCarbs;
    }
  }

  for (const entry of freeFoodEntries) {
    kcal += entry.kcal;
    protein += entry.protein;
    fat += entry.fat;
    carbs += entry.carbs;
  }

  return {
    kcal: Math.round(kcal),
    protein: Math.round(protein),
    fat: Math.round(fat),
    carbs: Math.round(carbs),
    mealsCount,
    totalMeals: plan.meals.length,
  };
}
