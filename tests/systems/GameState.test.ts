import { describe, expect, it } from 'vitest';
import { PLAYER_CONFIG, TURN_CONFIG } from '../../src/config/constants';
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
    expect(state.getSnapshot().runOutcome).toBe('defeat');

    // Após Game Over, não acumula pontos nem cura
    state.addScore(500, 1);
    state.heal(50);
    expect(state.getSnapshot().score).toBe(120);
    expect(state.getSnapshot().hp).toBe(0);
  });

  it('registra vitória definitiva com markVictory() e congela pontuação e dano', () => {
    const state = new GameState();
    state.setLocation(3, 2);
    state.addScore(800, 6);

    expect(state.getSnapshot().runOutcome).toBe('ongoing');
    expect(state.getSnapshot().totalFloors).toBe(3);

    state.markVictory();
    const snap = state.getSnapshot();
    expect(snap.isGameOver).toBe(true);
    expect(snap.runOutcome).toBe('victory');

    // Após vitória, ignora dano e pontuação extras
    state.applyPlayerDamage(50);
    state.addScore(200, 1);
    expect(state.getSnapshot().hp).toBe(PLAYER_CONFIG.MAX_HP);
    expect(state.getSnapshot().score).toBe(800);
  });

  it('registra encerramento manual com markAbandoned() e congela pontuação e dano', () => {
    const state = new GameState();
    state.setLocation(2, 1);
    state.addScore(350, 3);

    state.markAbandoned();
    const snap = state.getSnapshot();
    expect(snap.isGameOver).toBe(true);
    expect(snap.runOutcome).toBe('abandoned');

    // Após encerramento manual, ignora dano, cura e pontuação extras
    state.applyPlayerDamage(40);
    state.addScore(150, 1);
    expect(state.getSnapshot().hp).toBe(PLAYER_CONFIG.MAX_HP);
    expect(state.getSnapshot().score).toBe(350);

    state.reset();
    expect(state.getSnapshot().isGameOver).toBe(false);
    expect(state.getSnapshot().runOutcome).toBe('ongoing');
  });

  it('cura respeita a vida máxima e a vida máxima pode aumentar', () => {
    const state = new GameState();
    state.applyPlayerDamage(50);

    state.heal(30);
    expect(state.getSnapshot().hp).toBe(80);
    state.heal(500);
    expect(state.getSnapshot().hp).toBe(PLAYER_CONFIG.MAX_HP);

    state.increaseMaxHp(20);
    expect(state.getSnapshot().maxHp).toBe(PLAYER_CONFIG.MAX_HP + 20);
    state.heal(20);
    expect(state.getSnapshot().hp).toBe(PLAYER_CONFIG.MAX_HP + 20);

    state.applyPlayerDamage(60);
    state.healFraction(0.5);
    expect(state.getSnapshot().hp).toBe(60 + Math.round((PLAYER_CONFIG.MAX_HP + 20) * 0.5));
  });

  it('controla as cargas de lançamento do turno', () => {
    const state = new GameState();
    expect(state.getSnapshot().chargesRemaining).toBe(TURN_CONFIG.BASE_CHARGES);
    expect(state.getSnapshot().maxCharges).toBe(TURN_CONFIG.BASE_CHARGES);

    for (let i = 0; i < TURN_CONFIG.BASE_CHARGES; i++) {
      expect(state.hasCharges()).toBe(true);
      expect(state.spendCharge()).toBe(true);
    }
    expect(state.hasCharges()).toBe(false);
    expect(state.spendCharge()).toBe(false);
    expect(state.getChargesRemaining()).toBe(0);

    state.refillCharges();
    expect(state.getChargesRemaining()).toBe(TURN_CONFIG.BASE_CHARGES);
  });

  it('aumentar a carga máxima concede a carga extra na hora e respeita o teto', () => {
    const state = new GameState();
    state.spendCharge();

    state.increaseMaxCharges(1);
    expect(state.getSnapshot().maxCharges).toBe(TURN_CONFIG.BASE_CHARGES + 1);
    expect(state.getChargesRemaining()).toBe(TURN_CONFIG.BASE_CHARGES);

    state.increaseMaxCharges(10);
    expect(state.getSnapshot().maxCharges).toBe(TURN_CONFIG.MAX_CHARGES);
  });

  it('o snapshot reflete selos, tempo, gesto, fase e localização', () => {
    const state = new GameState();
    const sequence: Array<'fire' | 'ice'> = ['fire', 'ice'];

    state.setActiveGesture('three_fingers');
    state.setTurnPhase('reward');
    state.setLocation(2, 2);
    state.setUnlockedSeals(new Set(['fire', 'ice']));
    state.setSealState(sequence, {
      elapsedMs: 700,
      tierId: 'blitz',
      label: 'RELÂMPAGO',
      multiplier: 2,
    });
    state.setLastCast({ name: 'Choque Térmico', tierLabel: 'VELOZ', discovered: true, fizzled: false });

    // O snapshot não deve ser afetado por mutações posteriores do array original
    sequence.push('fire');

    const snap = state.getSnapshot();
    expect(snap.activeGesture).toBe('three_fingers');
    expect(snap.turnPhase).toBe('reward');
    expect(snap.floor).toBe(2);
    expect(snap.roomNumber).toBe(2);
    expect(snap.unlockedSeals).toEqual(['fire', 'ice']);
    expect(snap.sealSequence).toEqual(['fire', 'ice']);
    expect(snap.tempo).toMatchObject({ tierId: 'blitz', multiplier: 2 });
    expect(snap.lastCast).toMatchObject({ name: 'Choque Térmico', discovered: true });
  });

  it('reset() restaura o estado inicial da partida', () => {
    const state = new GameState();
    state.applyPlayerDamage(30);
    state.addScore(300, 2);
    state.increaseMaxHp(20);
    state.increaseMaxCharges(2);
    state.setLocation(3, 2);
    state.setUnlockedSeals(['fire', 'ice', 'lightning']);
    state.setTurnPhase('enemy_turn');
    state.addShield(30);
    state.addNextCombatDamageBonus(0.25);
    state.markVictory();

    state.reset();
    const snap = state.getSnapshot();
    expect(snap.hp).toBe(PLAYER_CONFIG.MAX_HP);
    expect(snap.maxHp).toBe(PLAYER_CONFIG.MAX_HP);
    expect(snap.shield).toBe(0);
    expect(snap.nextCombatDamageBonus).toBe(0);
    expect(snap.score).toBe(0);
    expect(snap.enemiesDefeated).toBe(0);
    expect(snap.floor).toBe(1);
    expect(snap.totalFloors).toBe(3);
    expect(snap.roomNumber).toBe(1);
    expect(snap.maxCharges).toBe(TURN_CONFIG.BASE_CHARGES);
    expect(snap.chargesRemaining).toBe(TURN_CONFIG.BASE_CHARGES);
    expect(snap.unlockedSeals).toEqual(['fire']);
    expect(snap.turnPhase).toBe('exploring');
    expect(snap.isGameOver).toBe(false);
    expect(snap.runOutcome).toBe('ongoing');
  });

  it('absorve dano com Escudo Arcano, preserva mínimo 1 HP fora de combate e gerencia Sobrecarga', () => {
    const state = new GameState();
    state.addShield(25);
    state.addNextCombatDamageBonus(0.25);
    expect(state.getSnapshot().shield).toBe(25);
    expect(state.getSnapshot().nextCombatDamageBonus).toBeCloseTo(0.25);

    // Dano em combate absorvido parcialmente pelo Escudo
    expect(state.applyPlayerDamage(15)).toBe(false);
    expect(state.getSnapshot().shield).toBe(10);
    expect(state.getSnapshot().hp).toBe(PLAYER_CONFIG.MAX_HP);

    expect(state.applyPlayerDamage(20)).toBe(false);
    expect(state.getSnapshot().shield).toBe(0);
    expect(state.getSnapshot().hp).toBe(PLAYER_CONFIG.MAX_HP - 10);

    // Armadilha (respeita escudo e nunca mata abaixo de 1 HP)
    state.addShield(8);
    const trapHit = state.applyNonLethalDamage(12, false);
    expect(trapHit).toEqual({ shieldAbsorbed: 8, hpLost: 4 });
    expect(state.getSnapshot().shield).toBe(0);
    expect(state.getSnapshot().hp).toBe(PLAYER_CONFIG.MAX_HP - 14);

    // Pacto de Altar (ignora escudo e preserva mínimo 1 HP)
    state.addShield(30);
    const pactHit = state.applyNonLethalDamage(500, true);
    expect(pactHit.shieldAbsorbed).toBe(0);
    expect(state.getSnapshot().shield).toBe(30);
    expect(state.getSnapshot().hp).toBe(1);
    expect(state.getSnapshot().isGameOver).toBe(false);

    // Limpeza da Sobrecarga ao encerrar o combate
    state.clearNextCombatDamageBonus();
    expect(state.getSnapshot().nextCombatDamageBonus).toBe(0);
  });
});
