import type { BiomeId } from '../config/biomes';
import type { RewardCard } from '../systems/ProgressionSystem';
import type {
  CardinalDirection,
  DungeonCellType,
  Effectiveness,
  EnemyArchetype,
  EnemyElement,
  ExploreAction,
  GameStateSnapshot,
  RunSummarySnapshot,
  SpellElement,
  StatusEffect,
} from './game';
import type { CameraStatusEvent, RecognizedGesture, VisionSnapshot } from './vision';

export interface CombatEnemyState {
  id: string;
  archetype: EnemyArchetype;
  element: EnemyElement;
  hp: number;
  maxHp: number;
  attackDamage: number;
  statusEffect: StatusEffect | null;
  /** Offset horizontal relativo ao centro da sala (-1, 0, +1) para posicionar múltiplos inimigos */
  slotOffset: number;
  isFocused: boolean;
  isDead: boolean;
}

export interface CorridorEnemyPreview {
  x: number;
  y: number;
  spriteKey: string;
}

export interface SessionWorldSnapshot {
  floor: number;
  biome: BiomeId;
  cells: DungeonCellType[][];
  explored: boolean[][];
  playerX: number;
  playerY: number;
  direction: CardinalDirection;
  enemies: CombatEnemyState[];
  corridorPreviews: CorridorEnemyPreview[];
  inBossEncounter: boolean;
  hasKey: boolean;
}

export type SessionFxEvent =
  | { kind: 'beam'; targetId: string; colorHex: number }
  | {
      kind: 'floating_damage';
      targetId: string;
      damage: number;
      label: string;
      effectiveness: Effectiveness;
      isCritical: boolean;
    }
  | { kind: 'damage_flash' }
  | { kind: 'shake'; intensity: number }
  | { kind: 'staff_pulse'; element: SpellElement | null }
  | { kind: 'enemy_lunge'; enemyId: string };

export interface SessionBannerEvent {
  id: number;
  text: string;
}

export interface SessionToastEvent {
  id: number;
  text: string;
  color: string;
}

export interface RewardOfferEvent {
  mode: 'forced' | 'draft' | 'shrine' | 'secret_cache';
  cards: RewardCard[];
  floor: number;
  roomNumber: number;
  totalRoomsInFloor: number;
  isBossRoom: boolean;
  initialGesture: RecognizedGesture;
}

export interface AppEventMap {
  'vision:frame': VisionSnapshot;
  'vision:status': CameraStatusEvent;
  'game:state': GameStateSnapshot;
  'game:over': RunSummarySnapshot;
  'game:start': undefined;
  'game:restart': undefined;
  'game:abandon': undefined;
  'game:paused': boolean;
  'game:exit': undefined;
  'grimoire:changed': undefined;
  'profile:changed': undefined;
  'reward:offer': RewardOfferEvent;
  'reward:chosen': RewardCard;
  'explore:action': ExploreAction;
  'session:world': SessionWorldSnapshot;
  'session:banner': SessionBannerEvent;
  'session:toast': SessionToastEvent;
  'session:fx': SessionFxEvent;
}

export type AppEventName = keyof AppEventMap;
