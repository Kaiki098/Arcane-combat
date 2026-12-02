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
  spriteKey?: string;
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

export type TurnPhase = 'exploring' | 'player_turn' | 'enemy_turn' | 'advancing' | 'reward';

export type CardinalDirection = 'north' | 'east' | 'south' | 'west';

export type DungeonCellType =
  | 'wall'
  | 'floor'
  | 'start'
  | 'encounter'
  | 'shrine'
  | 'chest'
  | 'key'
  | 'boss_door'
  | 'boss'
  | 'exit'
  | 'secret_wall'
  | 'secret_cache'
  | 'trap';

export type ExploreAction =
  | 'forward'
  | 'backward'
  | 'turn_left'
  | 'turn_right'
  | 'strafe_left'
  | 'strafe_right'
  | 'disarm';

export interface DungeonMinimapSnapshot {
  width: number;
  height: number;
  playerX: number;
  playerY: number;
  direction: CardinalDirection;
  cells: DungeonCellType[][];
  explored: boolean[][];
  hasFloorKey: boolean;
  bossDefeated: boolean;
  trapAhead: boolean;
}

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

export type RunOutcome = 'ongoing' | 'victory' | 'defeat' | 'abandoned';
export type FinishedRunOutcome = Exclude<RunOutcome, 'ongoing'>;

export interface SpellDamageStat {
  recipeId: string;
  name: string;
  element: SpellElement;
  seals: readonly SpellElement[];
  casts: number;
  totalDamage: number;
  /** Porcentagem do dano total da expedição (0..100) */
  damageSharePercent: number;
  /** Proporção em relação à magia líder (0..1) para largura relativa da barra */
  relativeToLeader: number;
}

export interface RunSummarySnapshot {
  outcome: FinishedRunOutcome;
  score: number;
  durationMs: number;
  enemiesDefeated: number;
  totalCasts: number;
  totalDamageDealt: number;
  averageDamagePerCast: number;
  totalDamageTaken: number;
  highestHit: number;
  fastCasts: number;
  fastCastPercent: number;
  averageCastDurationMs: number;
  xpEarned: number;
  recipesDiscovered: number;
  floor: number;
  totalFloors: number;
  roomNumber: number;
  totalRoomsInFloor: number;
  biomeName: string;
  spellBreakdown: SpellDamageStat[];
  featuredSpell: SpellDamageStat | null;
}

export interface GameStateSnapshot {
  hp: number;
  maxHp: number;
  shield: number;
  nextCombatDamageBonus: number;
  score: number;
  floor: number;
  totalFloors: number;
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
  minimap: DungeonMinimapSnapshot | null;
  isGameOver: boolean;
  runOutcome: RunOutcome;
}
