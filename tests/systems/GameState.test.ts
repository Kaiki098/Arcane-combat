import { describe, expect, it } from 'vitest';
import { PLAYER_CONFIG } from '../../src/config/constants';
import { SPELL_DEFINITIONS } from '../../src/config/spells';
import { GameState } from '../../src/systems/GameState';

describe('GameState', () => {
  it('gerencia vida, pontuação e transição para Game Over', () => {
    const state = new GameState();

    state.addScore(120, 1);
    expect(state.getSnapshot().score).toBe(120);
    expect(state.getSnapshot().enemiesDefeated).toBe(1);

    expect(state.applyPlayerDamage(40)).toBe(false);
    expect(state.getSnapshot().hp).toBe(PLAYER_CONFIG.MAX_HP - 40);

    expect(state.applyPlayerDamage(80)).toBe(true);
    expect(state.getSnapshot().hp).toBe(0);
    expect(state.getSnapshot().isGameOver).toBe(true);

    // Após Game Over, não acumula pontos nem permite conjurar
    state.addScore(500, 1);
    expect(state.getSnapshot().score).toBe(120);
    expect(state.canCastSpell('fire', 5000)).toBe(false);
  });

  it('controla cooldowns independentes por magia e reinicia com reset()', () => {
    const state = new GameState();
    const fireCooldown = SPELL_DEFINITIONS.fire.cooldownMs;

    expect(state.canCastSpell('fire', 1000)).toBe(true);
    state.recordSpellCast('fire', 1000);

    expect(state.canCastSpell('fire', 1000 + fireCooldown - 1)).toBe(false);
    expect(state.canCastSpell('ice', 1000 + 10)).toBe(true);
    expect(state.canCastSpell('fire', 1000 + fireCooldown)).toBe(true);

    state.reset();
    expect(state.getSnapshot().hp).toBe(PLAYER_CONFIG.MAX_HP);
    expect(state.getSnapshot().score).toBe(0);
    expect(state.getSnapshot().isGameOver).toBe(false);
  });
});
