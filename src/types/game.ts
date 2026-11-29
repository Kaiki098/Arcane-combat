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

export type SpellTarget = 'focus' | 'all';

/** Receita de magia: combinação ordenada de selos elementais. */
export interface SpellRecipe {
  id: string;
  name: string;
  seals: SpellElement[];
  /** Elemento da magia: define a efetividade contra o elemento do inimigo */
  element: SpellElement;
  basePower: number;
  target: SpellTarget;
  applies?: StatusEffect;
  guaranteedCrit?: boolean;
  /** Multiplicador extra contra inimigos sob efeito de slow (ex.: 1.6) */
  bonusVsSlowed?: number;
  description: string;
}

export interface SealDefinition {
  element: SpellElement;
  name: string;
  gesture: Exclude<RecognizedGesture, 'none'>;
  gestureLabel: string;
  glyph: string;
  colorHex: number;
  cssColor: string;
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

export type TurnPhase = 'player_turn' | 'enemy_turn' | 'advancing' | 'reward';

export interface TempoInfo {
  elapsedMs: number;
  tierId: string;
  label: string;
  multiplier: number;
}

export interface LastCastInfo {
  name: string;
  tierLabel: string;
  discovered: boolean;
  fizzled: boolean;
}

export interface GameStateSnapshot {
  hp: number;
  maxHp: number;
  score: number;
  floor: number;
  roomNumber: number;
  totalRoomsInFloor: number;
  enemiesDefeated: number;
  turnPhase: TurnPhase;
  chargesRemaining: number;
  maxCharges: number;
  activeGesture: RecognizedGesture;
  sealSequence: SpellElement[];
  unlockedSeals: SpellElement[];
  tempo: TempoInfo | null;
  lastCast: LastCastInfo | null;
  isGameOver: boolean;
}
