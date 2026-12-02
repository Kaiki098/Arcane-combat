import { PLAYER_CONFIG, TURN_CONFIG } from '../config/constants';
import { DUNGEON_CONFIG } from './DungeonSystem';
import type {
  DungeonMinimapSnapshot,
  GameStateSnapshot,
  LastCastInfo,
  RunOutcome,
  SpellElement,
  TempoInfo,
  TurnPhase,
} from '../types/game';
import type { RecognizedGesture } from '../types/vision';

export class GameState {
  private hp: number = PLAYER_CONFIG.MAX_HP;
  private maxHp: number = PLAYER_CONFIG.MAX_HP;
  private score = 0;
  private floor = 1;
  private roomNumber = 1;
  private enemiesDefeated = 0;
  private turnPhase: TurnPhase = 'exploring';
  private chargesRemaining: number = TURN_CONFIG.BASE_CHARGES;
  private maxCharges: number = TURN_CONFIG.BASE_CHARGES;
  private activeGesture: RecognizedGesture = 'none';
  private sealSequence: SpellElement[] = [];
  private unlockedSeals: SpellElement[] = ['fire'];
  private tempo: TempoInfo | null = null;
  private lastCast: LastCastInfo | null = null;
  private minimap: DungeonMinimapSnapshot | null = null;
  private isGameOver = false;
  private runOutcome: RunOutcome = 'ongoing';

  public reset(): void {
    this.hp = PLAYER_CONFIG.MAX_HP;
    this.maxHp = PLAYER_CONFIG.MAX_HP;
    this.score = 0;
    this.floor = 1;
    this.roomNumber = 1;
    this.enemiesDefeated = 0;
    this.turnPhase = 'exploring';
    this.maxCharges = TURN_CONFIG.BASE_CHARGES;
    this.chargesRemaining = this.maxCharges;
    this.activeGesture = 'none';
    this.sealSequence = [];
    this.unlockedSeals = ['fire'];
    this.tempo = null;
    this.lastCast = null;
    this.minimap = null;
    this.isGameOver = false;
    this.runOutcome = 'ongoing';
  }

  public setLocation(floor: number, roomNumber: number): void {
    this.floor = Math.max(1, floor);
    this.roomNumber = Math.max(1, roomNumber);
  }

  public setTurnPhase(phase: TurnPhase): void {
    this.turnPhase = phase;
  }

  public setActiveGesture(gesture: RecognizedGesture): void {
    this.activeGesture = gesture;
  }

  public setSealState(sequence: SpellElement[], tempo: TempoInfo | null): void {
    this.sealSequence = [...sequence];
    this.tempo = tempo ? { ...tempo } : null;
  }

  public setUnlockedSeals(seals: Iterable<SpellElement>): void {
    this.unlockedSeals = Array.from(seals);
  }

  public setLastCast(info: LastCastInfo | null): void {
    this.lastCast = info ? { ...info } : null;
  }

  public setMinimap(minimap: DungeonMinimapSnapshot | null): void {
    this.minimap = minimap
      ? {
          ...minimap,
          cells: minimap.cells.map((row) => [...row]),
          explored: minimap.explored.map((row) => [...row]),
        }
      : null;
  }

  public getChargesRemaining(): number {
    return this.chargesRemaining;
  }

  public hasCharges(): boolean {
    return this.chargesRemaining > 0;
  }

  /** Gasta uma carga do turno. Retorna false se não havia cargas. */
  public spendCharge(): boolean {
    if (this.chargesRemaining <= 0) return false;
    this.chargesRemaining -= 1;
    return true;
  }

  public refillCharges(): void {
    this.chargesRemaining = this.maxCharges;
  }

  public increaseMaxCharges(delta: number): void {
    const next = Math.min(TURN_CONFIG.MAX_CHARGES, this.maxCharges + Math.max(0, delta));
    const gained = next - this.maxCharges;
    this.maxCharges = next;
    this.chargesRemaining += gained;
  }

  public increaseMaxHp(delta: number): void {
    this.maxHp += Math.max(0, delta);
  }

  public heal(amount: number): void {
    if (this.isGameOver || amount <= 0) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  public healFraction(fraction: number): void {
    this.heal(Math.round(this.maxHp * Math.max(0, fraction)));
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
      this.runOutcome = 'defeat';
    }
    return this.isGameOver;
  }

  public markVictory(): void {
    if (this.isGameOver) return;
    this.isGameOver = true;
    this.runOutcome = 'victory';
  }

  public getSnapshot(): GameStateSnapshot {
    return {
      hp: this.hp,
      maxHp: this.maxHp,
      score: this.score,
      floor: this.floor,
      totalFloors: DUNGEON_CONFIG.TOTAL_FLOORS,
      roomNumber: this.roomNumber,
      totalRoomsInFloor: DUNGEON_CONFIG.ROOMS_PER_FLOOR,
      enemiesDefeated: this.enemiesDefeated,
      turnPhase: this.turnPhase,
      chargesRemaining: this.chargesRemaining,
      maxCharges: this.maxCharges,
      activeGesture: this.activeGesture,
      sealSequence: [...this.sealSequence],
      unlockedSeals: [...this.unlockedSeals],
      tempo: this.tempo ? { ...this.tempo } : null,
      lastCast: this.lastCast ? { ...this.lastCast } : null,
      minimap: this.minimap
        ? {
            ...this.minimap,
            cells: this.minimap.cells.map((row) => [...row]),
            explored: this.minimap.explored.map((row) => [...row]),
          }
        : null,
      isGameOver: this.isGameOver,
      runOutcome: this.runOutcome,
    };
  }
}
