import type { RewardCard } from '../systems/ProgressionSystem';
import type { GameStateSnapshot } from './game';
import type { CameraStatusEvent, RecognizedGesture, VisionSnapshot } from './vision';

export interface RewardOfferEvent {
  mode: 'forced' | 'draft';
  cards: RewardCard[];
  roomNumber: number;
  initialGesture: RecognizedGesture;
}

export interface AppEventMap {
  'vision:frame': VisionSnapshot;
  'vision:status': CameraStatusEvent;
  'game:state': GameStateSnapshot;
  'game:over': GameStateSnapshot;
  'game:start': undefined;
  'game:restart': undefined;
  'game:exit': undefined;
  'grimoire:changed': undefined;
  'profile:changed': undefined;
  'reward:offer': RewardOfferEvent;
  'reward:chosen': RewardCard;
}

export type AppEventName = keyof AppEventMap;
