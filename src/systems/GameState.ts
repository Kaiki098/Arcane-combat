import { PLAYER_CONFIG } from '../config/constants';
import { SPELL_DEFINITIONS } from '../config/spells';
import type { GameStateSnapshot, SpellElement } from '../types/game';

export class GameState {
  private hp: number = PLAYER_CONFIG.MAX_HP;
  private readonly maxHp: number = PLAYER_CONFIG.MAX_HP;
  private score = 0;
  private wave = 1;
  private enemiesDefeated = 0;
  private activeSpell: SpellElement | null = null;
  private isGameOver = false;
  private readonly lastCastBySpell = new Map<SpellElement, number>();

  public reset(): void {
    this.hp = this.maxHp;
    this.score = 0;
    this.wave = 1;
    this.enemiesDefeated = 0;
    this.activeSpell = null;
    this.isGameOver = false;
    this.lastCastBySpell.clear();
  }

  public setActiveSpell(spell: SpellElement | null): void {
    this.activeSpell = spell;
  }

  public setWave(wave: number): void {
    this.wave = Math.max(1, wave);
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

  public recordSpellCast(spell: SpellElement, nowMs: number): void {
    this.lastCastBySpell.set(spell, nowMs);
  }

  public getSnapshot(): GameStateSnapshot {
    return {
      hp: this.hp,
      maxHp: this.maxHp,
      score: this.score,
      wave: this.wave,
      enemiesDefeated: this.enemiesDefeated,
      activeSpell: this.activeSpell,
      isGameOver: this.isGameOver,
    };
  }
}
