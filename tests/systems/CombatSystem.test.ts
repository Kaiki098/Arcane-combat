import { describe, expect, it } from 'vitest';
import { CombatSystem } from '../../src/systems/CombatSystem';

describe('CombatSystem', () => {
  const combat = new CombatSystem();

  it('aplica vantagem elemental SUPER EFETIVO de Fogo contra Gelo', () => {
    const res = combat.calculateDamage('fire', 'ice', { randomValue: 0.9 });
    expect(res.effectiveness).toBe('super_effective');
    expect(res.isCritical).toBe(false);
    expect(res.feedbackLabel).toBe('SUPER EFETIVO!');
    expect(res.finalDamage).toBe(Math.round(28 * 1.75));
    expect(res.statusEffect).toBeNull();
  });

  it('aplica vantagem elemental SUPER EFETIVO e slow de Gelo contra Fogo', () => {
    const res = combat.calculateDamage('ice', 'fire', { randomValue: 0.9 });
    expect(res.effectiveness).toBe('super_effective');
    expect(res.finalDamage).toBe(Math.round(22 * 1.75));
    expect(res.statusEffect).toEqual({
      type: 'slow',
      durationMs: 2500,
      speedMultiplier: 0.45,
    });
  });

  it('aplica resistência quando Fogo atinge inimigo de Fogo', () => {
    const res = combat.calculateDamage('fire', 'fire', { randomValue: 0.9 });
    expect(res.effectiveness).toBe('resisted');
    expect(res.feedbackLabel).toBe('RESISTIDO');
    expect(res.finalDamage).toBe(Math.round(28 * 0.6));
  });

  it('aplica atordoamento (stun) quando Raio atinge qualquer inimigo', () => {
    const res = combat.calculateDamage('lightning', 'neutral', { randomValue: 0.9 });
    expect(res.statusEffect).toEqual({
      type: 'stun',
      durationMs: 1100,
      speedMultiplier: 0,
    });
    expect(res.feedbackLabel).toBe('ATORDOADO!');
  });

  it('combina crítico com super efetivo corretamente', () => {
    const res = combat.calculateDamage('fire', 'ice', {
      randomValue: 0.01,
      critChance: 0.15,
      critMultiplier: 1.5,
    });
    expect(res.isCritical).toBe(true);
    expect(res.feedbackLabel).toBe('CRÍTICO SUPER EFETIVO!');
    expect(res.finalDamage).toBe(Math.round(28 * 1.75 * 1.5));
  });
});
