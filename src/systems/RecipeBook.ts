import { RECIPES } from '../config/recipes';
import type { SpellElement, SpellRecipe } from '../types/game';

function sameSequence(a: readonly SpellElement[], b: readonly SpellElement[]): boolean {
  return a.length === b.length && a.every((seal, index) => seal === b[index]);
}

/** Encontra a receita cuja combinação ordenada de selos é exatamente a informada. */
export function findRecipe(
  seals: readonly SpellElement[],
  recipes: readonly SpellRecipe[] = RECIPES,
): SpellRecipe | null {
  return recipes.find((recipe) => sameSequence(recipe.seals, seals)) ?? null;
}

export function getRecipeById(
  id: string,
  recipes: readonly SpellRecipe[] = RECIPES,
): SpellRecipe | null {
  return recipes.find((recipe) => recipe.id === id) ?? null;
}

/** Receitas que podem ser formadas apenas com os selos já liberados. */
export function recipesUsingOnly(
  unlocked: ReadonlySet<SpellElement>,
  recipes: readonly SpellRecipe[] = RECIPES,
): SpellRecipe[] {
  return recipes.filter((recipe) => recipe.seals.every((seal) => unlocked.has(seal)));
}
