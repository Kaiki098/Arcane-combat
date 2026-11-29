import type { RecognizedGesture } from './vision';

export type SpellElement = 'fire' | 'ice' | 'lightning';
export type EnemyElement = 'fire' | 'ice' | 'neutral';
export type Effectiveness = 'super_effective' | 'resisted' | 'neutral';

export type StatusEffectType = 'slow' | 'stun';

export interface StatusEffect {
  type: StatusEffectType;
  durationMs: number;
  /** Multiplicador de velocidade (ex: 0.45 para slow, 0 para stun) */
  speedMultiplier: number;
}

export interface SpellDefinition {
  element: SpellElement;
  name: string;
  gesture: Exclude<RecognizedGesture, 'none'>;
  gestureLabel: string;
  damage: number;
  cooldownMs: number;
  projectileSpeed: number;
  colorHex: number;
  cssColor: string;
  statusEffect?: StatusEffect;
}

export interface EnemyArchetype {
  element: EnemyElement;
  name: string;
  baseHp: number;
  baseSpeed: number;
  contactDamage: number;
  scoreValue: number;
  colorHex: number;
  accentHex: number;
  radius: number;
}

export interface DamageResult {
  finalDamage: number;
  multiplier: number;
  effectiveness: Effectiveness;
  isCritical: boolean;
  feedbackLabel: string;
  statusEffect: StatusEffect | null;
}

export type TurnPhase = 'player_turn' | 'enemy_turn' | 'advancing';

export interface GameStateSnapshot {
  hp: number;
  maxHp: number;
  score: number;
  wave: number;
  floor: number;
  roomNumber: number;
  totalRoomsInFloor: number;
  enemiesDefeated: number;
  activeSpell: SpellElement | null;
  turnPhase: TurnPhase;
  chargesRemaining: number;
  maxCharges: number;
  comboChain: SpellElement[];
  comboMultiplier: number;
  lastReactionName: string | null;
  isGameOver: boolean;
}
