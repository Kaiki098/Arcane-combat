import type { RewardCard } from '../systems/ProgressionSystem';
import type { ExploreAction, GameStateSnapshot, RunSummarySnapshot } from './game';
import type { CameraStatusEvent, RecognizedGesture, VisionSnapshot } from './vision';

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
}

export type AppEventName = keyof AppEventMap;
