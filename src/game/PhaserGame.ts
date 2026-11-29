import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import type { EventBus } from '../systems/EventBus';
import type { GameState } from '../systems/GameState';
import { BootScene } from './scenes/BootScene';
import { DungeonScene } from './scenes/DungeonScene';
import { GameOverScene } from './scenes/GameOverScene';
import { MenuScene } from './scenes/MenuScene';

export interface PhaserGameOptions {
  parent: HTMLElement | string;
  eventBus: EventBus;
  gameState: GameState;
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
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { x: 0, y: 0 },
        debug: false,
      },
    },
    scene: [BootScene, MenuScene, DungeonScene, GameOverScene],
  });

  game.registry.set('eventBus', options.eventBus);
  game.registry.set('gameState', options.gameState);
  game.registry.set('requestCameraStart', options.requestCameraStart);

  return game;
}
