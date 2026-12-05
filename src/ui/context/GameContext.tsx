import React, { createContext, useContext } from 'react';
import type { RemoteHostBridge } from '../../network/RemoteHostBridge';
import type { EventBus } from '../../systems/EventBus';
import type { GameState } from '../../systems/GameState';
import type { GrimoireStore } from '../../systems/GrimoireStore';
import type { ProfileStore } from '../../systems/ProfileStore';
import type { ProgressionSystem } from '../../systems/ProgressionSystem';
import type { RunSessionController } from '../../systems/RunSessionController';
import type { VisionService } from '../../vision/VisionService';

export type SanctuaryTab = 'home' | 'calibration' | 'grimoire' | 'progression';

export interface GameServices {
  eventBus: EventBus;
  gameState: GameState;
  grimoire: GrimoireStore;
  profile: ProfileStore;
  progression: ProgressionSystem;
  visionService: VisionService;
  sessionController: RunSessionController;
  remoteBridge: RemoteHostBridge;
  overlayCanvas: HTMLCanvasElement;
}

const GameContext = createContext<GameServices | null>(null);

export const GameProvider: React.FC<{
  services: GameServices;
  children: React.ReactNode;
}> = ({ services, children }) => {
  return <GameContext.Provider value={services}>{children}</GameContext.Provider>;
};

export function useGameServices(): GameServices {
  const ctx = useContext(GameContext);
  if (!ctx) {
    throw new Error('useGameServices deve ser usado dentro de <GameProvider>.');
  }
  return ctx;
}
