import { describe, expect, it } from 'vitest';
import { ComboSystem, TURBOTURN_CONFIG } from '../../src/systems/ComboSystem';

describe('ComboSystem', () => {
  it('aumenta o multiplicador ao alternar gestos diferentes no turno', () => {
    const combo = new ComboSystem();
    expect(combo.getChargesRemaining()).toBe(TURBOTURN_CONFIG.CHARGES_PER_TURN);

    const r1 = combo.registerCast('fire');
    expect(r1.multiplier).toBe(1.0);
    expect(combo.getChargesRemaining()).toBe(3);

    const r2 = combo.registerCast('lightning');
    expect(r2.multiplier).toBe(1.5);

    const r3 = combo.registerCast('ice');
    expect(r3.multiplier).toBe(2.0);
  });

  it('reinicia o multiplicador de alternância ao repetir o mesmo gesto', () => {
    const combo = new ComboSystem();
    combo.registerCast('fire');
    combo.registerCast('ice');
    expect(combo.getCurrentMultiplier()).toBe(1.5);

    combo.registerCast('ice');
    expect(combo.getCurrentMultiplier()).toBe(1.0);
  });

  it('detecta reações elementais Choque Térmico, Supercondutor e Tempestade Arcana', () => {
    const combo1 = new ComboSystem();
    combo1.registerCast('ice');
    const thermal = combo1.registerCast('fire');
    expect(thermal.reaction?.id).toBe('thermal_shock');
    expect(thermal.reaction?.guaranteedCrit).toBe(true);

    const combo2 = new ComboSystem();
    combo2.registerCast('ice');
    const supercond = combo2.registerCast('lightning');
    expect(supercond.reaction?.id).toBe('superconductor');
    expect(supercond.reaction?.areaOfEffect).toBe(true);

    const combo3 = new ComboSystem();
    combo3.registerCast('fire');
    combo3.registerCast('lightning');
    const storm = combo3.registerCast('fire');
    expect(storm.reaction?.id).toBe('arcane_storm');
    expect(storm.reaction?.areaOfEffect).toBe(true);
  });
});
