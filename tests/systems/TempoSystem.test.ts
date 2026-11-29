import { describe, expect, it } from 'vitest';
import { evaluateTempo } from '../../src/systems/TempoSystem';

describe('TempoSystem', () => {
  it('classifica pelas faixas de tempo por selo (limites inclusivos)', () => {
    expect(evaluateTempo(400, 1).tierId).toBe('blitz');
    expect(evaluateTempo(500, 1).tierId).toBe('blitz');
    expect(evaluateTempo(501, 1).tierId).toBe('swift');
    expect(evaluateTempo(800, 1).tierId).toBe('swift');
    expect(evaluateTempo(801, 1).tierId).toBe('steady');
    expect(evaluateTempo(1200, 1).tierId).toBe('steady');
    expect(evaluateTempo(1201, 1).tierId).toBe('slow');
  });

  it('retorna rótulo e multiplicador de cada faixa', () => {
    expect(evaluateTempo(100, 1)).toMatchObject({ label: 'RELÂMPAGO', multiplier: 2.0 });
    expect(evaluateTempo(700, 1)).toMatchObject({ label: 'VELOZ', multiplier: 1.5 });
    expect(evaluateTempo(1000, 1)).toMatchObject({ label: 'NORMAL', multiplier: 1.0 });
    expect(evaluateTempo(5000, 1)).toMatchObject({ label: 'LENTO', multiplier: 0.7 });
  });

  it('normaliza pelo número de selos (receitas longas competem em igualdade)', () => {
    // 1500 ms em 3 selos = 500 ms por selo
    const triple = evaluateTempo(1500, 3);
    expect(triple.msPerSeal).toBe(500);
    expect(triple.tierId).toBe('blitz');

    // 1500 ms em 1 selo é lento
    expect(evaluateTempo(1500, 1).tierId).toBe('slow');
  });

  it('trata contagem de selos zero e tempo negativo com segurança', () => {
    expect(evaluateTempo(600, 0).msPerSeal).toBe(600);
    expect(evaluateTempo(-50, 1).msPerSeal).toBe(0);
    expect(evaluateTempo(-50, 1).tierId).toBe('blitz');
  });
});
