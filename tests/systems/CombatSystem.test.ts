import { describe, expect, it } from 'vitest';
import { CombatSystem } from '../../src/systems/CombatSystem';
import { getRecipeById } from '../../src/systems/RecipeBook';
import type { SpellRecipe } from '../../src/types/game';

function recipe(id: string): SpellRecipe {
  const found = getRecipeById(id);
  if (!found) throw new Error(`Receita ausente: ${id}`);
  return found;
}

describe('CombatSystem', () => {
  const combat = new CombatSystem();

  it('aplica vantagem elemental SUPER EFETIVO de Fogo contra Gelo', () => {
    const res = combat.calculateRecipeDamage(recipe('fireball'), 'ice', { randomValue: 0.9 });
    expect(res.effectiveness).toBe('super_effective');
    expect(res.isCritical).toBe(false);
    expect(res.feedbackLabel).toBe('SUPER EFETIVO!');
    expect(res.finalDamage).toBe(Math.round(24 * 1.75));
    expect(res.statusEffect).toBeNull();
  });

  it('aplica vantagem elemental e slow da Lança de Gelo contra Fogo', () => {
    const res = combat.calculateRecipeDamage(recipe('ice_lance'), 'fire', { randomValue: 0.9 });
    expect(res.effectiveness).toBe('super_effective');
    expect(res.finalDamage).toBe(Math.round(20 * 1.75));
    expect(res.statusEffect).toEqual({ type: 'slow', durationMs: 2500, speedMultiplier: 0.45 });
  });

  it('aplica resistência quando Fogo atinge inimigo de Fogo', () => {
    const res = combat.calculateRecipeDamage(recipe('fireball'), 'fire', { randomValue: 0.9 });
    expect(res.effectiveness).toBe('resisted');
    expect(res.feedbackLabel).toBe('RESISTIDO');
    expect(res.finalDamage).toBe(Math.round(24 * 0.6));
  });

  it('o Raio atordoa e causa bônus contra inimigos neutros, sem rótulo elemental', () => {
    const res = combat.calculateRecipeDamage(recipe('lightning_bolt'), 'neutral', {
      randomValue: 0.9,
    });
    expect(res.statusEffect).toEqual({ type: 'stun', durationMs: 1100, speedMultiplier: 0 });
    expect(res.feedbackLabel).toBe('');
    expect(res.finalDamage).toBe(Math.round(18 * 1.15));
  });

  it('o dano é proporcional à velocidade de criação (multiplicador de tempo)', () => {
    const fireball = recipe('fireball');
    const base = { randomValue: 0.9 };

    expect(combat.calculateRecipeDamage(fireball, 'neutral', base).finalDamage).toBe(24);
    expect(
      combat.calculateRecipeDamage(fireball, 'neutral', { ...base, tempoMultiplier: 2.0 })
        .finalDamage,
    ).toBe(48);
    expect(
      combat.calculateRecipeDamage(fireball, 'neutral', { ...base, tempoMultiplier: 0.7 })
        .finalDamage,
    ).toBe(Math.round(24 * 0.7));
  });

  it('aplica o multiplicador de maestria', () => {
    const res = combat.calculateRecipeDamage(recipe('fireball'), 'neutral', {
      randomValue: 0.9,
      masteryMultiplier: 1.2,
    });
    expect(res.finalDamage).toBe(Math.round(24 * 1.2));
  });

  it('o Choque Térmico tem crítico garantido, mesmo com rolagem alta', () => {
    const res = combat.calculateRecipeDamage(recipe('thermal_shock'), 'ice', {
      randomValue: 0.99,
    });
    expect(res.isCritical).toBe(true);
    expect(res.feedbackLabel).toBe('CRÍTICO SUPER EFETIVO!');
    expect(res.finalDamage).toBe(Math.round(34 * 1.75 * 1.5));
  });

  it('o Supercondutor ganha bônus apenas contra alvos sob slow', () => {
    const superconductor = recipe('superconductor');
    const base = { randomValue: 0.9 };

    const normal = combat.calculateRecipeDamage(superconductor, 'neutral', base);
    expect(normal.finalDamage).toBe(Math.round(22 * 1.15));
    expect(normal.feedbackLabel).toBe('');

    const slowed = combat.calculateRecipeDamage(superconductor, 'neutral', {
      ...base,
      targetIsSlowed: true,
    });
    expect(slowed.finalDamage).toBe(Math.round(22 * 1.15 * 1.6));
    expect(slowed.feedbackLabel).toBe('CONDUTIVIDADE!');
  });

  it('aplica crítico aleatório quando a rolagem fica abaixo da chance', () => {
    const res = combat.calculateRecipeDamage(recipe('fireball'), 'neutral', {
      randomValue: 0.01,
    });
    expect(res.isCritical).toBe(true);
    expect(res.feedbackLabel).toBe('CRÍTICO!');
    expect(res.finalDamage).toBe(Math.round(24 * 1.5));
  });

  it('receitas sem efeito de status não retornam statusEffect', () => {
    const res = combat.calculateRecipeDamage(recipe('arcane_storm'), 'neutral', {
      randomValue: 0.9,
    });
    expect(res.statusEffect).toBeNull();
  });

  it('aplica bonusMultiplier de Sobrecarga Arcana sobre o dano final', () => {
    const res = combat.calculateRecipeDamage(recipe('fireball'), 'neutral', {
      randomValue: 0.9,
      bonusMultiplier: 1.25,
    });
    expect(res.finalDamage).toBe(Math.round(24 * 1.25));
    expect(res.multiplier).toBeCloseTo(1.25);
  });
});
