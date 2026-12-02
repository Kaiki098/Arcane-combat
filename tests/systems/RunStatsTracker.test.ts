import { describe, expect, it } from 'vitest';
import { RECIPES } from '../../src/config/recipes';
import {
  RunStatsTracker,
  formatCastRhythmSeconds,
  formatExpeditionDuration,
  formatIntegerPtBr,
  formatSharePercent,
} from '../../src/systems/RunStatsTracker';

const fireball = RECIPES.find((r) => r.id === 'fireball')!;
const iceLance = RECIPES.find((r) => r.id === 'ice_lance')!;
const arcaneStorm = RECIPES.find((r) => r.id === 'arcane_storm')!;

describe('RunStatsTracker', () => {
  it('consolida métricas de combate, ranking por magia e magia em destaque', () => {
    const tracker = new RunStatsTracker();
    tracker.reset(1_000);

    // 2 lançamentos de Tempestade Arcana (AoE) = 1.080 de dano total, maior golpe 220
    tracker.recordSpellCast({
      recipe: arcaneStorm,
      totalDamage: 600,
      highestSingleHit: 220,
      elapsedMs: 1_200,
      isFastCast: true,
    });
    tracker.recordSpellCast({
      recipe: arcaneStorm,
      totalDamage: 480,
      highestSingleHit: 180,
      elapsedMs: 1_400,
      isFastCast: true,
    });

    // 1 lançamento de Bola de Fogo = 720 de dano
    tracker.recordSpellCast({
      recipe: fireball,
      totalDamage: 720,
      highestSingleHit: 144,
      elapsedMs: 800,
      isFastCast: true,
    });

    // 1 lançamento de Lança de Gelo = 360 de dano (lento)
    tracker.recordSpellCast({
      recipe: iceLance,
      totalDamage: 360,
      highestSingleHit: 120,
      elapsedMs: 2_200,
      isFastCast: false,
    });

    tracker.recordDamageTaken(40);
    tracker.recordDamageTaken(32);
    tracker.recordDamageTaken(0);
    tracker.recordDamageTaken(-10);
    tracker.recordRecipeDiscovered();
    tracker.recordRecipeDiscovered();

    const summary = tracker.buildSummary({
      outcome: 'victory',
      score: 4820,
      enemiesDefeated: 12,
      xpEarned: 650,
      floor: 3,
      totalFloors: 3,
      roomNumber: 2,
      totalRoomsInFloor: 2,
      biomeName: 'Biblioteca Tempestuosa',
      nowMs: 1_000 + 754_000, // 12m 34s
    });

    expect(summary.outcome).toBe('victory');
    expect(summary.score).toBe(4820);
    expect(summary.durationMs).toBe(754_000);
    expect(summary.enemiesDefeated).toBe(12);
    expect(summary.totalCasts).toBe(4);
    expect(summary.totalDamageDealt).toBe(2160);
    expect(summary.averageDamagePerCast).toBe(540);
    expect(summary.totalDamageTaken).toBe(72);
    expect(summary.highestHit).toBe(220);
    expect(summary.fastCasts).toBe(3);
    expect(summary.fastCastPercent).toBe(75);
    expect(summary.averageCastDurationMs).toBe(1400);
    expect(summary.xpEarned).toBe(650);
    expect(summary.recipesDiscovered).toBe(2);

    expect(summary.spellBreakdown).toHaveLength(3);
    expect(summary.spellBreakdown[0]).toMatchObject({
      recipeId: arcaneStorm.id,
      casts: 2,
      totalDamage: 1080,
      damageSharePercent: 50,
      relativeToLeader: 1,
    });
    expect(summary.spellBreakdown[1]).toMatchObject({
      recipeId: fireball.id,
      casts: 1,
      totalDamage: 720,
    });
    expect(summary.spellBreakdown[1].damageSharePercent).toBeCloseTo(33.333, 2);
    expect(summary.spellBreakdown[1].relativeToLeader).toBeCloseTo(2 / 3, 4);

    expect(summary.spellBreakdown[2]).toMatchObject({
      recipeId: iceLance.id,
      casts: 1,
      totalDamage: 360,
    });
    expect(summary.spellBreakdown[2].damageSharePercent).toBeCloseTo(16.666, 2);
    expect(summary.spellBreakdown[2].relativeToLeader).toBeCloseTo(1 / 3, 4);

    expect(summary.featuredSpell?.recipeId).toBe(arcaneStorm.id);
  });

  it('desempata ranking por número de lançamentos e retorna estado vazio sem NaN quando não há magias', () => {
    const tracker = new RunStatsTracker();
    tracker.reset(0);

    const empty = tracker.buildSummary({
      outcome: 'abandoned',
      score: 0,
      enemiesDefeated: 0,
      xpEarned: 0,
      floor: 1,
      totalFloors: 3,
      roomNumber: 1,
      totalRoomsInFloor: 2,
      biomeName: 'Estufa Fosforescente',
      nowMs: 15_000,
    });

    expect(empty.totalCasts).toBe(0);
    expect(empty.averageDamagePerCast).toBe(0);
    expect(empty.fastCastPercent).toBe(0);
    expect(empty.averageCastDurationMs).toBe(0);
    expect(empty.spellBreakdown).toEqual([]);
    expect(empty.featuredSpell).toBeNull();

    // Empate em dano (100 vs 100), mas Lança de Gelo teve mais lançamentos
    tracker.recordSpellCast({
      recipe: fireball,
      totalDamage: 100,
      highestSingleHit: 100,
      elapsedMs: 500,
      isFastCast: true,
    });
    tracker.recordSpellCast({
      recipe: iceLance,
      totalDamage: 50,
      highestSingleHit: 50,
      elapsedMs: 600,
      isFastCast: true,
    });
    tracker.recordSpellCast({
      recipe: iceLance,
      totalDamage: 50,
      highestSingleHit: 50,
      elapsedMs: 600,
      isFastCast: true,
    });

    const tied = tracker.buildSummary({
      outcome: 'defeat',
      score: 100,
      enemiesDefeated: 1,
      xpEarned: 90,
      floor: 1,
      totalFloors: 3,
      roomNumber: 1,
      totalRoomsInFloor: 2,
      biomeName: 'Estufa Fosforescente',
      nowMs: 30_000,
    });

    expect(tied.spellBreakdown[0].recipeId).toBe(iceLance.id);
    expect(tied.spellBreakdown[1].recipeId).toBe(fireball.id);
  });

  it('desconta corretamente intervalos de pausa no tempo de expedição e limpa tudo em reset()', () => {
    const tracker = new RunStatsTracker();
    tracker.reset(10_000);

    expect(tracker.getElapsedMs(15_000)).toBe(5_000);

    // Pausa aos 15s por 20s (até 35s)
    tracker.pause(15_000);
    tracker.pause(20_000); // idempotente
    expect(tracker.getElapsedMs(25_000)).toBe(5_000);

    tracker.resume(35_000);
    tracker.resume(40_000); // idempotente
    expect(tracker.getElapsedMs(45_000)).toBe(15_000);

    tracker.recordSpellCast({
      recipe: fireball,
      totalDamage: 60,
      highestSingleHit: 60,
      elapsedMs: 700,
      isFastCast: true,
    });
    tracker.recordDamageTaken(12);
    tracker.recordRecipeDiscovered();

    tracker.reset(100_000);
    const resetSummary = tracker.buildSummary({
      outcome: 'abandoned',
      score: 0,
      enemiesDefeated: 0,
      xpEarned: 0,
      floor: 1,
      totalFloors: 3,
      roomNumber: 1,
      totalRoomsInFloor: 2,
      biomeName: 'Estufa Fosforescente',
      nowMs: 103_000,
    });

    expect(resetSummary.durationMs).toBe(3_000);
    expect(resetSummary.totalCasts).toBe(0);
    expect(resetSummary.totalDamageTaken).toBe(0);
    expect(resetSummary.recipesDiscovered).toBe(0);
  });

  it('formata duração, inteiros, porcentagens e ritmo de conjuração no padrão pt-BR do Figma', () => {
    expect(formatExpeditionDuration(0)).toBe('00:00');
    expect(formatExpeditionDuration(754_000)).toBe('12:34');
    expect(formatExpeditionDuration(3_665_000)).toBe('1:01:05');

    expect(formatIntegerPtBr(4820)).toBe('4.820');
    expect(formatIntegerPtBr(0)).toBe('0');

    expect(formatSharePercent(50)).toBe('50%');
    expect(formatSharePercent(33.333)).toBe('33,3%');
    expect(formatSharePercent(16.666)).toBe('16,7%');
    expect(formatSharePercent(0)).toBe('0%');

    expect(formatCastRhythmSeconds(1400)).toBe('1,4 s');
    expect(formatCastRhythmSeconds(0)).toBe('—');
  });
});
