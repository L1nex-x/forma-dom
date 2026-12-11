import type { MealPlan, MealPlanId, ShoppingCategory, ShoppingItem } from '../types/app';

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

export const MEAL_PLANS: Record<MealPlanId, MealPlan> = {
  classic: {
    id: 'classic',
    name: 'Классический учебный',
    shortName: 'Классический',
    tag: 'Будни · колледж',
    totals: '~2760 ккал · Б ~127 г',
    meals: [
      {
        id: 'cl-1',
        time: '07:10',
        label: 'Завтрак дома',
        description:
          'Овсянка (60 г хлопьев) на молоке (200 мл) + 10 г сливочного масла + 1 ч. л. мёда + 1 горячий бутерброд с сыром (1 кусок хлеба + 35 г сыра, 30 сек в микроволновке).',
        approxMacros: '~720 ккал · 26 г Б',
        approxKcal: 720,
        approxProtein: 26,
      },
      {
        id: 'cl-2',
        time: '11:00',
        label: 'Компактный перекус в колледже',
        description: 'Бутылочка питьевого йогурта (280–300 мл) + 1 банан (или 30 г арахиса).',
        approxMacros: '~350 ккал · 11 г Б',
        approxKcal: 350,
        approxProtein: 11,
        tip: 'Помещается в рюкзак без контейнеров.',
      },
      {
        id: 'cl-3',
        time: '13:30',
        label: 'Обед в столовой колледжа',
        description:
          'Гарнир (макароны / рис / гречка / пюре) + куриное блюдо + суп или салат + кусок хлеба + чай/компот.',
        approxMacros: '~650 ккал · 25 г Б',
        approxKcal: 650,
        approxProtein: 25,
      },
      {
        id: 'cl-4',
        time: '17:00',
        label: 'Полдник дома (до прогулки)',
        description:
          'Макароны (80 г сухих ≈ 220 г варёных) + 150 г готовой курицы + 20 г тёртого сыра + огурец/помидор.',
        approxMacros: '~600 ккал · 45 г Б',
        approxKcal: 600,
        approxProtein: 45,
      },
      {
        id: 'cl-5',
        time: '20:30',
        label: 'Ужин после тренировки',
        description:
          'Греческий йогурт (200 г) + порезанный туда банан + 2–3 овсяных печенья или 1 ч. л. мёда.',
        approxMacros: '~440 ккал · 20 г Б',
        approxKcal: 440,
        approxProtein: 20,
        hasCreatine: true,
      },
    ],
  },

  lavash: {
    id: 'lavash',
    name: 'Сырные лаваши (минимум готовки)',
    shortName: 'Сырные лаваши',
    tag: 'Быстрый день',
    totals: '~2855 ккал · Б ~130 г',
    meals: [
      {
        id: 'lv-1',
        time: '07:10',
        label: 'Завтрак дома',
        description:
          '2 горячих бутерброда с сыром (2 куска хлеба + 50 г сыра + 10 г масла) + баночка йогурта (150 г) + банан + сладкий чай или какао на молоке.',
        approxMacros: '~740 ккал · 27 г Б',
        approxKcal: 740,
        approxProtein: 27,
      },
      {
        id: 'lv-2',
        time: '11:00',
        label: 'Компактный перекус в колледже',
        description: '40 г арахиса/орехов + 1 творожный сырок (или булочка/пряник).',
        approxMacros: '~380 ккал · 13 г Б',
        approxKcal: 380,
        approxProtein: 13,
      },
      {
        id: 'lv-3',
        time: '13:30',
        label: 'Обед в столовой колледжа',
        description: 'Первое + гарнир + курица/запеканка + кусок хлеба + напиток.',
        approxMacros: '~650 ккал · 25 г Б',
        approxKcal: 650,
        approxProtein: 25,
      },
      {
        id: 'lv-4',
        time: '17:00',
        label: 'Полдник дома (7 мин на сковороде)',
        description:
          'Горячие конвертики из лаваша: 1 лист лаваша (70–80 г) + 120 г готовой курицы + 40 г сыра + 1 ст. л. сметаны/греческого йогурта + огурец/капуста.',
        approxMacros: '~615 ккал · 42 г Б',
        approxKcal: 615,
        approxProtein: 42,
      },
      {
        id: 'lv-5',
        time: '20:30',
        label: 'Ужин после тренировки',
        description:
          'Рис или гречка (~200 г готового) с 10 г масла + 80–100 г курицы (либо 2 сырных тоста + стакан ряженки/молока 250 мл).',
        approxMacros: '~470 ккал · 23 г Б',
        approxKcal: 470,
        approxProtein: 23,
        hasCreatine: true,
      },
    ],
  },

  homestyle: {
    id: 'homestyle',
    name: 'Домашняя гречка и картошка',
    shortName: 'Гречка и картошка',
    tag: 'Сытная классика',
    totals: '~2800 ккал · Б ~119 г',
    meals: [
      {
        id: 'hm-1',
        time: '07:10',
        label: 'Завтрак дома',
        description:
          'Гречка с молоком (70 г сухой гречки + 200 мл молока + 10 г масла) + 35 г сыра вприкуску + кусок хлеба с мёдом или яблоко.',
        approxMacros: '~680 ккал · 25 г Б',
        approxKcal: 680,
        approxProtein: 25,
      },
      {
        id: 'hm-2',
        time: '11:00',
        label: 'Компактный перекус в колледже',
        description: 'Питьевой йогурт или ряженка (300 мл) + 2–3 овсяных печенья.',
        approxMacros: '~360 ккал · 11 г Б',
        approxKcal: 360,
        approxProtein: 11,
      },
      {
        id: 'hm-3',
        time: '13:30',
        label: 'Обед в столовой колледжа',
        description: 'Стандартный обед в столовой (гарнир, курица/суп, хлеб, чай/компот).',
        approxMacros: '~650 ккал · 25 г Б',
        approxKcal: 650,
        approxProtein: 25,
      },
      {
        id: 'hm-4',
        time: '17:00',
        label: 'Полдник дома',
        description:
          'Варёный или запечённый картофель (250–300 г) с 1 ст. л. сметаны/масла + 150 г тушёного куриного бедра + салат из капусты/огурцов.',
        approxMacros: '~630 ккал · 36 г Б',
        approxKcal: 630,
        approxProtein: 36,
      },
      {
        id: 'hm-5',
        time: '20:30',
        label: 'Ужин после тренировки',
        description:
          'Греческий йогурт или мягкий творог (200 г) + 1 банан + 20 г орехов + 1 ч. л. мёда или варенья.',
        approxMacros: '~480 ккал · 22 г Б',
        approxKcal: 480,
        approxProtein: 22,
        hasCreatine: true,
      },
    ],
  },

  weekend: {
    id: 'weekend',
    name: 'Выходной день дома',
    shortName: 'Выходной',
    tag: 'Сб / Вс · без столовой',
    totals: '~2720 ккал · Б ~130 г',
    meals: [
      {
        id: 'wk-1',
        time: '09:30',
        label: 'Завтрак дома',
        description:
          'Без яиц: овсянка (70 г) на молоке с бананом и 20 г орехов + 40 г сыра. Или раз в неделю: сырный омлет из 2 яиц + 2 тоста + йогурт 150 г.',
        approxMacros: '~750 ккал · 28 г Б',
        approxKcal: 750,
        approxProtein: 28,
      },
      {
        id: 'wk-2',
        time: '13:30',
        label: 'Обед дома',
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
          '2 горячих сэндвича с сыром и курицей (или просто с сыром и помидором) + стакан молока/йогурта + яблоко или мандарины.',
        approxMacros: '~580 ккал · 24 г Б',
        approxKcal: 580,
        approxProtein: 24,
      },
      {
        id: 'wk-4',
        time: '20:30',
        label: 'Ужин',
        description:
          'Макароны (80 г сухих) с 35 г тёртого сыра + 100 г курицы (или куриная котлета) + свежие овощи.',
        approxMacros: '~660 ккал · 38 г Б',
        approxKcal: 660,
        approxProtein: 38,
        hasCreatine: true,
      },
    ],
  },
};

export const MEAL_PLAN_ORDER: MealPlanId[] = ['classic', 'lavash', 'homestyle', 'weekend'];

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
  cafeteriaRescue: {
    title: 'Что делать, если в столовой дали рыбу, сосиски или нелюбимое мясо?',
    text: 'Не давись и не пропускай обед: спокойно съешь гарнир, суп, кусок хлеба и компот (это уже нужные углеводы на пары). А дома к полднику или ужину просто докинь лишние +50 г курицы или баночку греческого йогурта — суточный белок полностью закроется.',
  },
};

export const SHOPPING_CATEGORY_LABELS: Record<ShoppingCategory, string> = {
  proteins: 'Белки',
  carbs: 'Сложные углеводы',
  fats: 'Жиры',
  produce: 'Овощи и фрукты',
  snacks: 'Перекусы в колледж и дома',
};

export const SHOPPING_CATEGORY_ORDER: ShoppingCategory[] = [
  'proteins',
  'carbs',
  'fats',
  'produce',
  'snacks',
];

export const DEFAULT_SHOPPING_ITEMS: ShoppingItem[] = [
  // Белки
  {
    id: 'sh-p1',
    category: 'proteins',
    name: 'Куриное филе бедра и/или грудки',
    note: '1–1,5 кг на неделю (бедро сочнее)',
    checked: false,
  },
  {
    id: 'sh-p2',
    category: 'proteins',
    name: 'Греческий йогурт (Teos / Epica / Савушкин)',
    note: '4–5 баночек, 7–10 г белка на 100 г',
    checked: false,
  },
  {
    id: 'sh-p3',
    category: 'proteins',
    name: 'Сыр твёрдый (Российский / Тильзитер / Гауда)',
    note: '300–400 г на неделю',
    checked: false,
  },
  {
    id: 'sh-p4',
    category: 'proteins',
    name: 'Мягкий творог или творог 5%',
    note: 'На чередование с йогуртом',
    checked: false,
  },

  // Сложные углеводы
  { id: 'sh-c1', category: 'carbs', name: 'Макароны из твёрдых сортов', checked: false },
  { id: 'sh-c2', category: 'carbs', name: 'Рис и гречка', checked: false },
  {
    id: 'sh-c3',
    category: 'carbs',
    name: 'Овсяные хлопья (варки 3–10 мин)',
    checked: false,
  },
  { id: 'sh-c4', category: 'carbs', name: 'Картофель', checked: false },
  {
    id: 'sh-c5',
    category: 'carbs',
    name: 'Хлеб (тостовый/зерновой) и тонкий лаваш',
    note: 'Для быстрых сырных конвертиков',
    checked: false,
  },

  // Жиры
  {
    id: 'sh-f1',
    category: 'fats',
    name: 'Сливочное и растительное масло',
    checked: false,
  },
  { id: 'sh-f2', category: 'fats', name: 'Сметана 15–20%', checked: false },
  {
    id: 'sh-f3',
    category: 'fats',
    name: 'Арахис / грецкие орехи / арахисовая паста',
    note: 'Лёгкий добор калорий',
    checked: false,
  },

  // Овощи и фрукты
  { id: 'sh-v1', category: 'produce', name: 'Бананы', note: '1–1,5 кг', checked: false },
  { id: 'sh-v2', category: 'produce', name: 'Яблоки и мандарины', checked: false },
  {
    id: 'sh-v3',
    category: 'produce',
    name: 'Огурцы, помидоры, капуста',
    checked: false,
  },
  {
    id: 'sh-v4',
    category: 'produce',
    name: 'Замороженная овощная смесь',
    note: 'На сковороду к курице за 5 мин',
    checked: false,
  },

  // Перекусы
  {
    id: 'sh-s1',
    category: 'snacks',
    name: 'Питьевые йогурты / ряженка (280–300 мл)',
    note: 'Компактно в рюкзак на пары',
    checked: false,
  },
  { id: 'sh-s2', category: 'snacks', name: 'Молоко (1–2 л)', checked: false },
  {
    id: 'sh-s3',
    category: 'snacks',
    name: 'Творожные сырки / овсяное печенье / пряники',
    checked: false,
  },
  { id: 'sh-s4', category: 'snacks', name: 'Мёд, варенье, какао-порошок', checked: false },
];

/** Считает примерные ккал, Б, Ж, У за день (отмеченные приёмы + столовая + свободный ввод) */
export function calculateDailyNutritionTotals(
  selectedMealPlanId: MealPlanId,
  mealsDone: Record<string, boolean>,
  cafeteriaEntries: { kcal: number; protein: number }[],
  freeFoodEntries: { kcal: number; protein: number; fat: number; carbs: number }[] = [],
): {
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  mealsCount: number;
  totalMeals: number;
} {
  const plan = MEAL_PLANS[selectedMealPlanId] ?? MEAL_PLANS.classic;
  const hasCafeteriaItems = cafeteriaEntries.length > 0;

  let kcal = 0;
  let protein = 0;
  let fat = 0;
  let carbs = 0;
  let mealsCount = 0;

  for (const meal of plan.meals) {
    if (mealsDone[meal.id]) {
      mealsCount += 1;
      const isCafeteriaMeal = meal.label.toLowerCase().includes('столов');
      if (!(isCafeteriaMeal && hasCafeteriaItems)) {
        kcal += meal.approxKcal;
        protein += meal.approxProtein;
        // Оценочные Ж и У для планового приёма (~26% ккал от жиров, остаток — углеводы)
        const estFat = Math.round((meal.approxKcal * 0.25) / 9);
        const estCarbs = Math.max(
          0,
          Math.round((meal.approxKcal - meal.approxProtein * 4 - estFat * 9) / 4),
        );
        fat += estFat;
        carbs += estCarbs;
      }
    }
  }

  for (const entry of cafeteriaEntries) {
    kcal += entry.kcal;
    protein += entry.protein;
    const estFat = Math.round((entry.kcal * 0.27) / 9);
    const estCarbs = Math.max(0, Math.round((entry.kcal - entry.protein * 4 - estFat * 9) / 4));
    fat += estFat;
    carbs += estCarbs;
  }

  for (const entry of freeFoodEntries) {
    kcal += entry.kcal;
    protein += entry.protein;
    fat += entry.fat;
    carbs += entry.carbs;
  }

  return { kcal, protein, fat, carbs, mealsCount, totalMeals: plan.meals.length };
}
