import { describe, expect, it } from 'vitest';
import { RECIPES } from '../../src/config/recipes';
import { SEAL_CONFIG } from '../../src/config/seals';
import { findRecipe, getRecipeById, recipesUsingOnly } from '../../src/systems/RecipeBook';
import type { SpellElement } from '../../src/types/game';

describe('RecipeBook', () => {
  it('possui as 12 receitas com ids e combinações únicas', () => {
    expect(RECIPES).toHaveLength(12);

    const ids = new Set(RECIPES.map((recipe) => recipe.id));
    expect(ids.size).toBe(RECIPES.length);

    const combos = new Set(RECIPES.map((recipe) => recipe.seals.join('>')));
    expect(combos.size).toBe(RECIPES.length);
  });

  it('respeita as regras de criação: até 3 selos e sem selo repetido em sequência', () => {
    for (const recipe of RECIPES) {
      expect(recipe.seals.length).toBeGreaterThanOrEqual(1);
      expect(recipe.seals.length).toBeLessThanOrEqual(SEAL_CONFIG.MAX_SEALS);
      for (let i = 1; i < recipe.seals.length; i++) {
        expect(recipe.seals[i]).not.toBe(recipe.seals[i - 1]);
      }
    }
  });

  it('encontra cada receita pela sua combinação ordenada de selos', () => {
    for (const recipe of RECIPES) {
      expect(findRecipe(recipe.seals)?.id).toBe(recipe.id);
    }
    expect(findRecipe(['fire', 'lightning', 'fire'])?.id).toBe('arcane_storm');
  });

  it('a ordem dos selos importa', () => {
    expect(findRecipe(['ice', 'fire'])?.id).toBe('thermal_shock');
    expect(findRecipe(['fire', 'ice'])?.id).toBe('scalding_steam');
  });

  it('retorna null para combinações sem receita', () => {
    expect(findRecipe([])).toBeNull();
    expect(findRecipe(['fire', 'fire'])).toBeNull();
    expect(findRecipe(['fire', 'ice', 'lightning'])).toBeNull();
    expect(findRecipe(['lightning', 'lightning', 'lightning'])).toBeNull();
  });

  it('busca receita por id', () => {
    expect(getRecipeById('superconductor')?.name).toBe('Supercondutor');
    expect(getRecipeById('inexistente')).toBeNull();
  });

  it('lista apenas receitas formáveis com os selos desbloqueados', () => {
    const onlyFire = new Set<SpellElement>(['fire']);
    expect(recipesUsingOnly(onlyFire).map((recipe) => recipe.id)).toEqual(['fireball']);

    const fireAndIce = new Set<SpellElement>(['fire', 'ice']);
    expect(
      recipesUsingOnly(fireAndIce)
        .map((recipe) => recipe.id)
        .sort(),
    ).toEqual(['fireball', 'ice_lance', 'scalding_steam', 'thermal_shock']);

    const all = new Set<SpellElement>(['fire', 'ice', 'lightning']);
    expect(recipesUsingOnly(all)).toHaveLength(RECIPES.length);
  });
});
