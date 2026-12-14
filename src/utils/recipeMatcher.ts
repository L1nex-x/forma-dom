import type { Recipe } from '../types/app';
import { findRecipeDislikedHits, normalizeRussianText } from './dislikedFoodsMatcher';

export interface RecipeMatchResult {
  recipe: Recipe;
  matchPercent: number;
  matchedTags: string[];
  missingTags: string[];
  dislikedHits: string[];
}

function normalizeToken(value: string): string {
  return normalizeRussianText(value);
}

/** Проверяет, содержит ли рецепт какие-либо продукты из списка нелюбимых (строго по цельным словам и омонимам) */
export function getRecipeDislikedHits(recipe: Recipe, dislikedFoods: string[]): string[] {
  return findRecipeDislikedHits(recipe, dislikedFoods);
}

/**
 * 100% офлайн-подбор блюд по выбранным ингредиентам:
 * считает процент совпадения, сортирует от лучшего к худшему,
 * выделяет недостающие продукты и учитывает список нелюбимого.
 */
export function matchRecipesByIngredients(
  recipes: Recipe[],
  selectedTags: string[],
  searchQuery: string,
  dislikedFoods: string[],
  hideDisliked: boolean,
): RecipeMatchResult[] {
  const queryTokens = searchQuery
    .split(/[,;]+/)
    .map(normalizeToken)
    .filter((token) => token.length >= 2);

  const normalizedSelected = Array.from(
    new Set([...selectedTags.map(normalizeToken), ...queryTokens]),
  );

  const results: RecipeMatchResult[] = [];

  for (const recipe of recipes) {
    const dislikedHits = getRecipeDislikedHits(recipe, dislikedFoods);
    if (hideDisliked && dislikedHits.length > 0) {
      continue;
    }

    if (normalizedSelected.length === 0) {
      results.push({
        recipe,
        matchPercent: 100,
        matchedTags: recipe.ingredientTags,
        missingTags: [],
        dislikedHits,
      });
      continue;
    }

    const matchedTags: string[] = [];
    const missingTags: string[] = [];

    for (const tag of recipe.ingredientTags) {
      const normTag = normalizeToken(tag);
      const isHit = normalizedSelected.some(
        (sel) => normTag.includes(sel) || sel.includes(normTag),
      );
      if (isHit) {
        matchedTags.push(tag);
      } else {
        missingTags.push(tag);
      }
    }

    const titleHit = normalizedSelected.some((sel) => normalizeToken(recipe.title).includes(sel));

    if (matchedTags.length === 0 && !titleHit) {
      continue;
    }

    const total = Math.max(1, recipe.ingredientTags.length);
    const matchPercent = Math.round((matchedTags.length / total) * 100);

    results.push({
      recipe,
      matchPercent: titleHit && matchPercent === 0 ? 50 : matchPercent,
      matchedTags,
      missingTags,
      dislikedHits,
    });
  }

  return results.sort((a, b) => {
    if (b.matchPercent !== a.matchPercent) return b.matchPercent - a.matchPercent;
    if (a.missingTags.length !== b.missingTags.length) {
      return a.missingTags.length - b.missingTags.length;
    }
    return b.recipe.protein - a.recipe.protein;
  });
}
