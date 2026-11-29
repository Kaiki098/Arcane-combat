import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import type { EventBus } from '../systems/EventBus';
import type { GameState } from '../systems/GameState';
import type { GrimoireStore } from '../systems/GrimoireStore';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import { BootScene } from './scenes/BootScene';
import { DungeonScene } from './scenes/DungeonScene';
import { GameOverScene } from './scenes/GameOverScene';
import { MenuScene } from './scenes/MenuScene';

export interface PhaserGameOptions {
  parent: HTMLElement | string;
  eventBus: EventBus;
  gameState: GameState;
  grimoire: GrimoireStore;
  progression: ProgressionSystem;
  requestCameraStart: () => Promise<void>;
}

export function createPhaserGame(options: PhaserGameOptions): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: options.parent,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#0b0914',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [BootScene, MenuScene, DungeonScene, GameOverScene],
  });

  game.registry.set('eventBus', options.eventBus);
  game.registry.set('gameState', options.gameState);
  game.registry.set('grimoire', options.grimoire);
  game.registry.set('progression', options.progression);
  game.registry.set('requestCameraStart', options.requestCameraStart);

  return game;
}
