import type { CafeteriaCatalogItem } from '../types/app';

export const CAFETERIA_CATEGORY_LABELS: Record<CafeteriaCatalogItem['category'], string> = {
  protein: 'Мясо / белок',
  garnish: 'Гарниры',
  first: 'Супы',
  salad: 'Салаты',
  bakery: 'Хлеб и выпечка',
  drink: 'Напитки',
};

/**
 * Типовые позиции студенческой столовой с ориентировочными КБЖУ на 100 г.
 * Чтобы добавить новое блюдо столовой — просто добавь объект в массив.
 */
export const CAFETERIA_CATALOG: CafeteriaCatalogItem[] = [
  // Белок
  {
    id: 'caf-chicken-cutlet',
    name: 'Куриная котлета',
    category: 'protein',
    defaultGrams: 100,
    kcalPer100g: 210,
    proteinPer100g: 16,
    tags: ['курица'],
  },
  {
    id: 'caf-chicken-fillet',
    name: 'Куриное филе / поджарка',
    category: 'protein',
    defaultGrams: 120,
    kcalPer100g: 175,
    proteinPer100g: 22,
    tags: ['курица'],
  },
  {
    id: 'caf-chicken-goulash',
    name: 'Гуляш с подливой',
    category: 'protein',
    defaultGrams: 150,
    kcalPer100g: 155,
    proteinPer100g: 13,
    tags: ['курица'],
  },
  {
    id: 'caf-curd-casserole',
    name: 'Творожная запеканка / сырник',
    category: 'protein',
    defaultGrams: 150,
    kcalPer100g: 190,
    proteinPer100g: 13,
    tags: ['творог'],
  },

  // Гарниры
  {
    id: 'caf-pasta',
    name: 'Макароны отварные',
    category: 'garnish',
    defaultGrams: 200,
    kcalPer100g: 140,
    proteinPer100g: 4.5,
    tags: ['макароны'],
  },
  {
    id: 'caf-buckwheat',
    name: 'Гречка отварная',
    category: 'garnish',
    defaultGrams: 200,
    kcalPer100g: 125,
    proteinPer100g: 4.5,
    tags: ['гречка'],
  },
  {
    id: 'caf-rice',
    name: 'Рис отварной',
    category: 'garnish',
    defaultGrams: 200,
    kcalPer100g: 135,
    proteinPer100g: 3,
    tags: ['рис'],
  },
  {
    id: 'caf-mash',
    name: 'Картофельное пюре',
    category: 'garnish',
    defaultGrams: 200,
    kcalPer100g: 110,
    proteinPer100g: 2.5,
    tags: ['картофель'],
  },

  // Супы
  {
    id: 'caf-chicken-soup',
    name: 'Куриный суп с лапшой',
    category: 'first',
    defaultGrams: 250,
    kcalPer100g: 55,
    proteinPer100g: 3.5,
    tags: ['курица', 'суп'],
  },
  {
    id: 'caf-borscht',
    name: 'Борщ / щи',
    category: 'first',
    defaultGrams: 250,
    kcalPer100g: 60,
    proteinPer100g: 2.5,
    tags: ['суп'],
  },

  // Салаты
  {
    id: 'caf-cabbage-salad',
    name: 'Салат из капусты',
    category: 'salad',
    defaultGrams: 100,
    kcalPer100g: 75,
    proteinPer100g: 1.5,
    tags: ['капуста'],
  },
  {
    id: 'caf-veg-salad',
    name: 'Овощной салат (огурец/помидор)',
    category: 'salad',
    defaultGrams: 120,
    kcalPer100g: 65,
    proteinPer100g: 1.2,
    tags: ['огурец', 'помидор'],
  },

  // Выпечка и хлеб
  {
    id: 'caf-bread',
    name: 'Хлеб (1–2 куска)',
    category: 'bakery',
    defaultGrams: 50,
    kcalPer100g: 250,
    proteinPer100g: 8,
    tags: ['хлеб'],
  },
  {
    id: 'caf-bun',
    name: 'Булочка / ватрушка',
    category: 'bakery',
    defaultGrams: 100,
    kcalPer100g: 310,
    proteinPer100g: 7.5,
    tags: ['выпечка'],
  },

  // Напитки
  {
    id: 'caf-compote',
    name: 'Компот / кисель',
    category: 'drink',
    defaultGrams: 200,
    kcalPer100g: 55,
    proteinPer100g: 0.2,
    tags: ['напиток'],
  },
  {
    id: 'caf-tea',
    name: 'Сладкий чай',
    category: 'drink',
    defaultGrams: 200,
    kcalPer100g: 32,
    proteinPer100g: 0,
    tags: ['напиток'],
  },
];

export function computeCafeteriaMacros(
  grams: number,
  kcalPer100g: number,
  proteinPer100g: number,
): { kcal: number; protein: number } {
  const safeGrams = Math.max(10, grams);
  return {
    kcal: Math.round((safeGrams / 100) * kcalPer100g),
    protein: Math.round((safeGrams / 100) * proteinPer100g),
  };
}
