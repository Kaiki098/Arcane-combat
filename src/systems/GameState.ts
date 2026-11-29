import { PLAYER_CONFIG } from '../config/constants';
import { SPELL_DEFINITIONS } from '../config/spells';
import type { GameStateSnapshot, SpellElement, TurnPhase } from '../types/game';
import { DUNGEON_CONFIG } from './DungeonSystem';
import { TURBOTURN_CONFIG } from './ComboSystem';

export class GameState {
  private hp: number = PLAYER_CONFIG.MAX_HP;
  private readonly maxHp: number = PLAYER_CONFIG.MAX_HP;
  private score = 0;
  private wave = 1;
  private floor = 1;
  private roomNumber = 1;
  private enemiesDefeated = 0;
  private activeSpell: SpellElement | null = null;
  private turnPhase: TurnPhase = 'player_turn';
  private chargesRemaining: number = TURBOTURN_CONFIG.CHARGES_PER_TURN;
  private comboChain: SpellElement[] = [];
  private comboMultiplier = 1.0;
  private lastReactionName: string | null = null;
  private isGameOver = false;
  private readonly lastCastBySpell = new Map<SpellElement, number>();
  private lastAnyCastTimeMs = -Infinity;
  private lastCastSpell: SpellElement | null = null;

  public reset(): void {
    this.hp = this.maxHp;
    this.score = 0;
    this.wave = 1;
    this.floor = 1;
    this.roomNumber = 1;
    this.enemiesDefeated = 0;
    this.activeSpell = null;
    this.turnPhase = 'player_turn';
    this.chargesRemaining = TURBOTURN_CONFIG.CHARGES_PER_TURN;
    this.comboChain = [];
    this.comboMultiplier = 1.0;
    this.lastReactionName = null;
    this.isGameOver = false;
    this.lastCastBySpell.clear();
    this.lastAnyCastTimeMs = -Infinity;
    this.lastCastSpell = null;
  }

  public setActiveSpell(spell: SpellElement | null): void {
    this.activeSpell = spell;
  }

  public setWave(wave: number): void {
    this.wave = Math.max(1, wave);
  }

  public setLocation(floor: number, roomNumber: number): void {
    this.floor = Math.max(1, floor);
    this.roomNumber = Math.max(1, roomNumber);
    this.wave = (this.floor - 1) * DUNGEON_CONFIG.ROOMS_PER_FLOOR + this.roomNumber;
  }

  public setTurnState(params: {
    phase: TurnPhase;
    chargesRemaining: number;
    comboChain: SpellElement[];
    comboMultiplier: number;
    lastReactionName: string | null;
  }): void {
    this.turnPhase = params.phase;
    this.chargesRemaining = params.chargesRemaining;
    this.comboChain = [...params.comboChain];
    this.comboMultiplier = params.comboMultiplier;
    this.lastReactionName = params.lastReactionName;
  }

  public addScore(points: number, defeatedDelta = 1): void {
    if (this.isGameOver) return;
    this.score += Math.max(0, points);
    this.enemiesDefeated += Math.max(0, defeatedDelta);
  }

  public applyPlayerDamage(amount: number): boolean {
    if (this.isGameOver || amount <= 0) return this.isGameOver;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp === 0) {
      this.isGameOver = true;
    }
    return this.isGameOver;
  }

  public canCastSpell(spell: SpellElement, nowMs: number): boolean {
    if (this.isGameOver) return false;
    const lastCast = this.lastCastBySpell.get(spell);
    if (lastCast === undefined) return true;
    return nowMs - lastCast >= SPELL_DEFINITIONS[spell].cooldownMs;
  }

  /**
   * Controle ergonômico para o modo Turboturn:
   * - Alternar para um gesto diferente permite conjurar mais rápido (320ms),
   *   recompensando combos em velocidade "turbo".
   * - Manter o mesmo gesto exige 780ms para evitar gastar todas as cargas sem querer.
   */
  public canCastInTurn(spell: SpellElement, nowMs: number): boolean {
    if (this.isGameOver || this.turnPhase !== 'player_turn' || this.chargesRemaining <= 0) {
      return false;
    }
    const minInterval = this.lastCastSpell === spell ? 780 : 320;
    return nowMs - this.lastAnyCastTimeMs >= minInterval;
  }

  public recordSpellCast(spell: SpellElement, nowMs: number): void {
    this.lastCastBySpell.set(spell, nowMs);
    this.lastAnyCastTimeMs = nowMs;
    this.lastCastSpell = spell;
  }

  public getSnapshot(): GameStateSnapshot {
    return {
      hp: this.hp,
      maxHp: this.maxHp,
      score: this.score,
      wave: this.wave,
      floor: this.floor,
      roomNumber: this.roomNumber,
      totalRoomsInFloor: DUNGEON_CONFIG.ROOMS_PER_FLOOR,
      enemiesDefeated: this.enemiesDefeated,
      activeSpell: this.activeSpell,
      turnPhase: this.turnPhase,
      chargesRemaining: this.chargesRemaining,
      maxCharges: TURBOTURN_CONFIG.CHARGES_PER_TURN,
      comboChain: [...this.comboChain],
      comboMultiplier: this.comboMultiplier,
      lastReactionName: this.lastReactionName,
      isGameOver: this.isGameOver,
    };
  }
}
