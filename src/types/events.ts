import type { GameStateSnapshot } from './game';
import type { CameraStatusEvent, VisionSnapshot } from './vision';

export interface AppEventMap {
  'vision:frame': VisionSnapshot;
  'vision:status': CameraStatusEvent;
  'game:state': GameStateSnapshot;
  'game:over': GameStateSnapshot;
  'game:start': undefined;
  'game:restart': undefined;
  'grimoire:changed': undefined;
}

export type AppEventName = keyof AppEventMap;
